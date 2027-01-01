# Restarts the server's Oubli window alone, so it joins Oubli's network again (see rejoin-globe.sh). Run window-tabs.sh
# first. Oubli isn't touched; the last lines show it kept running, reaches the window, and loaded no Squad run.
before=$(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1)
since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
docker restart emrys-browser-1
sleep 45
for port in 3000 8931 9222; do
  echo "port $port from Oubli: $(docker exec emrys-ren-1 curl -s -o /dev/null -m 5 -w '%{http_code}' "http://localhost:$port/" || true)"
done
echo "== Oubli started: $before before, $(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1) now"
echo "== Squad requests since: $(docker logs --since "$since" emrys-ren-1 2>&1 | grep -ac '/deep-research/runs' || true)"
docker logs --since "$since" emrys-browser-1 2>&1 | tail -n 15 | cut -c1-200
