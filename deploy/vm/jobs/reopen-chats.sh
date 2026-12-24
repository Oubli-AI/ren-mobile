# Makes four chats and one Squad run, last saved by ren 71e151de (Dec 19 to 22, 2026) in formats 04e42f33 took back out,
# readable again (Tim's two chats of Dec 22 were the first run of this job).
# - A chat: the journal's version 2, which Oubli answers with "Unsupported panel runtime journal version". Version 1 holds
#   the same fields and also the last run's events for a page still watching it; none of these chats is running. The record
#   is copied to panel-runtime-before-version-1/ first.
# - The Squad run: its steps in events/chunk-*.ndjson, where Oubli reads events.json. The pieces stay.
# Everything is read back through Oubli's own loaders, in a process of its own, and only counts are printed. Oubli stays up.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
import json
import re

from agent.api.core import deep_research
from agent.api.core.panel_runtime import SessionRun
from agent.api.core.panel_storage import get_scoped_storage, get_user_session_storage

#: Each chat by its account's folder and its record's name, as the bucket lists them.
SIGNED_OUT_DESKTOP = "37a8eec1ce19687d132fe29051dca629d164e2c4958ba141d5f4133a33f0688f"
SIGNED_OUT_PHONE = "6e80deb9dcdc800d0c3a3b7208ffbfbfeee098e87635d9f42673f8e5868cec03"
CHATS = ((SIGNED_OUT_DESKTOP, "b9abb70c812ef34ba0463ce73cb2545624a67738c2a43317c42f53e105ab6368"),
         (SIGNED_OUT_PHONE, "2a785ba96212a156b32d30b3ac880d6df5630db983b6a2bc438be3eec1b275dd"),
         (SIGNED_OUT_PHONE, "7486000a5b7beaab364a7423d888f0baf4d18a751e125fdff589e4e387deddfd"),
         (SIGNED_OUT_PHONE, "a2dff791576343d1f6aed42c5f1674692b81e6d97709f789f895cffee784c7ee"))
RUN = ("f67117b6-82b3-4bcf-b20d-980d5e140af1", "dr-b401fd9083b34e7b")


async def opens(storage, session_id: str) -> str:
    """What Oubli's own loader makes of the chat."""
    run = SessionRun("reopen-chats", session_id, storage, history_limit=2048, history_bytes=8 * 1024 * 1024, factory=None)
    try:
        await run._load()
    except ValueError as error:
        return f"refused: {error}"
    return f"opens: {run.status}, {len(run.messages)} messages"


async def reopen(account: str, name: str) -> None:
    storage = get_scoped_storage(f"panel/users/{account}")
    key, kept = f"panel-runtime/{name}.json", f"panel-runtime-before-version-1/{name}.json"
    first = (await storage.read(sorted(await storage.list(f"panel-runtime/{name}/events/"))[0])).decode()
    session_id = json.loads(first.splitlines()[0])["session_id"]
    data = await storage.read(key)
    record = json.loads(data)
    print("chat", name[:8], "messages:", len(record["messages"]), "before:", await opens(storage, session_id))
    if record["version"] != 2 or record["status"] not in ("completed", "failed", "cancelled"):
        print("  left as it is:", record["version"], record["status"])
        return
    await storage.write(kept, data)
    if await storage.read(kept) != data:
        print("  CHECK: the copy did not read back the same; nothing changed")
        return
    await storage.write(key, json.dumps(record | {"version": 1, "events": []}, ensure_ascii=False).encode())
    saved = json.loads(await storage.read(key))
    same = {field: value for field, value in saved.items() if field not in ("version", "events")} == {
        field: value for field, value in record.items() if field != "version"}
    print("  after:", await opens(storage, session_id), "| everything else the same:", same)


async def rejoin(user_id: str, session_id: str) -> None:
    storage = get_user_session_storage(user_id)
    before = await deep_research.load_run(user_id, session_id)
    print("squad", session_id, before.meta["status"], "active:", before.meta["active"], "steps before:", len(before.events))
    deep_research._RUNS.clear()
    root = deep_research._run_key(session_id, "")
    pieces = sorted(key for key in await storage.list(f"{root}events/") if key.endswith(".ndjson"))
    numbers = [int(re.search(r"chunk-(\d+)\.ndjson$", key).group(1)) for key in pieces]
    if before.events or before.meta["active"] or numbers != list(range(102)) or await storage.read(f"{root}events.json"):
        print("  CHECK: not as expected; nothing changed:", len(numbers), "pieces")
        return
    raw = [(await storage.read(key)).decode() for key in pieces]
    # One step a line, split on the newline that json.dumps never leaves inside one.
    steps = [[json.loads(line) for line in piece.split("\n") if line] for piece in raw]
    joined = [step for piece in steps for step in piece]
    await storage.write(f"{root}events.json", json.dumps(joined).encode())
    after = (await deep_research.load_run(user_id, session_id)).events
    place, exact = 0, True
    for piece in raw:
        lines = [line for line in piece.split("\n") if line]
        exact = exact and [json.dumps(step) for step in after[place:place + len(lines)]] == lines
        place += len(lines)
    repeats = sum(bool(one and two) and one[-len(two):] == two for one, two in zip(steps, steps[1:]))
    print("  pieces:", len(pieces), "steps in them:", place, "steps after:", len(after),
          "| every step the same, once, in order:", exact and place == len(after), "| pieces saved twice:", repeats)
    print("  pieces still there:", len([key for key in await storage.list(f"{root}events/") if key.endswith(".ndjson")]))


async def main() -> None:
    for account, name in CHATS:
        await reopen(account, name)
    await rejoin(*RUN)


asyncio.run(main())
PY
