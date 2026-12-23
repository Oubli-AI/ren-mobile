# Deploy, step 1 of 2: puts this commit's compose.yaml, Dockerfiles and quickwit/ in /opt/emrys and stops Oubli and
# its browser (which shares Oubli's network), so files Oubli writes can be changed with nothing running. Needs
# backup.sh's backup and build.sh's images.
backup=$(cat /opt/oubli-deploy/last-backup)
[ -f "$backup/compose.yaml" ] || { echo "no backup"; exit 1; }
for image in $(grep -o 'ren-\(api\|browser\):[0-9a-f]*' "$REPO/deploy/vm/compose.yaml"); do
  docker image inspect "$image" > /dev/null || { echo "no image $image: run build first"; exit 1; }
done
cp "$REPO/deploy/vm/compose.yaml" compose.yaml
cp "$REPO/deploy/vm/ren/Dockerfile" ren/Dockerfile
cp "$REPO/deploy/vm/browser/Dockerfile" browser/Dockerfile
rm -rf quickwit && cp -a "$REPO/deploy/vm/quickwit" quickwit
docker compose stop browser ren
docker compose ps -a
