# Backup before a deploy: the files compose uses, the env files (kept at mode 600), Oubli's and its browser's logs, a
# copy of Oubli's data volume (Squad and deep research runs, sessions, sign-ins) and the running Oubli and browser images
# as files, since the hourly image prune (host/docker-prune.service) removes any image no container uses, whatever its
# tags. Also the files only Oubli's running container holds (docs.docker.com/reference/cli/docker/container/diff), which
# an update would lose, without its caches: ren-only.txt lists them, ren-only.tar.gz holds them. Changes nothing that
# runs. restore.sh puts back the newest one, named in /opt/oubli-deploy/last-backup.
# Last in line for the processors and the disk, so Oubli answers first (man7.org/linux/man-pages/man1/ionice.1.html).
renice -n 19 -p $$ && ionice -c 3 -p $$
backup=/opt/emrys/backup-$(date -u +%Y%m%dT%H%M%SZ)-deploy
install -d -m 700 "$backup"
cp -a compose.yaml Caddyfile conf ren browser hub computer laptop host .env code-token ./*.env "$backup"/
docker logs --timestamps emrys-ren-1 > "$backup/ren.log" 2>&1
docker logs --timestamps emrys-browser-1 > "$backup/browser.log" 2>&1
cp -a "$(docker volume inspect --format '{{.Mountpoint}}' emrys_ren_data)" "$backup/ren_data"
docker diff emrys-ren-1 | sed -n 's/^[AC] //p' | grep -v '/\.cache' > "$backup/ren-only.txt" || true
docker exec -i -u root emrys-ren-1 tar -cz --no-recursion --ignore-failed-read -T - < "$backup/ren-only.txt" > "$backup/ren-only.tar.gz"
for image in $(docker ps --format '{{.Image}}' | grep -E '^ren-(api|browser):'); do
  docker save "$image" | gzip -1 > "$backup/$(echo "$image" | tr ':' '-').tar.gz"
done
echo "$backup" > /opt/oubli-deploy/last-backup
ls -la "$backup"
du -sh "$backup"
