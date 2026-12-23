# Fills Oubli's search engine (compose's quickwit) from its open datasets, in the background: hours, so the hook does not
# wait for it. Run again after a reboot it goes on where it stopped; run after it has finished, it loads the latest
# release. Needs /opt/emrys's compose.yaml to have quickwit-load; quickwit/ becomes this commit's.
rm -rf quickwit && cp -a "$REPO/deploy/vm/quickwit" quickwit
docker compose up -d --build quickwit-load
docker compose logs --tail 5 quickwit-load
