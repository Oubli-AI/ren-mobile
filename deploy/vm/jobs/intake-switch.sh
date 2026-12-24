# Run once, 2026-12-24: puts the search engine back on Quickwit's own default intake, Ingest V2
# (quickwit.io/docs/main-branch/ingest-data/ingest-api). V1 takes one batch at a time for all indexes together. No file is
# loaded twice: the loader first finishes the files it is on. What V1 still holds is indexed after the switch, as V1 keeps
# running beside V2. Only Quickwit restarts.
. "$REPO/deploy/vm/jobs/intake-hold.sh"
while cat "$state"/todo.* | grep -q .; do sleep 5; done
[ "$(docker wait emrys-quickwit-load-1)" = 0 ]
for rest in "$state"/rest.*; do mv "$rest" "$state/todo.${rest##*.}"; done
wc -l "$state"/todo.*
docker compose --project-directory . --file "$REPO/deploy/vm/compose.yaml" up -d --no-deps quickwit
. "$REPO/deploy/vm/jobs/load-search.sh"
docker logs --since 2m emrys-quickwit-1 2>&1 | grep -E 'WARN|ERROR' | cut -c 1-250 | tail -n 10 || true
free -m
