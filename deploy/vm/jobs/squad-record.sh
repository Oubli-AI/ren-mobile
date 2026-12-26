# Read only, no model: keeps the record of the Squad run dr-d934a67ea0644e12 as the server holds it, and the server's log since it
# started, in /opt/oubli-deploy/squad-record; then prints the log by minute (requests to models, restarts, errors, saves of the
# run, answers to its approvals) and last a packed copy of the run's steps, long texts cut. The run is already open in Oubli, so
# reading it starts nothing. Prints no env files; tokens are hidden.
RUN=dr-d934a67ea0644e12
OUT=/opt/oubli-deploy/squad-record
mkdir -p "$OUT"
hide() { sed -E 's/((token|key|ren_token|authorization)[=:] *)[^&" ]+/\1<hidden>/Ig'; }
log="$OUT/$RUN.log"
journalctl CONTAINER_NAME=emrys-ren-1 --since "2026-12-26 03:40:00 UTC" -o short-iso --utc --no-pager 2>/dev/null \
  | sed -E 's/^([0-9-]+)T([0-9:]{8})[^ ]* [^ ]+ [^ ]+ /\2 /' > "$log"
echo "== now $(date -u +%T), ren started $(docker inspect -f '{{.State.StartedAt}} {{.Config.Image}}' emrys-ren-1), log lines $(wc -l < "$log")"
echo "== requests to models by minute (count, minute, host, answer)"
grep -aE 'HTTP Request: POST https://[^ ]*(mistral|x\.ai|googleapis|deepgram|openai|deepseek)' "$log" \
  | sed -E 's#^([0-9]{2}:[0-9]{2}):.*POST https://([^/ ]+)[^"]*"HTTP/[0-9.]+ ([0-9]+).*#\1 \2 \3#' | sort | uniq -c | tail -n 260
echo "== saves of the run's events"
grep -aE "$RUN" "$log" | grep -aE 'events\.json|run\.json' | cut -c1-8 | uniq -c | tail -n 60
echo "== starts, stops, approvals, the run's own lines"
grep -aE "Application startup|Started server|Shutting down|shutdown complete|approvals/|(POST|DELETE) [^ ]*$RUN|session_id=<$RUN>|POST /+(chat|deep-research)" "$log" | hide | cut -c1-260 | uniq | tail -n 80
echo "== warnings and errors (count, first time, text)"
grep -aE 'WARNING|ERROR|Error:|Exception|timed out' "$log" | grep -avE 'huggingface\.co|OAuth|oauth|xai model list' | hide \
  | sed -E 's/[0-9a-f-]{24,}/ID/g' | awk '{ t = $1; $1 = ""; k = substr($0, 1, 230); if (!(k in n)) f[k] = t; n[k]++ } END { for (k in n) print n[k], f[k], k }' | sort -k2 | head -n 60
docker compose exec -T ren python - > "$OUT/$RUN.packed" 2>"$OUT/$RUN.err" <<'PY'
import base64
import json
import lzma
import sys
import urllib.request

RUN, USER = "dr-d934a67ea0644e12", "f67117b6-82b3-4bcf-b20d-980d5e140af1"
with urllib.request.urlopen(f"http://127.0.0.1:8765/deep-research/runs/{RUN}?user_id={USER}", timeout=60) as answer:
    whole = answer.read()
run = json.loads(whole)


def cut(value, limit):
    if isinstance(value, str):
        return value if len(value) <= limit else f"{value[:limit]}...[{len(value)}]"
    if isinstance(value, dict):
        return {key: cut(item, limit) for key, item in value.items() if key != "signature"}
    return [cut(item, limit) for item in value] if isinstance(value, list) else value


def delta(event):
    while isinstance(event, dict):
        if "data" in event and isinstance(event["data"], str) or "reasoningText" in event:
            return True
        event = event.get("tool_stream_event", {}).get("data") if "tool_stream_event" in event else event.get("event")
    return isinstance(event, str)


for limit in (3000, 1500, 900, 600, 400, 250, 150):
    steps = [[at, cut(event, 100000 if at == 0 else limit)] for at, event in enumerate(run["events"]) if not delta(event)]
    packed = base64.b85encode(lzma.compress(json.dumps([{k: v for k, v in run.items() if k not in ("events", "report_markdown")},
                                                       len(run["events"]), limit, steps]).encode(), preset=9 | lzma.PRESET_EXTREME)).decode()
    if len(packed) < 78000:
        break
print(packed)
sys.stderr.write(f"events {len(run['events'])}, bytes {len(whole)}, cut {limit}, packed {len(packed)}\n")
PY
echo "== the run"; tail -n 3 "$OUT/$RUN.err"
docker compose exec -T ren python -c "
import urllib.request
print(urllib.request.urlopen('http://127.0.0.1:8765/deep-research/runs/$RUN?user_id=f67117b6-82b3-4bcf-b20d-980d5e140af1', timeout=60).read().decode())" > "$OUT/$RUN.json"
ls -l "$OUT"
echo "== packed"; cat "$OUT/$RUN.packed"
