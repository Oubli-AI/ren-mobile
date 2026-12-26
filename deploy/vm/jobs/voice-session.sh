# Read only, no model call (Tim, 03:39 UTC Dec 26 2026: "Please review my interaction with the live agent"): the messages
# Oubli's own session storage holds for his Live session agent-2793756b (03:33 to 03:41 UTC), in order: who spoke, text,
# each tool call with its input, and each tool result's status and text. Images are named, not printed. Prints no env
# files or tokens.
docker compose exec -T ren python - <<'PY'
import asyncio
import json

from agent.api.core.panel_agent import get_user_session_storage

USER = "f67117b6-82b3-4bcf-b20d-980d5e140af1"
SESSION = "agent-2793756b-727f-4ba9-ab01-435af10f3320"


def short(value: object, size: int) -> str:
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
    return text if len(text) <= size else text[:size] + f"... ({len(text)} chars)"


def block(item: dict) -> str:
    if "text" in item:
        return "text: " + short(item["text"], 500)
    if "toolUse" in item:
        use = item["toolUse"]
        return f"tool call {use.get('name')} {short(use.get('input'), 400)}"
    if "toolResult" in item:
        result = item["toolResult"]
        parts = [short(part["text"], 400) if "text" in part else f"[{next(iter(part), '?')}]" for part in result.get("content", [])]
        return f"tool result {result.get('status')}: " + " | ".join(parts)
    return f"[{next(iter(item), '?')}]"


async def main() -> None:
    storage = get_user_session_storage(USER).namespace("session")  # where SnapshotSessionManager keeps it
    keys = sorted(await storage.list(f"{SESSION}/"))
    print("keys:", *keys, sep="\n  ")
    for key in keys:
        if not key.endswith("snapshot_latest.json"):
            continue
        snapshot = json.loads(await storage.read(key))
        state = snapshot.get("data") or snapshot
        messages = state.get("messages") or snapshot.get("messages") or []
        print(f"== {key}: {len(messages)} messages")
        for number, message in enumerate(messages):
            for item in message.get("content", []):
                print(f"{number:3} {message.get('role')}: {block(item)}")


asyncio.run(main())
PY
