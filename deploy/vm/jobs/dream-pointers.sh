# Deletes the 7 memory/dreams/pending.json pointers an older build of Oubli left in the storage bucket (Tim, 2026-12-23):
# Oubli reads every file in that folder as a review and fails on them. The reviews themselves stay. Each pointer is
# deleted only while it still holds the version that was backed up. Prints the start of each account's hash, no contents.
docker compose exec -T ren python - <<'PY'
import asyncio
import json

from agent.api.core.panel_storage import get_panel_storage

POINTERS = {
    "0c11c86dc1e0a4c521584d5db0d7e9edf62e2d96becd4227ba90e96de22e3c0e": "20261215T112851553308",
    "37a8eec1ce19687d132fe29051dca629d164e2c4958ba141d5f4133a33f0688f": "20261221T072837233836",
    "6e80deb9dcdc800d0c3a3b7208ffbfbfeee098e87635d9f42673f8e5868cec03": "20261220T040819985086",
    "7120c7cc8f7895e3b7a37941510dc956d1b0f1e3bfbb8b721fb0da522646fc98": "20261222T234653965934",
    "77743633d4fda9c808c063a51ccf5f33dcba3021ca03f5608d6a46471426df4c": "20261206T210615768699",
    "9a64b5de41de44aa10e95e62dafce1270bf6781fab8d28683164c8ab5a9e5d63": "20261204T104334170346",
    "dcc11f6b12988beda33e5c19dcde4d7756ee6f2eefa881660c90cbb8d66bb94a": "20261211T095431149661",
}


async def main() -> None:
    storage = get_panel_storage()
    for account, version in POINTERS.items():
        folder = f"panel/users/{account}/memory/dreams/"
        key = f"{folder}pending.json"
        before = set(await storage.list(folder))
        data = await storage.read(key) if key in before else None
        if data is None:
            print(account[:8], "already gone")
        elif json.loads(data) != {"version": version}:
            print(account[:8], "KEPT: it changed since the backup")
        else:
            await storage.delete(key)
            after = set(await storage.list(folder))
            print(account[:8], "deleted" if before - after == {key} else "CHECK", "reviews kept:", len(after))


asyncio.run(main())
PY
