#!/bin/bash
# Fills Quickwit's indexes from their open datasets: load.sh <index>... An index that doesn't exist yet is made from its
# config and gets every file of its dataset's latest release, through DuckDB (sources/<index>.sql) into `quickwit index
# ingest`. An index that exists is left as it is: to load a newer release, delete it first (`quickwit index delete`).
# Every index loads at the same time as the others, one file after another: Quickwit builds an index in one pipeline, so
# several indexes are what puts all of the server's processors to work (quickwit.io/docs/deployment/cluster-sizing). The
# web pages are three for that: web, web-2 and web-3, searched together as web*.
# What is left of an index is kept in /load/state/todo.<index>, so a restarted run goes on where it stopped. A file that
# fails goes to the back of its list; one that fails again there is set aside in /load/state/failed. When the source or
# Quickwit doesn't answer, no file is at fault: the run ends and compose restarts it on the same files.
set -euo pipefail
todo=/load/state/todo
failed=/load/state/failed

files() {
  local base release crawls crawl
  case $1 in
    sites)
      # QLever's copy of Wikidata, asked sources/sites.rq.
      duckdb -noheader -list -c "SELECT 'https://qlever.dev/api/wikidata?action=csv_export&query='
        || url_encode(replace(content, '@part', part)) FROM read_text('/load/sources/sites.rq'), (VALUES
          ('FILTER(LANG(?title) = \"en\") FILTER(?sitelinks > 3)'),
          ('FILTER(LANG(?title) = \"en\") FILTER(?sitelinks > 0 && ?sitelinks < 4)'),
          ('FILTER(LANG(?title) = \"en\") FILTER(?sitelinks = 0 && BOUND(?summary))'),
          ('FILTER(LANG(?title) = \"en\") FILTER(?sitelinks = 0 && !BOUND(?summary))'),
          ('FILTER(LANG(?title) = \"mul\") FILTER NOT EXISTS { ?item rdfs:label ?en . FILTER(LANG(?en) = \"en\") }')
        ) AS parts(part)"
      ;;
    web*)
      # The newest year of news and the three newest crawls: what the server's disk has room for. The news and the newest
      # crawl are web's, the two crawls before it web-2's and web-3's.
      base=https://huggingface.co/api/datasets/commoncrawl/atlantic-cc-v1.0/tree/main/data-parquet
      release=$(curl -fsSL "$base?limit=1000" | grep -o 'crawl=CC-[MN][^"]*' | sort -r)
      if [ "$1" = web ]; then
        crawls=$(grep -F "$(grep -m 1 -o 'crawl=CC-NEWS-[0-9]*' <<< "$release")" <<< "$release"; grep -m 1 CC-MAIN <<< "$release")
      else
        crawls=$(grep CC-MAIN <<< "$release" | sed -n "${1#web-}p")
      fi
      for crawl in $crawls; do
        curl -fsSL "$base/$crawl?limit=1000" | grep -o 'data-parquet/[^"]*/part-[^"]*' \
          | sed 's#^#https://huggingface.co/datasets/commoncrawl/atlantic-cc-v1.0/resolve/main/#; s/=/%3D/g'
      done
      ;;
    scholarly)
      base=https://openalex.s3.amazonaws.com
      curl -fsSL "$base/data/parquet/works/manifest.json" | grep -o 's3://openalex/[^"]*' | sed "s#s3://openalex#$base#; s/=/%3D/g"
      ;;
    places)
      base=https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com
      release=$(curl -fsSL "$base/?list-type=2&prefix=release/&delimiter=/" | grep -o 'release/2[^/]*/' | sort | tail -n 1)
      curl -fsSL "$base/?list-type=2&prefix=${release}theme%3Dplaces/type%3Dplace/" | grep -o '<Key>[^<]*' \
        | sed "s#<Key>#$base/#; s/=/%3D/g"
      ;;
    entertainment)
      base=https://dumps.wikimedia.org/other/cirrus_search_index
      # The newest dump that finished (Wikimedia writes _SUCCESS last).
      for release in $(curl -fsSL "$base/" | grep -o 'href="2[0-9]*/' | cut -d '"' -f 2 | sort -r); do
        base=$base/${release}index_name=enwiki_content
        curl -fsSL "$base/" | grep _SUCCESS > /dev/null && break
        base=${base%/2*}
      done
      curl -fsSL "$base/" | grep -o 'href="[^"]*\.json\.bz2' | cut -d '"' -f 2 | sed "s#^#$base/#"
      ;;
  esac
}

# load <index> <url>. One DuckDB runs at a time, with half of its default share of the memory (80%), which Quickwit needs.
# Quickwit answers 503 while it opens another shard for an index that fills up; its CLI's --retries sends the batch again.
load() {
  local index=$1 source=$2 documents=/tmp/documents.$1
  case $source in
    *.bz2) curl -fsSL "$source" | bunzip2 > "/tmp/source.$index" || return ;;
    # QLever limits how much it answers a minute and an hour, and says when to ask again; curl waits for that.
    *csv_export*) curl -fsSL --retry 1 "$source" > "/tmp/source.$index" || return ;;
  esac
  [[ $source == *.parquet ]] || source=/tmp/source.$index
  flock /tmp/duckdb duckdb -bail -c "LOAD httpfs" -c "SET memory_limit = '40%'" -c "SET VARIABLE source = '$source'" \
    -f "/load/sources/${index%-*}.sql" > "$documents" &&
    quickwit index ingest --retries 10 --index "$index" --input-path "$documents"
}

# load_index <index>: every file in its list.
load_index() {
  local url again index=$1 left=$todo.$1
  while read -r url again < "$left"; do
    echo "$(wc -l < "$left") files left in $index: $url"
    if ! load "$index" "$url"; then
      curl -sSI -o /dev/null "$url"
      quickwit index describe --index "$index" > /dev/null
      if [ -z "$again" ]; then
        echo "failed, tried again after the others: $index $url"
        echo "$url again" >> "$left"
      else
        echo "failed again, set aside: $index $url"
        echo "$index $url" >> "$failed"
      fi
    fi
    sed -i 1d "$left"
  done
}

for index in "$@"; do
  touch "$todo.$index"
  if ! quickwit index describe --index "$index" > /dev/null; then
    files "$index" > "$todo.new"
    sed "s/^index_id: .*/index_id: $index/" "/load/indexes/${index%-*}.yaml" > "/tmp/$index.yaml"
    quickwit index create --index-config "/tmp/$index.yaml" --yes
    mv "$todo.new" "$todo.$index"
  fi
done

for index in "$@"; do load_index "$index" & done
for index in "$@"; do wait -n; done
echo "finished, files set aside: $(cat "$failed" 2> /dev/null || echo none)"
