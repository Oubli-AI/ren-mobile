# Makes two of Tim's chats from 2026-12-22 open again. They were last saved in the journal's version 2, which only ren
# 71e151de wrote and 04e42f33 took back out, so Oubli answers "Unsupported panel runtime journal version". Both versions
# hold the same fields; 1 also keeps the last run's events for a page still watching it, and neither chat is running.
# Each record is copied to panel-runtime-before-version-1/ first, and its messages are checked after. Oubli stays up:
# it can't have either chat open.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
import hashlib
import json

from agent.api.core.panel_storage import get_user_session_storage

CHATS = (("f67117b6-82b3-4bcf-b20d-980d5e140af1", "agent-9b3164cc-6082-41d0-bde4-31f038e05bbd"),
         ("f67117b6-82b3-4bcf-b20d-980d5e140af1", "agent-1cf68ceb-71e7-4b81-a085-55a7f0b52dfa"))


async def reopen(user_id: str, session_id: str) -> None:
    # The runtime's own storage and key for the conversation (panel_runtime.py, SessionRun.key).
    storage = get_user_session_storage(user_id)
    name = f"{hashlib.sha256(session_id.encode()).hexdigest()}.json"
    key, kept = f"panel-runtime/{name}", f"panel-runtime-before-version-1/{name}"
    data = await storage.read(key)
    record = json.loads(data) if data else {}
    print(session_id, "version:", record.get("version"), "status:", record.get("status"),
          "messages:", len(record.get("messages", [])))
    if record.get("version") != 2 or record["status"] not in ("completed", "failed", "cancelled"):
        print("  left as it is")
        return
    await storage.write(kept, data)
    if await storage.read(kept) != data:
        print("  CHECK: the copy did not read back the same; nothing changed")
        return
    await storage.write(key, json.dumps(record | {"version": 1, "events": []}, ensure_ascii=False).encode())
    saved = json.loads(await storage.read(key))
    same = {name: value for name, value in saved.items() if name not in ("version", "events")} == {
        name: value for name, value in record.items() if name != "version"}
    print("  version:", saved["version"], "messages:", len(saved["messages"]), "everything else the same:", same)


async def main() -> None:
    for user_id, session_id in CHATS:
        await reopen(user_id, session_id)


asyncio.run(main())
PY
