# Moves Tim's Context Agent from Mistral Large to Mistral 5 Flash (Tim, 2026-12-24). A conversation keeps the model it
# started on (panel_runtime.py: "Session selection cannot change"), so its saved record is changed once, with Oubli
# stopped, so no copy of the conversation open in Oubli writes the old model back. Run it between swap-stop and
# swap-start. The record is copied to panel-runtime-before-flash/ first.
#
# It was last saved on Dec 22 in the journal's version 2, which only ren 71e151de wrote and 04e42f33 took back out: Oubli
# reads version 1 and answers "Unsupported panel runtime journal version", so the Context Agent could not run at all. Both
# versions hold the same fields, but 1 also keeps the last run's events for a page still watching it, and there is none.
docker compose stop ren
docker compose run --rm --no-deps -T ren python - <<'PY'
import asyncio
import hashlib
import json

from agent.api.core.panel_storage import get_user_session_storage

USER = "f67117b6-82b3-4bcf-b20d-980d5e140af1"


async def main() -> None:
    # The runtime's own storage and key for the conversation (panel_runtime.py, SessionRun.key).
    storage = get_user_session_storage(USER)
    name = f"{hashlib.sha256(f'context-{USER}'.encode()).hexdigest()}.json"
    key = f"panel-runtime/{name}"
    data = await storage.read(key)
    if data is None:
        print("CHECK: no Context Agent record at", key)
        return
    record = json.loads(data)
    print("before:", record.get("selection"))
    print("version:", record.get("version"), "status:", record.get("status"), "messages:", len(record["messages"]))
    if record["selection"].get("model_id") == "mistral-5-flash" and record.get("version") == 1:
        print("already on Mistral 5 Flash")
        return
    kept = f"panel-runtime-before-flash/{name}"
    await storage.write(kept, data)
    if await storage.read(kept) != data:
        print("CHECK: the copy did not read back the same; nothing changed")
        return
    record["selection"] = {**record["selection"], "provider": "mistral", "model_id": "mistral-5-flash",
                           "reasoning_effort": None}
    if record.get("version") == 2:
        record |= {"version": 1, "events": []}
    await storage.write(key, json.dumps(record).encode())
    saved = json.loads(await storage.read(key))
    print("after:", saved["selection"], "version:", saved["version"], "messages:", len(saved["messages"]))


asyncio.run(main())
PY
docker compose up -d --no-build --no-deps ren
