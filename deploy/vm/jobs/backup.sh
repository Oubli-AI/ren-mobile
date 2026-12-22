# Backup before the rollback of 2026-12-22 (Oubli back to ren b3b78ba with the phone-chat fix): the files compose uses,
# the env files (kept at mode 600), ren's log, a copy of ren's data volume (Squad and deep research runs, sessions,
# sign-ins) and the two running images as files, since the hourly image prune (host/docker-prune.service) removes any
# image no container uses, whatever its tags. Changes nothing that runs.
backup=/opt/emrys/backup-20261222-rollback
[ ! -e "$backup" ] || { echo "$backup exists already"; exit 1; }
install -d -m 700 "$backup"
cp -a compose.yaml Caddyfile conf ren browser hub computer laptop host .env code-token ./*.env "$backup"/
docker logs --timestamps emrys-ren-1 > "$backup/ren.log" 2>&1
docker logs --timestamps emrys-browser-1 > "$backup/browser.log" 2>&1
data=$(docker volume inspect --format '{{.Mountpoint}}' emrys_ren_data)
du -sh "$data"
cp -a "$data" "$backup/ren_data"
for image in $(docker ps --format '{{.Image}}' | grep -E '^ren-(api|browser):'); do
  docker tag "$image" "$image-before-rollback"
  docker save "$image" | gzip -1 > "$backup/$(echo "$image" | tr ':' '-').tar.gz"
done
ls -la "$backup"
du -sh "$backup"
