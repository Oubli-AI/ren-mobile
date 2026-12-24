# Loads the official sites again from Wikidata's latest, beside the loader, whose own list goes on untouched: its index is
# deleted, and this commit's load.sh makes and fills it with a list of its own. A search finds no official site meanwhile,
# a few minutes.
rm -rf quickwit && cp -a "$REPO/deploy/vm/quickwit" quickwit
docker compose --project-directory . --file "$REPO/deploy/vm/compose.yaml" run --rm -T --build --no-deps \
  --volume /load/state --entrypoint bash quickwit-load \
  -c 'quickwit index delete --index sites --yes && exec bash /load/load.sh sites'
