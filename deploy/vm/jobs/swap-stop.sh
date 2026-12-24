# Deploy, step 1 of 2: puts this commit's compose.yaml, Dockerfiles, Caddyfile and quickwit/ in /opt/emrys and stops
# Oubli, its browser and God's Eye View (which share Oubli's network), so files Oubli writes can be changed with
# nothing running. Needs backup.sh's backup and build.sh's images.
backup=$(cat /opt/oubli-deploy/last-backup)
[ -f "$backup/compose.yaml" ] || { echo "no backup"; exit 1; }
for image in $(grep -o 'ren-\(api\|browser\):[0-9a-f]*\|ren-hub:[0-9a-z.-]*\|oubli-globe:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml"); do
  docker image inspect "$image" > /dev/null || { echo "no image $image: run build first"; exit 1; }
done
# The running images stay on the server to go back to: the hourly prune keeps any image a container, even a stopped
# one, still uses.
for image in $(grep -oE 'ren-(api|browser|hub):[0-9a-z.-]+' compose.yaml | sort -u); do
  docker create --name "kept-$(echo "$image" | tr ':' '-')" "$image" > /dev/null 2>&1 || true
done
cp "$REPO/deploy/vm/compose.yaml" compose.yaml
cp "$REPO/deploy/vm/ren/Dockerfile" ren/Dockerfile
cp "$REPO/deploy/vm/browser/Dockerfile" browser/Dockerfile
mkdir -p globe && cp "$REPO/deploy/vm/globe/Dockerfile" globe/Dockerfile
cp "$REPO/deploy/vm/Caddyfile" conf/Caddyfile
rm -rf quickwit && cp -a "$REPO/deploy/vm/quickwit" quickwit
docker compose stop globe browser ren
# The hub first, if its settings changed, so the phone and Oubli desktop are attached again before Oubli starts and reads
# their tools.
docker compose up -d --no-build --no-deps hub
docker compose ps -a
