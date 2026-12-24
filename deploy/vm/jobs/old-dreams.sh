# Moves the 3 memory reviews in the old format (no "status") out of the "default" account's memory/dreams/ into
# memory/dreams-v1/, where Oubli keeps old reviews (agent/api/core/migrate_brain.py) (Tim, 2026-12-24). Oubli reads
# every file in memory/dreams/ as a review and stops on these. Nothing is deleted: each file is copied first, and
# removed from memory/dreams/ only once the copy reads back the same and the file still has no status.
docker compose exec -T ren python - <<'PY'
import asyncio
import json

from agent.api.core.panel_storage import get_panel_storage

ACCOUNT = "37a8eec1ce19687d132fe29051dca629d164e2c4958ba141d5f4133a33f0688f"  # sha256("default")
OLD = ("20261127T065125192822", "20261202T225134045846", "20261204T070736551328")


async def main() -> None:
    storage = get_panel_storage()
    folder = f"panel/users/{ACCOUNT}/memory/dreams/"
    for version in OLD:
        key = f"{folder}{version}.json"
        kept = f"panel/users/{ACCOUNT}/memory/dreams-v1/{version}.json"
        data = await storage.read(key)
        if data is None:
            print(version, "already gone from dreams/:", "kept in dreams-v1" if await storage.read(kept) else "CHECK")
        elif "status" in json.loads(data):
            print(version, "KEPT: it has a status now")
        else:
            await storage.write(kept, data)
            if await storage.read(kept) == data:
                await storage.delete(key)
                print(version, "moved to dreams-v1")
            else:
                print(version, "CHECK: the copy did not read back the same; original left in place")
    print("reviews left in dreams/:", len([k for k in await storage.list(folder) if k.endswith(".json")]))


asyncio.run(main())
PY
