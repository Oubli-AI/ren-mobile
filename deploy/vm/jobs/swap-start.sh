# Deploy, step 2 of 2: starts Oubli, its browser, God's Eye View, its search engine (quickwit) and Crawl4AI on the images
# compose.yaml names.
# Only these, without their dependencies: swap-stop has started the hub, and the browser's `laptop` is left as it runs.
# The Python sandbox first: it makes the key Oubli mounts. `network` holds the network the next three share.
docker compose up -d --no-build --no-deps python-sandbox
docker compose up -d --no-build --no-deps quickwit crawl4ai network ren browser globe
# Squad's live voices, once they have a LiveKit account to join.
! grep -q '^LIVEKIT_URL=.' ren.env || docker compose up -d --no-build --no-deps rooms
# Caddy reads the Caddyfile swap-stop put in place, without a restart; it is made again only when compose.yaml changed it
# (its networks), after Oubli, which made their network.
docker compose up -d --no-build --no-deps caddy
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
sleep 60
docker compose ps -a
docker logs --since 2m emrys-ren-1 2>&1 | tail -n 60
docker logs --since 2m emrys-globe-1 2>&1 | tail -n 20
