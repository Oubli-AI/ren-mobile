# Fills Oubli's search engine (compose's quickwit) from its open datasets, in the background: hours, so the hook does not
# wait for it. Runs this commit's quickwit/ and its quickwit-load as compose.yaml has it: it goes on where the last run
# stopped, an index it doesn't have yet first. Quickwit itself is left running.
rm -rf quickwit && cp -a "$REPO/deploy/vm/quickwit" quickwit
docker compose --project-directory . --file "$REPO/deploy/vm/compose.yaml" up -d --build --no-deps quickwit-load
sleep 60
docker compose --profile load logs --tail 20 quickwit-load
