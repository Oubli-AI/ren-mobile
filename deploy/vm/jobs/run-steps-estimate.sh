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
WEB = re.compile(r"urlopen\(|requests\.(?:get|post|Session)|httpx\.|\bcurl |\bwget |(?:fetch|retrieve|search)\w*\.py")
RUN = re.compile(r"/Users/tims-stuff/\.ron/deep-research/artifacts/[\w-]+|/research/")
SEARCH = {"brave_web_search", "exa_web_search_exa", "http_request", "brightdata_search_engine_batch"}
LOOK = SEARCH | {"read", "skills", "local_list_directory", "todo_write", "local_get_config"}


def kind(row):
    if not row["uses"]:
        return "text"
    if all(use[1] in SEARCH or (use[1] == "shell" and WEB.search(RUN.sub("/", use[2]))) for use in row["uses"]):
        return "web"
    if all(use[1] in LOOK for use in row["uses"]):
        return "look"
    if all(use[1] == "shell" for use in row["uses"]):
        return "files by shell"
    return "other"


total = sum(map(len, by.values()))
kinds = Counter(kind(row) for steps in by.values() for row in steps)
print("calls", total, dict(kinds))
print("== shell calls counted as file work, picked evenly")
files = [row["uses"][0][2] for steps in by.values() for row in steps if kind(row) == "files by shell"]
for text in files[:: max(1, len(files) // 14)][:14]:
    print("-", RUN.sub("/", text)[13:260].replace("\\n", " / "))
web = [row["uses"][0][2] for steps in by.values() for row in steps if kind(row) == "web" and row["uses"][0][1] == "shell"]
print("== shell calls counted as web work, picked evenly")
for text in web[:: max(1, len(web) // 14)][:14]:
    print("-", RUN.sub("/", text)[13:260].replace("\\n", " / "))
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
PY
