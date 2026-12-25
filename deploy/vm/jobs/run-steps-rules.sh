# Read only: what the Dec 22 Squad run told its team and helpers to do, and how often two of its agents fetched the same
# address, from the steps run-steps.sh kept in Oubli's container. No storage request, no model call.
docker compose exec -T ren nice -n 15 python - <<'PY'
import json
import re
from collections import Counter, defaultdict

saved = json.loads(open("/tmp/run-steps/dr-5505bc71ac3447ac.json").read())
rows = [row for row in saved["rows"] if row["kind"] == "message" and row["role"] == "assistant"]
seen, calls = set(), []
for row in rows:
    key = json.dumps([row["path"], row["id"] or [row["usage"], row["metrics"], row["uses"]]])
    if key not in seen:
        seen.add(key)
        calls.append(row)
print("== the lead's calls")
for row in calls:
    if not row["path"] or not str(row["path"][0]).startswith("graph"):
        for use in row["uses"]:
            print("-", row["path"], use[1], use[2][:2900].replace("\\n", "\n   "))
print("== who wrote or first printed the protocol")
for row in calls:
    for use in row["uses"]:
        if "protocol.md" in use[2] and use[1] in ("write", "edit", "shell") and not use[2].startswith('{"path"'):
            print("-", row["path"][-1:] , use[1], use[2][:300])
print("== results that show the protocol or the research skill")
shown = 0
for row in saved["rows"]:
    for result in row.get("results", []):
        if re.search(r"protocol|every tool call|each tool call", result[2], re.I) and shown < 6:
            shown += 1
            print("-", row["path"][-1:], result[2][:300])
print("== addresses")
who, times = defaultdict(set), Counter()
for row in calls:
    for use in row["uses"]:
        for url in set(re.findall(r"https?://[^\s'\"\\<>)]+", use[2])):
            who[url.rstrip("/.,")].add(tuple(row["path"]))
            times[url.rstrip("/.,")] += 1
print("addresses:", len(who), "in more than one agent:", sum(len(v) > 1 for v in who.values()), "uses:", sum(times.values()),
      "uses beyond the first by each address:", sum(times.values()) - len(times))
for url, agents in sorted(who.items(), key=lambda item: -len(item[1]))[:25]:
    print(len(agents), "agents", times[url], "uses", url[:150])
print("== runs of calls with one tool each")
single = Counter()
by = defaultdict(list)
for row in calls:
    by[tuple(row["path"])].append(row)
streaks = merged = 0
for steps in by.values():
    run = 0
    for row in [*steps, None]:
        if row is not None and len(row["uses"]) == 1 and row["uses"][0][1] in ("read", "skills", "todo_write", "local_list_directory", "brave_web_search", "exa_web_search_exa", "http_request"):
            run += 1
        else:
            if run > 1:
                streaks += 1
                merged += run - 1
            run = 0
print("runs of look-ups sent one by one:", streaks, "calls saved if each run went together:", merged)
print("== longest tasks given to helpers")
for path, text in sorted(((tuple(k), v) for k, v in saved["names"]), key=lambda item: -len(item[1]))[:3]:
    print("-", " > ".join(path)[-60:], text[:400])
PY
