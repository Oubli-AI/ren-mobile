# Starts Crawl4AI's server alone, beside everything that runs (nothing is restarted, and nothing uses it), has it read
# public pages, prints what came back and the memory it took, and removes it. No model is called. Its settings are the ones
# it would run with: its Docker guide's 4 GB and `--shm-size=1g` (docs.crawl4ai.com/core/self-hosting). The hourly prune
# removes the image.
image=unclecode/crawl4ai:0.9.7@sha256:4164cb5aa9e5541c9ed1ddc68e76080c6faf1224e0f3594fca1aedaaacf7be8c
free -m; df -h /
echo "== the file each of the paused loader's lists is at (partly loaded)"
(cd "$(docker volume inspect --format '{{.Mountpoint}}' emrys_quickwit_load)" && head -n 1 todo.[a-z]*)
# Only while nobody uses Oubli, and with twice the container's memory free.
used=$(journalctl CONTAINER_NAME=emrys-ren-1 --since -10min -o cat --no-pager | { grep -aE '(INFO|WARNING): +[^ ]+ - "' || true; } | { grep -avcE ' 127\.0\.0\.1:|" 401' || true; })
[ "$used" = 0 ] || { echo "Oubli was asked $used times in the last 10 minutes: try later"; exit 1; }
[ "$(free -m | awk '/^Mem:/ { print $7 }')" -ge 8192 ] || { echo "less than 8 GB of memory is free"; exit 1; }
# Docker downloads and unpacks the image itself, so the job can't give that a lower disk priority: it stops the download
# when Oubli takes over 2 seconds to answer twice in a row.
oubli="http://$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' emrys-ren-1 | cut -d ' ' -f 1):8765/health"
answer() { curl -s -m 5 -o /dev/null -w '%{time_total}' "$oubli" || true; }
echo "== Oubli answers in $(answer) s before the download, started $(date -u +%T)"
timeout 1800 docker pull -q "$image" &
pull=$!
slow=0 slowest=0
while kill -0 $pull 2> /dev/null; do
  took=$(answer)
  slowest=$(echo "$took $slowest" | awk '{ print ($1 > $2) ? $1 : $2 }')
  if [ "$(echo "$took" | awk '{ print ($1 > 2) }')" = 1 ]; then slow=$((slow + 1)); else slow=0; fi
  [ $slow -lt 2 ] || { kill $pull; echo "stopped the download: Oubli took $took s to answer"; exit 1; }
  sleep 3
done
wait $pull
echo "== downloaded by $(date -u +%T); Oubli's slowest answer meanwhile: $slowest s"
trap 'docker rm -f crawl4ai-try' EXIT
docker run -d --name crawl4ai-try --network "$(docker inspect -f '{{.HostConfig.NetworkMode}}' emrys-ren-1)" --memory 4g --shm-size 1g \
  -e CRAWL4AI_API_TOKEN="$(openssl rand -hex 32)" -e GUNICORN_BIND=0.0.0.0:11235 \
  -e GUNICORN_CMD_ARGS='--config /start/robots.py' -v "$REPO/deploy/vm/crawl4ai:/start:ro" "$image"
for i in $(seq 30); do
  docker exec -i crawl4ai-try curl -sf -m 5 http://localhost:11235/health > /dev/null && break
  sleep 2
done
echo "== from Oubli's container"
docker exec emrys-ren-1 curl -s -m 10 -o /dev/null -w '%{http_code}\n' http://crawl4ai-try:11235/health || true
# Pages their websites open to automated readers, then one Wikipedia's robots.txt closes and one inside this network.
docker exec -i crawl4ai-try python - <<'PY'
import asyncio
import os
import time

import httpx

PAGES = (
    "https://example.com/",
    "https://en.wikipedia.org/wiki/Hiking_boot",
    "https://www.nps.gov/zion/planyourvisit/hiking.htm",
    "https://docs.python.org/3/library/asyncio.html",
    "https://www.nasa.gov/missions/",
    "https://arxiv.org/abs/1706.03762",
    "https://www.gutenberg.org/ebooks/1342",
    "https://www.openstreetmap.org/about",
    "https://en.wikipedia.org/w/index.php?title=Hiking_boot&action=history",
    "http://ren:8765/health",
)


async def read(client: httpx.AsyncClient, url: str) -> None:
    start = time.monotonic()
    try:
        answer = await client.post("/md", json={"url": url})
        text = answer.json().get("markdown") if answer.is_success else answer.text
    except httpx.HTTPError as error:
        print(f"{url}: {error!r}")
        return
    print(f"{url}: {answer.status_code}, {time.monotonic() - start:.1f} s, {len(text or '')} characters: {(text or '')[:160]!r}")


async def main() -> None:
    headers = {"Authorization": f"Bearer {os.environ['CRAWL4AI_API_TOKEN']}"}
    async with httpx.AsyncClient(base_url="http://localhost:11235", headers=headers, timeout=90) as client:
        await asyncio.gather(*(read(client, url) for url in PAGES))


asyncio.run(main())
PY
echo "peak memory, bytes: $(cat "/sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' crawl4ai-try).scope/memory.peak" || true)"
echo "== Oubli answers in $(answer) s"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
free -m
docker logs --tail 40 crawl4ai-try 2>&1
