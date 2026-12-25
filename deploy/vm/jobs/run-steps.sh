# Read only: what the model calls of three Squad runs were for, from the steps each run saved. Reads one file per run from
# the storage bucket (three requests in all), as a stream. Per run: agents and helpers with their calls, each call by what
# it asked for, tool calls repeated in one agent or across agents, failures, and waiting on background work. Prints counts,
# roles and the first characters of repeated or failed calls. Keeps the reduced steps in /tmp/run-steps in the container, so
# another look needs no storage request. Calls no model.
docker compose exec -T ren nice -n 15 python - <<'PY'
import hashlib
import json
import os
import re
import resource
from collections import Counter, defaultdict
from pathlib import Path

import httpx

resource.setrlimit(resource.RLIMIT_AS, (5 << 30, 5 << 30))
SCOPE = hashlib.sha256(b"f67117b6-82b3-4bcf-b20d-980d5e140af1").hexdigest()
URL = f"https://huggingface.co/buckets/IAMRonHIT/RonBrowserRebuildBucket/resolve/panel%2Fusers%2F{SCOPE}%2Fdeep_research%2Fruns%2F"
RUNS = ("dr-5505bc71ac3447ac", "dr-9ebe7a9535b643b9", "dr-50fdcd9de1084197")
KEPT = Path("/tmp/run-steps")
KEPT.mkdir(exist_ok=True)


def events(run):
    """Each saved event, decoded as soon as it is whole; the wait doubles while one is not, so no event is decoded often."""
    decoder, text, need = json.JSONDecoder(), "", 0
    with httpx.stream("GET", f"{URL}{run}%2Fevents.json", follow_redirects=True, timeout=300,
                      headers={"Authorization": f"Bearer {os.environ['HF_TOKEN']}"}) as answer:
        answer.raise_for_status()
        first = True
        for piece in answer.iter_text(1 << 20):
            text += piece
            if first:
                text, first = text.lstrip()[1:], False
            if len(text) < need:
                continue
            at = 0
            while True:
                while at < len(text) and text[at] in " ,\n":
                    at += 1
                try:
                    event, at = decoder.raw_decode(text, at)
                except ValueError:
                    break
                yield event
            text = text[at:]
            need = 2 * len(text)
        at = 0
        while True:
            while at < len(text) and text[at] in " ,\n":
                at += 1
            try:
                event, at = decoder.raw_decode(text, at)
            except ValueError:
                return
            yield event


def walk(event, path, out, names):
    if not isinstance(event, dict):
        return
    kind = event.get("type")
    if kind == "multiagent_node_stream":
        walk(event.get("event"), (*path, str(event.get("node_id"))), out, names)
    elif kind:
        out.append({"kind": kind, "path": path, "node": event.get("node_id"), "message": str(event.get("message") or "")[:200]})
    elif isinstance(event.get("tool_stream_event"), dict):
        use = event["tool_stream_event"].get("tool_use") or {}
        step = f"{use.get('name')}#{str(use.get('toolUseId'))[-9:]}"
        given = use.get("input")
        names.setdefault((*path, step), json.dumps(given, default=str)[:400] if given else "")
        walk(event["tool_stream_event"].get("data"), (*path, step), out, names)
    elif isinstance(event.get("message"), dict):
        message = event["message"]
        meta = message.get("metadata") or {}
        row = {"kind": "message", "path": path, "role": message.get("role"), "usage": meta.get("usage"), "metrics": meta.get("metrics"),
               "id": message.get("tracking_id"), "uses": [], "results": [], "text": 0}
        for block in message.get("content") or []:
            if "toolUse" in block:
                use = block["toolUse"]
                row["uses"].append([use.get("toolUseId"), use.get("name"), json.dumps(use.get("input"), sort_keys=True, default=str)[:3000]])
            elif "toolResult" in block:
                result = block["toolResult"]
                row["results"].append([result.get("toolUseId"), result.get("status"), json.dumps(result.get("content"), default=str)[:300]])
            elif "text" in block:
                row["text"] += len(block["text"])
        out.append(row)
    elif event.get("force_stop"):
        out.append({"kind": "force_stop", "path": path, "message": str(event.get("force_stop_reason"))[:200]})


def purpose(name, given):
    if name == "manage_background_task":
        return "waiting on background work"
    if name in ("skills", "todo_write", "current_time", "retrieve_context", "search_memory", "memory", "journal"):
        return "reading instructions, to-do lists, memory"
    if name in ("subagent", "use_skill", "graph", "swarm", "form_team"):
        return "starting helpers"
    if name in ("write", "edit"):
        return "writing files"
    if name == "read":
        return "reading files"
    if name == "shell":
        if re.search(r"\bsleep\b", given):
            return "waiting on background work"
        if re.search(r"curl|wget|https?://", given):
            return "fetching the web by shell"
        if re.search(r'"command": "(cd [^&;]*(&&|;) *)?(ls|find|cat|head|tail|wc|grep|sed -n|pwd|tree|stat|which|echo)\b', given):
            return "looking at files by shell"
        return "other shell"
    if name in ("programmatic_tool_caller", "python_repl"):
        return "running code"
    return "searching and fetching"


