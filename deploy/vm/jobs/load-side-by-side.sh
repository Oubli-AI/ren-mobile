# Run once, 2026-12-24: moves the search engine's running load from its two mixed lists to one list per index, so every
# index loads at the same time (quickwit/load.sh). The loader first finishes the two files it is on, so no file is loaded
# twice; the older two crawls, not begun, become web-2 and web-3.
. "$REPO/deploy/vm/jobs/old-versions.sh"
state=$(docker volume inspect --format '{{.Mountpoint}}' emrys_quickwit_load)
for half in 0 1; do
  sed 1d "$state/todo.$half" >> "$state/rest"
  sed -i '2,$d' "$state/todo.$half"
done
wc -l "$state"/rest "$state"/todo.?
[ "$(grep -c 'CC-MAIN-2026-34' "$state/rest") $(grep -c 'CC-MAIN-2026-30' "$state/rest")" = "317 309" ] \
  || { echo "web-2 or web-3 is already begun in web"; exit 1; }
while [ -s "$state/todo.0" ] || [ -s "$state/todo.1" ]; do sleep 5; done
docker wait emrys-quickwit-load-1
sed -n '/^web .*CC-MAIN-2026-39/s/^web //p' "$state/rest" > "$state/todo.web"
sed -n 's/^scholarly //p' "$state/rest" > "$state/todo.scholarly"
wc -l "$state"/todo.web "$state"/todo.scholarly
rm "$state/rest" "$state/todo.0" "$state/todo.1"
. "$REPO/deploy/vm/jobs/load-search.sh"
