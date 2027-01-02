# The move, on the new server, at the switch, after move-stop.sh on the old one: fetches what changed last and starts Oubli for
# real, with the server's timers.
MOVE=all sh -eu "$REPO/deploy/vm/jobs/move-fetch.sh"
docker compose --profile rooms up -d --no-build
cp "$REPO"/deploy/vm/host/docker-prune.* "$REPO"/deploy/vm/host/bucket-cleanup.service "$REPO"/deploy/vm/host/bucket-cleanup.timer \
  "$REPO"/deploy/vm/host/safety-copy.service "$REPO"/deploy/vm/host/safety-copy.timer /etc/systemd/system/
install -m 755 "$REPO/deploy/vm/host/safety-copy.sh" safety-copy.sh
systemctl daemon-reload
systemctl enable -q --now docker-prune.timer bucket-cleanup.timer safety-copy.timer
sleep 60
docker compose --profile rooms ps -a
docker logs --since 2m emrys-ren-1 2>&1 | tail -n 40
