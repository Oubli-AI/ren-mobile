# Read only: which conversations the model requests came from. Counts the assistant messages (one per model call) in every
# agent's saved turns since 2026-12-17, per day and agent, the model calls each Squad run since then recorded, and, per hour
# of the journal, which records Oubli touched most. A Squad run's file over 200 MB is left out. Prints counts and ids, no
# text, and calls no model.
echo "== per hour: the records Oubli touched most"
journalctl CONTAINER_NAME=emrys-ren-1 -o short-iso --utc --no-pager 2>/dev/null \
  | { grep -aoE '^[0-9T:-]{13}|resolve/panel%2Fusers%2F[0-9a-f]{64}%2F[^ ?"]+' || true; } \
  | awk '/^2/ { h = $0; next } { gsub("%2F", "/"); split($0, p, "/"); n[h " " substr(p[4], 1, 8) " " p[5] " " substr(p[6], 1, 24) " " substr(p[7], 1, 44)]++ } END { for (k in n) if (n[k] >= 40) print n[k], k }' \
  | sort -k2,2 -k1,1nr | head -n 90
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
from collections import Counter

from huggingface_hub import HfApi

from agent.api.core import config
from agent.api.core.panel_storage import get_panel_storage

LIMIT = 200 * 1024 * 1024


async def main() -> None:
    panel = get_panel_storage()
    turns, calls = Counter(), Counter()
    keys = await panel.list("panel/users/")
    for key in keys:
        parts = key.split("/")
        if len(parts) == 7 and parts[3] == "memory" and parts[4] in ("journal", "transcripts") and parts[6][:8] >= "20261217" \
                and parts[6].endswith("-turn.md"):
            data = await panel.read(key) or b""
            name = (parts[6][:8], parts[2][:8], parts[5])
            turns[name] += 1
            calls[name] += (b"\n" + data).count(b"\nassistant: ")
    print("== saved turns since Dec 17: day, account, agent, turns, model calls")
    for name in sorted(turns):
        print(*name, turns[name], calls[name])
    print("total model calls", sum(calls.values()))
    print("== Squad runs: file MB, model calls recorded")
    runs = [key for key in keys if "/deep_research/runs/" in key and key.endswith("/events.json")]
    api = HfApi(token=config.HF_TOKEN) if hasattr(config, "HF_TOKEN") else HfApi()
    for key in sorted(runs):
        info = list(api.get_bucket_paths_info("IAMRonHIT/RonBrowserRebuildBucket", [key]))
        size = getattr(info[0], "size", 0) if info else 0
        if size > LIMIT:
            print(key.split("/")[-2], size // 1_000_000, "left out")
            continue
        data = await panel.read(key) or b""
        print(key.split("/")[-2], size // 1_000_000, data.count(b'"timeToFirstByteMs"'))


asyncio.run(main())
PY
