# Read only: what Oubli's (ren) agents did with their tools between 12:55 and 13:40 UTC on Dec 24: the server's log
# without storage requests, then each of the owner's threads active in that window, message by message with its time
# (tool calls and results cut to 240 characters), and whether each tool ran in the background. Prints no env files;
# tokens are hidden.
hide() { sed -E 's/((token|key|ren_token|authorization)[=:] *)[^&" ]+/\1<hidden>/Ig'; }
echo "== ren log 12:55 to 13:40 UTC, storage requests counted, not shown"
journalctl CONTAINER_NAME=emrys-ren-1 --since "2026-12-24 12:55:00" --until "2026-12-24 13:40:00" -o short-iso-precise --no-pager 2>&1 \
  | awk '/huggingface\.co/ { hf++; next } /opentelemetry|Processing Files|New Data Upload|ListToolsRequest|streamable_http:(Received|Negotiated)/ { next }
         { print substr($0, 12, 15) " " substr($0, index($0, "]: ") + 3, 230) } END { print "(" hf + 0 " storage requests)" }' \
  | hide | tail -n 500
echo "== the owner's threads active from 12:55 UTC, message by message"
docker exec -i emrys-ren-1 python - <<'PY' 2>&1 | hide
import json, urllib.request
USER, SINCE, BASE = "515340c1-4785-4656-8197-45af13123e6f", "2026-12-24T12:55", "http://127.0.0.1:8765"
def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as response:
        return json.loads(response.read())
threads = get(f"/sessions?user_id={USER}&limit=40")["threads"]
for thread in threads:
    if str(thread.get("updated_at", "")) < SINCE:
        continue
    sid = thread["session_id"]
    print(f"-- thread {sid} destination={thread.get('destination')} agent={thread.get('last_agent')} "
          f"browser={thread.get('browser')} updated={thread.get('updated_at')}")
    try:
        snap = get(f"/sessions/{sid}?user_id={USER}")
        print("   status:", snap.get("status"), "| options:", json.dumps(snap.get("options")),
              "| selection:", json.dumps(snap.get("selection")))
    except Exception as error:
        print("   snapshot:", type(error).__name__, error)
    try:
        rows = get(f"/sessions/{sid}/thread?user_id={USER}")["messages"]
    except Exception as error:
        print("   thread:", type(error).__name__, error); continue
    for row in rows:
        if str(row.get("created_at", "")) < SINCE:
            continue
        content = row.get("content")
        text = content if isinstance(content, str) else json.dumps(content)
        print(f"   {str(row.get('created_at'))[11:23]} {row.get('role')}/{row.get('kind')}/{row.get('agent')}: {text[:240]}")
PY
