#!/bin/bash
# Fills Quickwit's indexes from their open datasets: load.sh <index>... Each index is made anew from its config, then
# every file of the dataset's latest release goes through DuckDB (sources/<index>.sql) into `quickwit index ingest`.
# What is left to load is kept in /load/state/todo, so a restarted run goes on where it stopped; run again after it has
# finished, it loads the latest release from the start. A file that fails goes to the back of the queue; one that fails
# again there is set aside in /load/state/failed. When the source or Quickwit doesn't answer, no file is at fault: the run
# ends and compose restarts it on the same file.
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

load() {
  local index=$1 source=$2
  if [[ $source == *.bz2 ]]; then
    curl -fsSL "$source" | bunzip2 > /tmp/source || return
    source=/tmp/source
  fi
  duckdb -bail -c "LOAD httpfs" -c "SET VARIABLE source = '$source'" -f "/load/sources/$index.sql" > /tmp/documents.ndjson &&
    quickwit index ingest --index "$index" --input-path /tmp/documents.ndjson
}

if [ ! -s "$todo" ]; then
  rm -f "$todo.new" "$failed"
  for index in "$@"; do
    quickwit index create --index-config "/load/indexes/$index.yaml" --overwrite --yes
    files "$index" | sed "s/^/$index /" >> "$todo.new"
  done
  mv "$todo.new" "$todo"
fi

while read -r index url again < "$todo"; do
  echo "$(wc -l < "$todo") files left: $index $url"
  if ! load "$index" "$url"; then
    curl -sSI -o /dev/null "$url"
    quickwit index describe --index "$index" > /dev/null
    if [ -z "$again" ]; then
      echo "failed, tried again after the others: $index $url"
      echo "$index $url again" >> "$todo"
    else
      echo "failed again, set aside: $index $url"
      echo "$index $url" >> "$failed"
    fi
  fi
  sed -i 1d "$todo"
done
echo "finished, files set aside: $(cat "$failed" 2> /dev/null || echo none)"
