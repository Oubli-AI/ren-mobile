# Read only: the model calls and tokens saved in each Squad run since 2026-12-22 and in the chats changed since then, split
# by the fields each provider's answers carry. A run's file is read as a stream and each call is counted once by its own
# numbers. Prints counts and token sums, no text, and calls no model.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
import json
import os
import re
from collections import defaultdict

import httpx

from agent.api.core.panel_storage import get_panel_storage

BUCKET = "https://huggingface.co/buckets/IAMRonHIT/RonBrowserRebuildBucket/resolve/"
USAGE = re.compile(rb'"usage": ?\{([^{}]*"inputTokens"[^{}]*)\}, ?"metrics": ?\{([^{}]*)\}')


async def count(client: httpx.AsyncClient, key: str) -> dict[str, list[int]]:
    seen, tail = set(), b""
    async with client.stream("GET", BUCKET + key.replace("/", "%2F")) as answer:
        async for piece in answer.aiter_bytes(1 << 20):
            text = tail + piece
            seen.update(found.groups() for found in USAGE.finditer(text))
            tail = text[-1000:]
    sums: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0, 0])
    for usage, _ in seen:
        fields = json.loads(b"{" + usage + b"}")
        kind = "+".join(sorted(name.removesuffix("Tokens") for name in fields if name not in ("inputTokens", "outputTokens", "totalTokens")))
        row = sums[kind or "plain"]
        for index, value in enumerate((1, fields.get("inputTokens", 0), fields.get("outputTokens", 0), fields.get("cacheReadInputTokens", 0))):
            row[index] += value
    return sums


async def main() -> None:
    panel = get_panel_storage()
    keys = await panel.list("panel/users/")
    async with httpx.AsyncClient(follow_redirects=True, timeout=None, headers={"Authorization": f"Bearer {os.environ['HF_TOKEN']}"}) as client:
        print("== Squad runs: fields, calls, input, output, cached input")
        for key in sorted(keys):
            if "/deep_research/runs/" in key and key.endswith("/run.json"):
                meta = json.loads(await panel.read(key) or b"{}")
                if str(meta.get("updated_at", "")) >= "2026-12-22":
                    print(meta["session_id"], str(meta["created_at"])[:16], dict(await count(client, key.removesuffix("run.json") + "events.json")))
        print("== chats changed since Dec 22: fields, calls, input, output, cached input")
        for key in sorted(keys):
            parts = key.split("/")
            if len(parts) == 5 and parts[3] == "panel-runtime" and key.endswith(".json"):
                record = json.loads(await panel.read(key) or b"{}")
                stamp = str(record.get("updated_at", ""))
                if stamp >= "2026-12-22" or stamp.startswith("179"):
                    print(parts[2][:8], parts[4][:8], stamp[:16], record.get("status"), record.get("recoveries"),
                          (record.get("selection") or {}).get("model_id"), dict(await count(client, key)))


asyncio.run(main())
PY
