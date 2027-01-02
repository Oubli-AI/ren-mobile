# The move, on the old server: lets the new one read its files over SSH and do nothing else (rrsync, rsync's read-only door), saves
# the images that run here in one file, and gets ready what takes over this server's web ports at the switch
# (move-pass-on.sh): nginx, passing every connection on still encrypted (nginx.org/en/docs/stream/ngx_stream_ssl_preread_module.html),
# so that every app, ElevenLabs and Telnyx keep the address they have. This server's own jobs stay at old.<REN_HOST>.
# Nothing that runs changes.
new=$(getent ahostsv4 server.oubliai.com | awk 'NR == 1 {print $1}')
host=$(sed -n 's/^REN_HOST=//p' .env)
line="restrict,from=\"$new\",command=\"ionice -c 3 nice -n 19 $(command -v rrsync) -ro /\" NEW_KEY"
grep -qF "$line" /root/.ssh/authorized_keys || printf '%s\n' "$line" >> /root/.ssh/authorized_keys
cut -d ' ' -f 1-2 /etc/ssh/ssh_host_ed25519_key.pub
systemctl list-units --type=service --state=running --plain --no-legend | awk '{printf "%s ", $1}'; echo

cat > conf/passed-on.Caddyfile <<SITE
# This server's own jobs, also once its web ports are passed on (jobs/move-pass-on.sh).
old.$host {
	reverse_proxy 172.17.0.1:9000
}
SITE
grep -q "^old\." conf/Caddyfile || { echo && cat conf/passed-on.Caddyfile; } >> conf/Caddyfile
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
cat > passed-on.yaml <<'YAML'
services:
  caddy:
    command: caddy run --config /etc/caddy/passed-on.Caddyfile --adapter caddyfile
    ports: !override ["127.0.0.1:8443:443"]
YAML
cat > passed-on.conf <<NGINX
events {}
stream {
  map \$ssl_preread_server_name \$to {
    old.$host 127.0.0.1:8443;
    default $new:443;
  }
  server { listen 443; ssl_preread on; proxy_pass \$to; }
  server { listen 443 udp reuseport; proxy_pass $new:443; }
  server { listen 80; proxy_pass $new:80; }
}
NGINX
docker rm -f emrys-passed-on 2> /dev/null || true
docker create --name emrys-passed-on --network host --restart unless-stopped \
  -v /opt/emrys/passed-on.conf:/etc/nginx/nginx.conf:ro nginx:1.30.9
docker run --rm -v /opt/emrys/passed-on.conf:/etc/nginx/nginx.conf:ro nginx:1.30.9 nginx -t

mkdir -p move
docker save -o move/images.tar $(docker ps --format '{{.Image}}' | sort -u | grep -E '^(ren|emrys|oubli)-')
ls -l move
