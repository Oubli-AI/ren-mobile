# Starts Crawl4AI's server alone, beside everything that runs (nothing is restarted, and nothing uses it yet), has it read
# public pages, prints what came back and the memory it took, and stops it. No model is called. Makes its token on first
# use, on this server only.
[ -s crawl4ai.env ] || (umask 077; echo "CRAWL4AI_API_TOKEN=$(openssl rand -hex 32)" > crawl4ai.env)
rm -rf crawl4ai && cp -a "$REPO/deploy/vm/crawl4ai" crawl4ai
compose() { docker compose --project-directory . -f "$REPO/deploy/vm/compose.yaml" "$@"; }
free -m; df -h /
timeout 1800 docker compose --project-directory . -f "$REPO/deploy/vm/compose.yaml" pull -q crawl4ai
trap 'compose stop crawl4ai' EXIT
compose up -d --no-build --no-deps crawl4ai
for i in $(seq 30); do
  compose exec -T crawl4ai curl -sf -m 5 http://localhost:11235/health > /dev/null && break
  sleep 2
done
echo "== from Oubli's container"
docker exec emrys-ren-1 curl -s -m 10 -o /dev/null -w '%{http_code}\n' http://crawl4ai:11235/health || true
# Pages their websites open to automated readers, then one Wikipedia's robots.txt closes and one inside this network.
compose exec -T crawl4ai python - <<'PY'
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
echo "peak memory, bytes: $(cat "/sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' emrys-crawl4ai-1).scope/memory.peak" || true)"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
free -m
compose logs --tail 40 crawl4ai
