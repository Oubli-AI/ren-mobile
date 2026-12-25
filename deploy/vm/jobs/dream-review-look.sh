# Read only: why a memory review's Approve and X seem to do nothing (Tim, 2026-12-25). Prints, from Oubli's (ren) log of
# the last 3 days, the review calls (GET /context/dream, POST /context/dream/<version>) per hour with their answer, and the
# storage writes and deletes in memory/dreams/ per hour; then, for each account, the reviews in memory/dreams/ that wait,
# with each one's agents and operations. Prints no page text, no user ids and no tokens.
log=$(mktemp)
journalctl CONTAINER_NAME=emrys-ren-1 --since "-3 days" -o short-iso --utc --no-pager >"$log" 2>/dev/null
echo "== review calls per hour: hour, call, answer, count"
grep -aE '"(GET|POST) /context/dream' "$log" \
  | sed -E 's/^([0-9-]{10}T[0-9]{2}).*"(GET|POST) (\/context\/dream)(\/[0-9T]+)?[^"]*" ([0-9]{3}).*/\1 \2 \3\4 \5/' \
  | awk '{ v = ($3 ~ /dream\/[0-9]/) ? "POST-version" : $2; print $1, v, $4 }' | sort | uniq -c | tail -n 80
echo "== POST versions with their answers (newest 40)"
grep -aE '"POST /context/dream/' "$log" | sed -E 's/^([0-9:T-]{19}).*"POST \/context\/dream\/([0-9T]+)[^"]*" ([0-9]{3}).*/\1 \2 \3/' | tail -n 40
echo "== storage calls on memory/dreams/ per hour"
grep -a 'memory/dreams/' "$log" | grep -aoE '^[0-9-]{10}T[0-9]{2}|(GET|PUT|POST|DELETE|HEAD) ' | paste - - 2>/dev/null | sort | uniq -c | tail -n 60
rm -f "$log"
docker compose exec -T ren python - <<'PY'
import asyncio
import json

from agent.api.core.panel_storage import get_panel_storage


async def main() -> None:
    storage = get_panel_storage()
    # The owner's account and the "default" one (sha256 of each user id, as panel_storage names them).
    accounts = ("7120c7cc8f7895e3b7a37941510dc956d1b0f1e3bfbb8b721fb0da522646fc98",
                "37a8eec1ce19687d132fe29051dca629d164e2c4958ba141d5f4133a33f0688f")
    for account in accounts:
        folder = f"panel/users/{account}/memory/dreams/"
        names = sorted(key for key in await storage.list(folder) if key.endswith(".json"))
        print("==", account[:8], "reviews:", len(names))
        for key in names[-6:]:
            data = await storage.read(key)
            record = json.loads(data) if data else {}
            topics = record.get("topics", {})
            ops = sorted({f"{t.get('agent', 'dream')}:{t.get('op', '-')}" for t in topics.values()})
            print(" ", key.rsplit("/", 1)[-1], record.get("status", "NO STATUS"), "agents" if record.get("agents") else "dream",
                  "checkup" if record.get("checkup") else "", len(topics), "pages", " ".join(ops)[:300])


asyncio.run(main())
PY
