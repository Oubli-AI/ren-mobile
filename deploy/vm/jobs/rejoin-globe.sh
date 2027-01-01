# Restarts God's Eye View alone, so it joins Oubli's network again: when Docker restarts Oubli by itself, a container that
# shares its network stays on the one that is gone. Oubli isn't touched; the last lines show it kept running. It builds as it
# starts, so this waits, up to 15 minutes, until Oubli reaches it.
before=$(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1)
docker restart emrys-globe-1
for _ in $(seq 90); do
  code=$(docker exec emrys-ren-1 curl -s -o /dev/null -m 5 -w '%{http_code}' http://localhost:4173/ || true)
  [ "$code" = 200 ] && break
  sleep 10
done
echo "== $(date -u +%T) UTC, God's Eye View answers Oubli: $code"
echo "== Oubli started: $before before, $(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1) now"
uptime