for run in RUNS:
    kept = KEPT / f"{run}.json"
    if kept.exists():
        saved = json.loads(kept.read_text())
        rows, names, count = saved["rows"], {tuple(k): v for k, v in saved["names"]}, saved["events"]
        for row in rows:
            row["path"] = tuple(row["path"])
    else:
        rows, names, count = [], {}, 0
        for event in events(run):
            count += 1
            walk(event, (), rows, names)
        kept.write_text(json.dumps({"rows": rows, "names": list(names.items()), "events": count}))
    calls, seen, results = [], set(), {}
    for row in rows:
        if row["kind"] != "message":
            continue
        for use_id, status, text in row["results"]:
            results.setdefault((row["path"], use_id), (status, text))
        if row["role"] == "assistant":
            key = (row["path"], row["id"] or json.dumps([row["usage"], row["metrics"], row["uses"]]))
            if key not in seen:
                seen.add(key)
                calls.append(row)
    print(f"\n######## {run}: {count} events, {len(calls)} model calls, other events",
          dict(Counter(row["kind"] for row in rows if row["kind"] != "message")))
    tokens = [sum((row["usage"] or {}).get(field, 0) for row in calls) for field in ("inputTokens", "outputTokens", "cacheReadInputTokens")]
    print("tokens in, out, cached:", tokens)
    agents = defaultdict(list)
    for row in calls:
        agents[row["path"]].append(row)
    depth = Counter()
    for path, own in agents.items():
        depth[len([step for step in path if "#" in step]), path[-1].split("#")[0] if path and "#" in path[-1] else "team agent" if path else "lead"] += 1
    print("agents by depth and kind:", {f"{level}:{kind}": number for (level, kind), number in sorted(depth.items())})
    print("calls by depth and kind:", dict(Counter(
        f"{len([s for s in p if '#' in s])}:{p[-1].split('#')[0] if p and '#' in p[-1] else 'team agent' if p else 'lead'}" for p in (r["path"] for r in calls))))
    print("== agents with the most calls: calls, tokens in, path, what it was asked")
    for path, own in sorted(agents.items(), key=lambda item: -len(item[1]))[:22]:
        print(len(own), sum((row["usage"] or {}).get("inputTokens", 0) for row in own) // 1000, "k", " > ".join(path)[-150:] or "lead", "|", names.get(path, "")[:170])
    print("calls per agent, sorted:", sorted((len(own) for own in agents.values()), reverse=True))
    print("== model calls by what they asked for (a call with several tools counts once, by its first)")
    print(dict(Counter(purpose(row["uses"][0][1], row["uses"][0][2]) if row["uses"] else "answer, no tool" for row in calls).most_common()))
    print("tool calls:", dict(Counter(use[1] for row in calls for use in row["uses"]).most_common(25)))
    first, again_own, again_other, all_again = {}, 0, 0, 0
    where = defaultdict(Counter)
    mine = set()
    for row in calls:
        old = []
        for _, name, given in row["uses"]:
            key = (name, given)
            where[key][row["path"]] += 1
            old.append("own" if (row["path"], key) in mine else "other" if key in first else "")
            mine.add((row["path"], key))
            first.setdefault(key, row["path"])
        if old and all(old):
            all_again += 1
            again_own += "own" in old
            again_other += "own" not in old
    print(f"model calls whose every tool call was made before, word for word: {all_again} (same agent {again_own}, another agent {again_other})")
    print("== repeated tool calls: times, agents, tool, input")
    for (name, given), by in sorted(where.items(), key=lambda item: -sum(item[1].values()))[:22]:
        print(sum(by.values()), len(by), name, given[:170])
    failed = Counter()
    failing = 0
    for row in calls:
        bad = [(name, results.get((row["path"], use_id), ("", ""))) for use_id, name, _ in row["uses"]]
        wrong = [(name, text) for name, (status, text) in bad if status == "error"]
        failing += bool(wrong) and len(wrong) == len(bad)
        for name, text in wrong:
            failed[name, re.sub(r"[0-9a-f]{8,}|\d+", "N", text)[:130]] += 1
    print(f"== model calls whose every tool call failed: {failing}; failed tool calls {sum(failed.values())}: times, tool, answer")
    for (name, text), number in failed.most_common(18):
        print(number, name, text)
    print("tool calls with no answer saved:", sum((row["path"], use[0]) not in results for row in calls for use in row["uses"]))
    print("== shell: first words", dict(Counter(re.sub(r'^\{"command": "(cd [^&;]*(&&|;) *)?', "", given).split(" ")[0][:24]
                                              for row in calls for _, name, given in row["uses"] if name == "shell").most_common(22)))
PY
