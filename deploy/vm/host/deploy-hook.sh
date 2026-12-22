#!/bin/sh
# Run once, as root on the server (the owner types it in the IONOS remote console):
#   curl -L github.com/Oubli-AI/ren-mobile/raw/<commit>/deploy/vm/host/deploy-hook.sh | sh
# Afterwards a cloud session holding the deploy token runs deploy/vm/jobs/<job>.sh, from a commit on main, over HTTPS at
# https://deploy.<REN_HOST>/hooks/run, through Ubuntu's webhook package (adnanh/webhook). See "Deploying to the server"
# in docs/agents-reference.md.
set -eu
[ "$(id -u)" = 0 ] || { echo "run it as root"; exit 1; }
ip -4 addr show docker0 | grep -q 'inet 172.17.0.1/' || { echo "docker0 is not 172.17.0.1, nothing changed"; exit 1; }

apt-get update -q
apt-get install -y -q webhook git

repo=/opt/oubli-deploy/ren-mobile
[ -d "$repo/.git" ] || git clone -q https://github.com/Oubli-AI/ren-mobile "$repo"
git -C "$repo" fetch -q origin main
git -C "$repo" -c advice.detachedHead=false checkout -q --detach origin/main

install -d -m 700 /etc/oubli-deploy /var/log/oubli-deploy
install -m 600 "$repo/deploy/vm/host/deploy-token.sha256" /etc/oubli-deploy/token.sha256
install -m 755 "$repo/deploy/vm/host/oubli-deploy" /usr/local/sbin/oubli-deploy
install -m 644 "$repo/deploy/vm/host/webhook.conf" /etc/webhook.conf
install -D -m 644 "$repo/deploy/vm/host/webhook-oubli.conf" /etc/systemd/system/webhook.service.d/oubli.conf
if ufw status 2>/dev/null | grep -q 'Status: active'; then
  ufw allow in from 172.16.0.0/12 to 172.17.0.1 port 9000 proto tcp
fi
systemctl daemon-reload
systemctl enable -q webhook
systemctl restart webhook

# Caddy's deploy site, from main's Caddyfile, unless the live one has it. Caddy keeps its running config if the reload fails.
caddyfile=/opt/emrys/conf/Caddyfile
if ! grep -q '^deploy\.' "$caddyfile"; then
  backup="$caddyfile.before-deploy-hook-$(date -u +%Y%m%dT%H%M%SZ)"
  cp -p "$caddyfile" "$backup"
  { echo; sed -n '/^# Server jobs/,/^}/p' "$repo/deploy/vm/Caddyfile"; } >> "$caddyfile"
  (cd /opt/emrys && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile) \
    || { cp -p "$backup" "$caddyfile"; echo "Caddy refused the deploy site, Caddyfile put back"; exit 1; }
fi
echo "Oubli's deploy hook is ready, at commit $(git -C "$repo" rev-parse HEAD)"
