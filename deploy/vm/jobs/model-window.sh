# Read only: what ran between 2026-12-22 and 2026-12-24. Every Squad run's own dates, model and account, the model calls its
# saved steps hold (each counted once by its two timings, since old runs saved whole copies; read as a stream, so a large
# file needs no memory), the helpers it started by name; chats changed in the window; and the logs that survive (kept
# containers, saved job logs). Prints counts, names and dates, no text, and calls no model.
echo "== containers kept, with their logs' first and last line"
for name in $(docker ps -a --format '{{.Names}}' | grep -E 'ren|laptop|code'); do
  echo "$name $(docker inspect --format '{{.Config.Image}} {{.State.Status}} {{.Created}} {{.HostConfig.LogConfig.Type}}' "$name") $(docker logs --timestamps "$name" 2>&1 | sed -n '1p;$p' | cut -c1-16 | paste -sd' ') mistral=$(docker logs "$name" 2>&1 | grep -acE 'POST https://api\.mistral\.ai' || true)"
done
echo "== other files with Oubli's log lines"
{ grep -rlaE 'POST https://api\.mistral\.ai' /opt/emrys /opt/oubli-deploy /var/lib/docker/containers --include='*.log*' --include='*.txt' --exclude-dir=ren_data 2>/dev/null || true; } | while read -r log; do
  echo "$log $({ grep -aE 'POST https://api\.mistral\.ai' "$log" || true; } | grep -aoE '20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}' | sort | uniq -c | paste -sd' ')"
done | cut -c1-600
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
import json
import os
import re
from collections import Counter

import httpx

from agent.api.core.panel_storage import get_panel_storage

BUCKET = "https://huggingface.co/buckets/IAMRonHIT/RonBrowserRebuildBucket/resolve/"
CALL = re.compile(rb'"latencyMs": ?(\d+)[^{}]{0,40}"timeToFirstByteMs": ?(\d+)|"timeToFirstByteMs": ?(\d+)[^{}]{0,40}"latencyMs": ?(\d+)')
HELPER = re.compile(rb'"toolUseId": ?"([^"]{1,80})", ?"name": ?"([a-z_A-Z0-9-]{1,60})"')


async def main() -> None:
    panel = get_panel_storage()
    keys = await panel.list("panel/users/")
    print("== Squad runs since Dec 22")
    async with httpx.AsyncClient(follow_redirects=True, timeout=None, headers={"Authorization": f"Bearer {os.environ['HF_TOKEN']}"}) as client:
        for key in sorted(keys):
            if "/deep_research/runs/" not in key or not key.endswith("/run.json"):
                continue
            meta = json.loads(await panel.read(key) or b"{}")
            if str(meta.get("updated_at", "")) < "2026-12-22":
                continue
            calls, tools, size, tail = set(), {}, 0, b""
            async with client.stream("GET", BUCKET + key.removesuffix("run.json").replace("/", "%2F") + "events.json") as answer:
                status = answer.status_code
                async for piece in answer.aiter_bytes(1 << 20):
                    size += len(piece)
                    text = tail + piece
                    calls.update(found.groups() for found in CALL.finditer(text))
                    tools.update((found.group(1), found.group(2)) for found in HELPER.finditer(text))
                    tail = text[-400:]
            print(meta["session_id"], key.split("/")[2][:8], str(meta.get("created_at"))[:16], str(meta.get("updated_at"))[:16], meta.get("status"),
                  (meta.get("selection") or {}).get("model_id"), "http", status, size // 1_000_000, "MB; model calls", len(calls))
            print("   tools:", dict(Counter(name.decode() for name in tools.values()).most_common(14)))


asyncio.run(main())
PY
