# Puts the server back as the newest backup.sh backup found it (compose.yaml, the Dockerfiles, the images it ran), if a
# deploy fails.
backup=$(cat /opt/oubli-deploy/last-backup)
cp "$backup/compose.yaml" compose.yaml && cp "$backup/ren/Dockerfile" ren/Dockerfile && cp "$backup/browser/Dockerfile" browser/Dockerfile
cp "$backup/conf/Caddyfile" conf/Caddyfile
# God's Eye View lives in Oubli's network; a backup from before it has no globe.
grep -q '^  globe:' compose.yaml || docker rm -f emrys-globe-1 2>/dev/null || true
for image in $(grep -o 'ren-\(api\|browser\):[0-9a-z-]*' compose.yaml); do
  docker image inspect "$image" > /dev/null 2>&1 || gunzip -c "$backup/$(echo "$image" | tr ':' '-').tar.gz" | docker load
done
# Oubli's network has a container of its own; a backup from before it has none, and Oubli takes the names it held.
grep -q '^  network:' compose.yaml && docker compose up -d --no-build --no-deps network || docker rm -f emrys-network-1 2>/dev/null || true
docker compose up -d --no-build --no-deps ren browser
grep -q '^  globe:' compose.yaml && docker compose up -d --no-build --no-deps globe
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
docker stop emrys-quickwit-1 emrys-quickwit-load-1 2>/dev/null || true
sleep 60
docker compose ps -a
