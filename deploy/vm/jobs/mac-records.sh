# Read only: which saved records changed since Mistral 5 Flash came out (2026-12-17), by day, account and kind, and which
# Squad runs' own notes name the desktop's folders. One listing of the storage bucket, kept in the container's
# /tmp/run-steps, and one small file per Squad run. Prints counts, dates and ids, no text, and calls no model.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren nice -n 15 python - <<'PY'
import json
import os
import re
from collections import Counter
from pathlib import Path

import httpx
from huggingface_hub import HfApi

BUCKET = "IAMRonHIT/RonBrowserRebuildBucket"
kept = Path("/tmp/run-steps/listing.json")
if not kept.exists():
    kept.parent.mkdir(exist_ok=True)
    found = []
    for entry in HfApi(token=os.environ["HF_TOKEN"]).list_bucket_tree(BUCKET, prefix="panel/", recursive=True):
        when = next((str(value) for name in ("mtime", "last_modified", "uploaded_at") if (value := getattr(entry, name, None))), "")
        found.append([entry.path, getattr(entry, "size", 0), when])
    kept.write_text(json.dumps(found))
listing = json.loads(kept.read_text())
print("records", len(listing), "with a date", sum(bool(row[2]) for row in listing))
new, size, last = Counter(), Counter(), {}
for path, bytes_, when in listing:
    if when < "2026-12-17":
        continue
    parts = path.split("/")
    kind = "/".join(parts[3:5]) if len(parts) > 5 and parts[3] in ("memory", "deep_research") else parts[3] if len(parts) > 4 else parts[1]
    who = parts[2][:8] if parts[1] == "users" and len(parts) > 3 else "-"
    new[(when[:10], who, kind)] += 1
    size[(when[:10], who, kind)] += bytes_ or 0
print("== records last changed per day: day, account, kind, files, MB")
for name, count in sorted(new.items()):
    print(*name, count, round(size[name] / 1e6, 1))
print("== Squad runs changed since Dec 17")
with httpx.Client(follow_redirects=True, timeout=120, headers={"Authorization": f"Bearer {os.environ['HF_TOKEN']}"}) as client:
    for path, _, when in sorted(listing, key=lambda row: row[2]):
        if when >= "2026-12-17" and path.endswith("/run.json"):
            text = client.get(f"https://huggingface.co/buckets/{BUCKET}/resolve/{path.replace('/', '%2F')}").text
            meta = json.loads(text)
            events = next((row[1] for row in listing if row[0] == path.removesuffix("run.json") + "events.json"), 0)
            print(meta.get("session_id"), path.split("/")[2][:8], str(meta.get("created_at"))[:16], str(meta.get("updated_at"))[:16], meta.get("status"),
                  (meta.get("selection") or {}).get("model_id"), round((events or 0) / 1e6, 1), "MB",
                  "Mac" if "/Users/" in text else "server" if re.search(r"/opt/|/app/|/data/", text) else "no folder named")
PY
