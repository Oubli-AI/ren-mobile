# The move undone, on the old server (its jobs are at old.<REN_HOST>), after move-stop.sh on the new one: it takes its web ports
# back and starts everything as it was.
docker stop emrys-passed-on || true
docker compose up -d --no-build --no-deps caddy
docker compose --profile rooms start
systemctl enable -q --now bucket-cleanup.timer
sleep 60
docker compose --profile rooms ps -a
