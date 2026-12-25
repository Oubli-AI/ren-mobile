# Read only: how many model calls the chats, saved sessions and Squad runs changed since Mistral 5 Flash came out hold, with
# their model and whether they name the desktop's folders or the server's. Each call counts once, by its own two timings.
# Uses the listing mac-records.sh kept, then reads about 200 files as streams, one at a time and half a second apart, to
# stay far below the storage's request limit. Prints counts, dates and ids, no text, and calls no model.
docker compose exec -T ren nice -n 15 python - <<'PY'
import json
import os
import re
import time
from collections import Counter
from pathlib import Path

import httpx

BUCKET = "IAMRonHIT/RonBrowserRebuildBucket"
CALL = re.compile(rb'"latencyMs": ?(\d+)[^{}]{0,40}"timeToFirstByteMs": ?(\d+)|"timeToFirstByteMs": ?(\d+)[^{}]{0,40}"latencyMs": ?(\d+)')
MODEL = re.compile(rb'"(?:model_id|modelId|model)": ?"([a-zA-Z0-9./_-]{4,50})"')
WHERE = {"Mac": re.compile(rb"/Users/tims-stuff"), "server": re.compile(rb"/opt/ren|/app/agent|/data/deep")}
SKIP = {"dr-5505bc71ac3447ac"}
listing = json.loads(Path("/tmp/run-steps/listing.json").read_text())
wanted = [row for row in sorted(listing, key=lambda row: row[2]) if row[2] >= "2026-12-17" and (
    "/panel-runtime/" in row[0] or "/session/" in row[0] or "/deep_research/runs/" in row[0]) and not any(run in row[0] for run in SKIP)
    and row[1] and row[1] > 2000 and not row[0].endswith("/run.json")]
print("files to read", len(wanted))
all_calls, by_day, by_place, done = set(), Counter(), Counter(), 0
with httpx.Client(follow_redirects=True, timeout=300, headers={"Authorization": f"Bearer {os.environ['HF_TOKEN']}"}) as client:
    for path, size, when in wanted:
        if done >= 260:
            print("stopped at 260 files")
            break
        done += 1
        calls, models, places, tail = set(), Counter(), Counter(), b""
        with client.stream("GET", f"https://huggingface.co/buckets/{BUCKET}/resolve/{path.replace('/', '%2F')}") as answer:
            if answer.status_code != 200:
                print("http", answer.status_code, path[-60:])
                if answer.status_code == 429:
                    break
                continue
            for piece in answer.iter_bytes(1 << 20):
                text = tail + piece
                calls.update(tuple(part for part in found.groups() if part) if found.group(1) else (found.group(4), found.group(3)) for found in CALL.finditer(text))
                models.update(found.group(1).decode() for found in MODEL.finditer(text))
                for name, mark in WHERE.items():
                    places[name] += len(mark.findall(text))
                tail = text[-300:]
        fresh = calls - all_calls
        all_calls |= calls
        place = "Mac" if places["Mac"] > places["server"] else "server" if places["server"] else "unknown"
        by_day[when[:10]] += len(fresh)
        by_place[place] += len(fresh)
        if calls:
            parts = path.split("/")
            print(when[:16], parts[2][:8], "/".join(parts[3:])[:88], round(size / 1e6, 1), "MB calls", len(calls), "new", len(fresh), place, dict(places),
                  dict(models.most_common(3)))
        time.sleep(0.5)
print("== calls not counted before, by the day the file last changed", dict(sorted(by_day.items())))
print("== by place", dict(by_place), "total", len(all_calls))
PY
