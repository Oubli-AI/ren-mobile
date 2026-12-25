# Puts this commit's Caddyfile in place and has Caddy read it, with nothing restarted. A Caddyfile that Caddy refuses is
# taken back out.
cp conf/Caddyfile /tmp/Caddyfile.before
cp "$REPO/deploy/vm/Caddyfile" conf/Caddyfile
if ! docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile; then
  cp /tmp/Caddyfile.before conf/Caddyfile
  echo "Caddy refused it; the one before is back"
  exit 1
fi
sleep 20
docker compose logs --since 30s caddy 2>&1 | grep -aE 'certificate obtained|error' | cut -c1-240 | tail -n 10
# The password made on 2026-12-25 for the search engine's address, which is gone.
rm -f quickwit.env conf/quickwit-users
