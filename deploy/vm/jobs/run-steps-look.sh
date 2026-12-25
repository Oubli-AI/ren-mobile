# Read only: a closer look at the steps run-steps.sh reduced and kept in Oubli's container: what the scripts of the Dec 22
# Squad run did, how many tool calls each model call made, and how its helpers were told to work. No storage request, no
# model call.
docker compose exec -T ren nice -n 15 python - <<'PY'
import json
import random
import re
from collections import Counter, defaultdict

saved = json.loads(open("/tmp/run-steps/dr-5505bc71ac3447ac.json").read())
names = {tuple(key): value for key, value in saved["names"]}
calls, seen = [], set()
for row in saved["rows"]:
    if row["kind"] != "message" or row["role"] != "assistant":
        continue
    key = json.dumps([row["path"], row["id"] or [row["usage"], row["metrics"], row["uses"]]])
    if key not in seen:
        seen.add(key)
        calls.append(row)
print("tool calls per model call:", dict(sorted(Counter(len(row["uses"]) for row in calls).items())))
scripts = [use[2] for row in calls for use in row["uses"] if use[1] == "shell"]
marks = {
    "fetches the web": r"urlopen|requests\.|httpx|curl |wget |https?://",
    "only appends to a log or notes": r"\.jsonl|log_|append",
    "reads a saved file": r"open\(|read_text|pdfplumber|PdfReader|pdftotext|BeautifulSoup",
    "writes a file": r"write_text|\.write\(|json\.dump",
    "mentions a tool-call log": r"tool_calls|call_log|tool-call",
    "checks the time": r"utcnow|datetime\.now|date -u",
}
print("shell scripts:", len(scripts), {name: sum(bool(re.search(mark, text)) for text in scripts) for name, mark in marks.items()})
web = marks["fetches the web"]
log = marks["mentions a tool-call log"]
only_log = [row for row in calls if row["uses"] and all(use[1] in ("shell", "write", "edit") and re.search(log, use[2]) and not re.search(web, use[2]) for use in row["uses"])]
print("model calls that only touch the tool-call log:", len(only_log))
size = Counter()
for row in calls:
    used = (row["usage"] or {}).get("inputTokens", 0)
    size["under 50k" if used < 50_000 else "50-150k" if used < 150_000 else "150-300k" if used < 300_000 else "300-600k" if used < 600_000 else "over 600k"] += 1
print("tokens sent per model call:", dict(size))
first = {}
for row in calls:
    first.setdefault(tuple(row["path"]), (row["usage"] or {}).get("inputTokens", 0))
print("tokens each agent's first call sent:", sorted(first.values(), reverse=True))
print("== 34 scripts, picked evenly, first 330 characters")
for text in scripts[:: max(1, len(scripts) // 34)][:34]:
    print("-", text[13:343].replace("\\n", " / ").replace("/Users/tims-stuff/.ron/deep-research/artifacts/dr-5505bc71ac3447ac", "$RUN"))
print("== how one model call follows another in the busiest helpers: tools in order")
by = defaultdict(list)
for row in calls:
    by[tuple(row["path"])].append("+".join(sorted({use[1] for use in row["uses"]})) or "text")
for path, steps in sorted(by.items(), key=lambda item: -len(item[1]))[:4]:
    print(path[-1], " ".join(steps)[:700])
print("== what the team agents and helpers were told")
for path, text in names.items():
    if path and path[-1].startswith(("graph", "subagent", "use_skill")) and len(text) > 40:
        print("-", " > ".join(path)[-70:], "|", text[:400].replace("\\n", " / "))
PY
