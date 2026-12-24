# Read only: the web files the search engine's loader still has to load, per index in their order, without the part of their
# address that is the same for all.
cd "$(docker volume inspect --format '{{.Mountpoint}}' emrys_quickwit_load)"
for index in web web-2 web-3; do
  echo "== $index"
  sed 's#.*/crawl%3D\([^/]*\)/#\1 #; s#\.parquet##' "todo.$index"
done
