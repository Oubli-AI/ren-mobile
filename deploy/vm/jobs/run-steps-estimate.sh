# Read only: how many model calls the Dec 22 Squad run would have needed with its look-ups grouped, from the steps
# run-steps.sh kept in Oubli's container. No storage request, no model call.
docker compose exec -T ren nice -n 15 python - <<'PY'
import json
import re
from collections import Counter, defaultdict

saved = json.loads(open("/tmp/run-steps/dr-5505bc71ac3447ac.json").read())
seen, by, results = set(), defaultdict(list), {}
for row in saved["rows"]:
    for result in row.get("results", []):
        results[result[0]] = result
    if row["kind"] != "message" or row["role"] != "assistant":
        continue
    key = json.dumps([row["path"], row["id"] or [row["usage"], row["metrics"], row["uses"]]])
    if key not in seen:
        seen.add(key)
        by[tuple(row["path"])].append(row)
WEB = re.compile(r"urlopen|requests\.|httpx|curl |https?://|fetch|retrieve|search")
SEARCH = {"brave_web_search", "exa_web_search_exa", "http_request", "brightdata_search_engine_batch"}
LOOK = SEARCH | {"read", "skills", "local_list_directory", "todo_write", "local_get_config"}


def kind(row):
    if not row["uses"]:
        return "text"
    if all(use[1] in SEARCH or (use[1] == "shell" and WEB.search(use[2])) for use in row["uses"]):
        return "web"
    if all(use[1] in LOOK for use in row["uses"]):
        return "look"
    if all(use[1] == "shell" for use in row["uses"]):
        return "files by shell"
    return "other"


total = sum(map(len, by.values()))
kinds = Counter(kind(row) for steps in by.values() for row in steps)
print("calls", total, dict(kinds))
for name, joined in {"web and look-ups in a row as one": {"web", "look"}, "also file work by shell": {"web", "look", "files by shell"}}.items():
    left = 0
    for steps in by.values():
        before = None
        for row in steps:
            now = kind(row) in joined
            left += not (now and before)
            before = now
    print(name, "->", left, "calls")
moved = 0
for steps in by.values():
    moved += sum(kind(row) != "web" for row in steps)
print("calls that hold a local tool or an answer (would still end a request if only web tools ran at Mistral):", moved)
print("calls whose log writing is in the script:", sum(any(use[1] == "shell" and re.search(r"jsonl|log", use[2]) for use in row["uses"]) for steps in by.values() for row in steps))
own, first = Counter(), set()
for path, steps in by.items():
    for row in steps:
        if kind(row) == "web":
            urls = {url.rstrip("/.,") for use in row["uses"] for url in re.findall(r"https?://[^\s'\"\\<>)]+", use[2])}
            if urls and all((url in first) for url in urls):
                own["only addresses already fetched"] += 1
            first |= urls
print(dict(own))
print("calls until each agent's first web call:", sorted(next((i for i, row in enumerate(steps) if kind(row) == "web"), len(steps)) for steps in by.values()))
for path, text in saved["names"]:
    if "subagent#noe6yWdDf" in path[-1] or path[-1].startswith("graph"):
        print("-", text[:400])
for steps in by.values():
    for row in steps:
        for use in row["uses"]:
            if use[1] == "write" and "Record all tool-based" in use[2]:
                print("RULE", use[2][use[2].index("Record all tool-based"):][:900])
            if use[1] in ("subagent", "graph", "use_skill"):
                for found in re.findall(r"[^.\\]*(?:JSONL|jsonl|log )[^.\\]*\.", use[2])[:1]:
                    print("ASK", row["path"][-1:], use[1], found[:330])
PY
