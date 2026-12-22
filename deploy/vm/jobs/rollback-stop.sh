# Rollback of 2026-12-22, step 1 of 2: points the server's compose at the image build-ren made, puts in this commit's
# ren/Dockerfile, and stops Oubli and its browser (which shares Oubli's network) so its memory files can be changed with
# nothing writing them. The browser's own settings and image stay as they are. Needs jobs/backup.sh's backup.
backup=/opt/emrys/backup-20261222-rollback
[ -f "$backup/compose.yaml" ] || { echo "no backup at $backup"; exit 1; }
tag=$(grep -o 'ren-api:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null || { echo "no image $tag: run build-ren first"; exit 1; }
sed -i "s/image: ren-api:[0-9a-f]*/image: $tag/" compose.yaml
cp "$REPO/deploy/vm/ren/Dockerfile" ren/Dockerfile
grep -n 'image: ren-' compose.yaml
docker compose stop browser ren
docker compose ps -a ren browser
