#!/bin/bash
# Fills Quickwit's indexes from their open datasets: load.sh <index>... Each index is made anew from its config, then
# every file of the dataset's latest release goes through DuckDB (sources/<index>.sql) into `quickwit index ingest`.
# Two files are loaded at a time, each from its own half of the list. What is left of a half is kept in
# /load/state/todo.<half>, so a restarted run goes on where it stopped; run again after it has finished, it loads the
# latest release from the start. A file that fails goes to the back of its half; one that fails again there is set aside
# in /load/state/failed. When the source or Quickwit doesn't answer, no file is at fault: the run ends and compose
# restarts it on the same files.
set -euo pipefail
todo=/load/state/todo
failed=/load/state/failed

files() {
  local base release
  case $1 in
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
  if [[ $source == *.bz2 ]]; then
    curl -fsSL "$source" | bunzip2 > "/tmp/source.$3" || return
    source=/tmp/source.$3
  fi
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

if [ ! -s "$todo" ] && [ ! -s "$todo.0" ] && [ ! -s "$todo.1" ]; then
  rm -f "$todo.new" "$failed"
  for index in "$@"; do
    quickwit index create --index-config "/load/indexes/$index.yaml" --overwrite --yes
    files "$index" | sed "s/^/$index /" >> "$todo.new"
  done
  mv "$todo.new" "$todo"
fi
if [ -s "$todo" ]; then
  split --number=r/2 --numeric-suffixes --suffix-length=1 "$todo" "$todo."
  rm "$todo"
fi

load_half 0 &
load_half 1 &
wait -n
wait -n
echo "finished, files set aside: $(cat "$failed" 2> /dev/null || echo none)"
