#!/bin/bash
# Fills Quickwit's indexes from their open datasets: load.sh <index>... An index that doesn't exist yet is made from its
# config, and every file of its dataset's latest release goes ahead of what is still waiting, through DuckDB
# (sources/<index>.sql) into `quickwit index ingest`. An index that exists is left as it is: to load a newer release,
# delete it first (`quickwit index delete`).
# Two files are loaded at a time, each from its own half of the list. What is left of a half is kept in
# /load/state/todo.<half>, so a restarted run goes on where it stopped. A file that fails goes to the back of its half; one
# that fails again there is set aside in /load/state/failed. When the source or Quickwit doesn't answer, no file is at
# fault: the run ends and compose restarts it on the same files.
set -euo pipefail
todo=/load/state/todo
failed=/load/state/failed

files() {
  local base release crawl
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
    web)
      # The newest year of news and the three newest crawls, newest first: what the server's disk has room for.
      base=https://huggingface.co/api/datasets/commoncrawl/atlantic-cc-v1.0/tree/main/data-parquet
      release=$(curl -fsSL "$base?limit=1000" | grep -o 'crawl=CC-[MN][^"]*' | sort -r)
      for crawl in $(grep -F "$(grep -m 1 -o 'crawl=CC-NEWS-[0-9]*' <<< "$release")" <<< "$release") \
        $(grep -m 3 CC-MAIN <<< "$release"); do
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

# load <index> <url> <half>. Each DuckDB gets half of its default share of the memory (80%), since two run.
load() {
  local index=$1 source=$2 documents=/tmp/documents.$3
  case $source in
    *.bz2) curl -fsSL "$source" | bunzip2 > "/tmp/source.$3" || return ;;
    # QLever limits how much it answers a minute and an hour, and says when to ask again; curl waits for that. The two
    # halves ask it one at a time, since they share that limit.
    *csv_export*) flock /tmp/qlever curl -fsSL --retry 1 "$source" > "/tmp/source.$3" || return ;;
  esac
  [[ $source == *.parquet ]] || source=/tmp/source.$3
  duckdb -bail -c "LOAD httpfs" -c "SET memory_limit = '40%'" -c "SET VARIABLE source = '$source'" \
    -f "/load/sources/$index.sql" > "$documents" &&
    quickwit index ingest --index "$index" --input-path "$documents"
}

# load_half <half>: every file in /load/state/todo.<half>.
load_half() {
  local index url again half=$todo.$1
  while read -r index url again < "$half"; do
    echo "$(wc -l < "$half") files left in half $1: $index $url"
    if ! load "$index" "$url" "$1"; then
      curl -sSI -o /dev/null "$url"
      quickwit index describe --index "$index" > /dev/null
      if [ -z "$again" ]; then
        echo "failed, tried again after the others: $index $url"
        echo "$index $url again" >> "$half"
      else
        echo "failed again, set aside: $index $url"
        echo "$index $url" >> "$failed"
      fi
    fi
    sed -i 1d "$half"
  done
}

touch "$todo.0" "$todo.1"
new=()
for index in "$@"; do
  quickwit index describe --index "$index" > /dev/null || new+=("$index")
done
if [ ${#new[@]} -gt 0 ]; then
  for index in "${new[@]}"; do
    files "$index" | sed "s/^/$index /"
  done > "$todo.new"
  split --number=r/2 --numeric-suffixes --suffix-length=1 "$todo.new" "$todo.new."
  for index in "${new[@]}"; do
    quickwit index create --index-config "/load/indexes/$index.yaml" --yes
  done
  for half in 0 1; do
    cat "$todo.new.$half" "$todo.$half" > "$todo.new"
    mv "$todo.new" "$todo.$half"
  done
fi

load_half 0 &
load_half 1 &
wait -n
wait -n
echo "finished, files set aside: $(cat "$failed" 2> /dev/null || echo none)"
