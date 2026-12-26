# Starts Crawl4AI, the agents' page reader, again as it is: same image, same settings. Nothing else restarts. Then waits for
# its own health check and prints its memory and the server's load.
docker restart emrys-crawl4ai-1
for _ in $(seq 24); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' emrys-crawl4ai-1)" = starting ] || break
  sleep 5
done
docker inspect --format '{{.Name}} {{.State.Health.Status}} started={{.State.StartedAt}}' emrys-crawl4ai-1
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' emrys-crawl4ai-1
uptime
