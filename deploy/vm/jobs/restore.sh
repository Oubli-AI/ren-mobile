# Puts the server back as the newest backup.sh backup found it (compose.yaml, the Dockerfiles, the images it ran), if a
# deploy fails.
backup=$(cat /opt/oubli-deploy/last-backup)
cp "$backup/compose.yaml" compose.yaml && cp "$backup/ren/Dockerfile" ren/Dockerfile && cp "$backup/browser/Dockerfile" browser/Dockerfile
for image in $(grep -o 'ren-\(api\|browser\):[0-9a-z-]*' compose.yaml); do
  docker image inspect "$image" > /dev/null 2>&1 || gunzip -c "$backup/$(echo "$image" | tr ':' '-').tar.gz" | docker load
done
docker compose up -d --no-build --no-deps ren browser
docker stop emrys-quickwit-1 emrys-quickwit-load-1 2>/dev/null || true
sleep 60
docker compose ps -a
