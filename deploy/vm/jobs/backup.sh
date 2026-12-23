# Backup before a deploy: the files compose uses, the env files (kept at mode 600), Oubli's and its browser's logs, a
# copy of Oubli's data volume (Squad and deep research runs, sessions, sign-ins) and the running Oubli and browser images
# as files, since the hourly image prune (host/docker-prune.service) removes any image no container uses, whatever its
# tags. Changes nothing that runs. restore.sh puts back the newest one, named in /opt/oubli-deploy/last-backup.
backup=/opt/emrys/backup-$(date -u +%Y%m%dT%H%M%SZ)-deploy
install -d -m 700 "$backup"
cp -a compose.yaml Caddyfile conf ren browser hub computer laptop host .env code-token ./*.env "$backup"/
docker logs --timestamps emrys-ren-1 > "$backup/ren.log" 2>&1
docker logs --timestamps emrys-browser-1 > "$backup/browser.log" 2>&1
cp -a "$(docker volume inspect --format '{{.Mountpoint}}' emrys_ren_data)" "$backup/ren_data"
for image in $(docker ps --format '{{.Image}}' | grep -E '^ren-(api|browser):'); do
  docker save "$image" | gzip -1 > "$backup/$(echo "$image" | tr ':' '-').tar.gz"
done
echo "$backup" > /opt/oubli-deploy/last-backup
ls -la "$backup"
du -sh "$backup"
