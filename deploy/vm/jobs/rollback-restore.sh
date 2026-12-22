# Puts the server back as jobs/backup.sh found it (compose.yaml, ren/Dockerfile, the images it ran), if the rollback fails.
backup=/opt/emrys/backup-20261222-rollback
cp "$backup/compose.yaml" compose.yaml && cp "$backup/ren/Dockerfile" ren/Dockerfile
for image in $(grep -o 'ren-\(api\|browser\):[0-9a-f]*' compose.yaml); do
  docker image inspect "$image" > /dev/null 2>&1 || gunzip -c "$backup/$(echo "$image" | tr ':' '-').tar.gz" | docker load
done
docker compose up -d --no-build ren browser
sleep 60
docker compose ps -a ren browser
