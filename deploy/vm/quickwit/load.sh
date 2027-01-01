#!/bin/bash
# Fills Quickwit's indexes from their open datasets: load.sh <index>... An index that doesn't exist yet is made from its
# config and gets every file of its dataset's latest release (files/<index>.sql), through DuckDB (sources/<index>.sql)
# into `quickwit index ingest`. An index that exists is left as it is: to load a newer release, delete it first (`quickwit
# index delete`).
# Every index loads at the same time as the others, one file after another: Quickwit builds an index in one pipeline, so
# several indexes are what puts all of the server's processors to work (quickwit.io/docs/deployment/cluster-sizing). The
# web pages are three for that: web, web-2 and web-3, searched together as web*.
# What is left of an index is kept in /load/state/todo.<index>, so a restarted run goes on where it stopped. A file that
# fails goes to the back of its list; one that fails again there is set aside in /load/state/failed. When the source or
# Quickwit doesn't answer, no file is at fault: the run ends and compose restarts it on the same files.
set -euo pipefail
todo=/load/state/todo
failed=/load/state/failed

# files <index>: the addresses of its dataset's files. DuckDB lists them; Wikimedia has no list of its dumps but the pages of
# their folders, and the newest one that finished holds _SUCCESS.
files() {
  local base=https://dumps.wikimedia.org/other/cirrus_search_index release
  if [ "$1" != entertainment ]; then
    duckdb -bail -noheader -list -c "LOAD httpfs" -c "SET VARIABLE index = '$1'" -f "/load/files/${1%-*}.sql"
    return
  fi
  for release in $(curl -fsSL "$base/" | grep -o 'href="2[0-9]*/' | cut -d '"' -f 2 | sort -r); do
    base=$base/${release}index_name=enwiki_content
    curl -fsSL "$base/" | grep _SUCCESS > /dev/null && break
    base=${base%/2*}
  done
  curl -fsSL "$base/" | grep -o 'href="[^"]*\.json\.bz2' | cut -d '"' -f 2 | sed "s#^#$base/#"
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
