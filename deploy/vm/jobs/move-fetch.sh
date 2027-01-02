# The move, on the new server: copies the old one here while that one keeps running: Oubli's files and settings, its images and
# its volumes. Run again, it brings only what changed. What Oubli and the browsers are signed in to stays behind until the
# switch (MOVE=all, move-last.sh): those keys change with use, so two servers using them would sign each other out.
old=root@216-225-199-26.sslip.io
get() { rsync -aHAX --numeric-ids --info=stats1 -e 'ssh -i /root/.ssh/oubli-move' "$@"; }

echo "== files"
get --exclude '/backup-*' --exclude /move --exclude /safety-copy --exclude /conf --exclude /compose.yaml --exclude '/passed-on.*' \
  "$old:/opt/emrys/" ./
get "$old:/etc/oubli-deploy/secret.pem" /etc/oubli-deploy/
get "$old:/opt/oubli-deploy/squad-record" /opt/oubli-deploy/
echo 'REN_OTHER_HOST=server.oubliai.com' >> .env
cp "$REPO/deploy/vm/compose.yaml" compose.yaml
# The address it has had since its first start stays too, for its jobs.
first=$(curl -fsS -H 'Metadata-Flavor: Google' \
  http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip | tr . -).sslip.io
{ cat "$REPO/deploy/vm/Caddyfile" && printf '\ndeploy.%s {\n\treverse_proxy 172.17.0.1:9000\n}\n' "$first"; } > conf/Caddyfile

if [ "${MOVE:-}" != all ]; then
  echo "== images"
  mkdir -p move
  get "$old:/opt/emrys/move/images.tar" move/
  docker load -q -i move/images.tar
  docker compose pull -q caddy code quickwit crawl4ai
fi

echo "== volumes"
oubli="docker compose --profile rooms --profile load"
$oubli stop $($oubli config --services | grep -vx caddy)
$oubli create --no-build --no-recreate
volumes=/var/lib/docker/volumes/emrys_
signed_in="--exclude /connections --exclude /firecrawl-oauth --exclude /.config/chromium --exclude /.config/chromium-headless"
all="ren_data laptop_home python_sandbox_ssh quickwit_data quickwit_load"
[ "${MOVE:-}" != all ] || { signed_in="" && all="$all browser_profile"; }
for volume in $all; do
  echo "$volume" && get --delete $signed_in "$old:$volumes$volume/_data/" "$volumes$volume/_data/"
done
# The desktop's own user owns its work folder. On the old server root does, so a task left open after a talk can't start there.
chown 1000:1000 "${volumes}laptop_home/_data/workspace"
# The certificates join the ones this server has.
get "$old:${volumes}caddy_data/_data/" "${volumes}caddy_data/_data/"
df -h / | tail -n 1
