# Read only: what runs on the server, who else is working on it, and how /opt/emrys differs from this commit's
# deploy/vm. Prints no env files, tokens or env values.
echo "== logged in"
who || true
echo "== deploy work in progress (docker builds, compose, rsync, scp)"
pgrep -a -f 'docker-buildx|docker compose|docker build|rsync|scp ' || echo none
echo "== containers"
docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
echo "== images"
docker images --format '{{.Repository}}:{{.Tag}}\t{{.ID}}\t{{.CreatedAt}}' | grep -E '^(ren|emrys|caddy)' || true
echo "== commit each image was built from (its REN_COMMIT build arg)"
for image in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^ren-(api|browser):'); do
  echo "$image $(docker history --no-trunc --format '{{.CreatedBy}}' "$image" | grep -o -m 1 'REN_COMMIT=[0-9a-f]*' || echo unknown)"
done
echo "== /opt/emrys against deploy/vm at $(git -C "$REPO" rev-parse HEAD)"
for f in compose.yaml ren/Dockerfile browser/Dockerfile hub/Dockerfile hub/app.py computer/Dockerfile computer/bridge.py \
  computer/hooks.py laptop/Dockerfile; do
  diff -u "$f" "$REPO/deploy/vm/$f" > /dev/null 2>&1 && echo "same: $f" || { echo "differs: $f"; diff -u "$f" "$REPO/deploy/vm/$f" || true; }
done
diff -u conf/Caddyfile "$REPO/deploy/vm/Caddyfile" > /dev/null 2>&1 && echo "same: Caddyfile" \
  || { echo "differs: Caddyfile"; diff -u conf/Caddyfile "$REPO/deploy/vm/Caddyfile" || true; }
echo "== files in /opt/emrys (names only)"
ls -la
echo "== disk"
df -h / | tail -n 1
