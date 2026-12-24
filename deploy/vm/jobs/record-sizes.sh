# Read only: how many saved records Oubli keeps per account and kind (chats, Squad runs, journals and transcripts per agent
# and day), which accounts wait for memory dreaming, and when each dream was saved. Lists names only, reads no
# conversation, and calls no model.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import asyncio
from collections import Counter

from agent.api.core.panel_storage import get_panel_storage


async def main() -> None:
    panel = get_panel_storage()
    print("waiting for dreaming:", [key.rsplit("/", 1)[-1][:8] for key in await panel.list("panel/dreams-pending/")])
    keys = await panel.list("panel/users/")
    print("records:", len(keys))
    kinds, days, dreams = Counter(), Counter(), []
    for key in keys:
        user, _, rest = key.removeprefix("panel/users/").partition("/")
        parts = rest.split("/")
        kinds[(user[:8], "/".join(parts[:2]) if parts[0] == "memory" else parts[0])] += 1
        if rest.startswith(("memory/journal/", "memory/transcripts/")) and len(parts) == 4:
            days[(parts[3][:8], user[:8], parts[1], parts[2], parts[3].rsplit("-", 1)[-1])] += 1
        if rest.startswith("memory/dreams"):
            dreams.append(f"{user[:8]} {parts[1]} {parts[-1]}")
    for name, count in sorted(kinds.items()):
        print(count, *name)
    print("== journal and transcript entries per day")
    for name, count in sorted(days.items()):
        print(count, *name)
    print("== dreams", *sorted(dreams), sep="\n")


asyncio.run(main())
PY
