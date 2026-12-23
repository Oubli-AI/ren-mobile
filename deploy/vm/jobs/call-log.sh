# Read only: why calls to Oubli's number fail. Caddy's and Oubli's log lines for the call routes over the last 7 days, where
# Telnyx points the number (connection, TeXML application, messaging profile), Telnyx's recent call events, the saved
# answering choice and the texts inbox's size. Prints no env files; tokens and keys in URLs are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
echo "== Caddy: call and texts routes, last 7 days"
docker logs --since 168h emrys-caddy-1 2>&1 | grep -E '"uri":"/(gemini/answer|call/|hub/texts)' | hide \
  | sed -E 's/.*"ts":([0-9.]+).*"method":"([A-Z]+)".*"uri":"([^"?]*)[^"]*".*"status":([0-9]+).*/\1 \2 \3 \4/' | tail -n 80
echo "== Oubli: call lines, last 7 days"
docker logs --timestamps --since 168h emrys-ren-1 2>&1 | grep -iE 'call/answer|call/stream|answering|telnyx|texml|phone call|/call' \
  | grep -v -E 'huggingface\.co|opentelemetry' | hide | tail -n 150
echo "== Oubli: errors near calls, last 7 days"
docker logs --timestamps --since 168h emrys-ren-1 2>&1 | grep -B2 -A12 -E 'Traceback' | grep -iE -B2 -A12 'call|telnyx|answer' \
  | hide | tail -n 120
echo "== saved answering choice"
docker exec emrys-ren-1 sh -c 'find /home/ren/data -maxdepth 3 -name "answering*.json" -exec sh -c "echo {}; cat {}; echo" \;' 2>&1 | hide
echo "== texts inbox"
docker exec emrys-hub-1 sh -c 'ls -la /config/ren-texts 2>&1; wc -l /config/ren-texts/texts.jsonl 2>&1' || true
echo "== Telnyx: where the number points"
docker exec -i emrys-ren-1 python - <<'PY' 2>&1 | hide
import os, httpx
h = {"Authorization": f"Bearer {os.environ['TELNYX_API_KEY']}"}
api = "https://api.telnyx.com/v2"
def get(path, **params):
    r = httpx.get(api + path, headers=h, params=params, timeout=30)
    print(path, r.status_code)
    return r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
for name in ("TELNYX_ELEVENLABS_CONNECTION", "TELNYX_TEXML_APPLICATION"):
    print(name, os.environ.get(name, "<unset>"))
numbers = get("/phone_numbers", **{"filter[phone_number]": "+17608769757"}).get("data", [])
for n in numbers:
    print({k: n.get(k) for k in ("id", "status", "connection_id", "connection_name", "messaging_profile_id", "messaging_profile_name", "updated_at")})
    if n.get("connection_id"):
        c = get(f"/texml_applications/{n['connection_id']}").get("data")
        if c:
            print("texml", {k: c.get(k) for k in ("friendly_name", "active", "voice_url", "voice_method", "status_callback", "updated_at")})
        else:
            c = get(f"/connections/{n['connection_id']}").get("data") or {}
            print("connection", {k: c.get(k) for k in ("connection_name", "active", "record_type", "updated_at")})
    if n.get("messaging_profile_id"):
        m = get(f"/messaging_profiles/{n['messaging_profile_id']}").get("data") or {}
        print("messaging", {k: m.get(k) for k in ("name", "enabled", "webhook_url", "webhook_failover_url", "updated_at")})
for record_type, sort in (("call-control", "-started_at"), ("sip-trunking", "-started_at"), ("messaging", "-created_at")):
    records = get("/detail_records", **{"filter[record_type]": record_type, "sort": sort, "page[size]": "25"})
    for r in records.get("data", []):
        print(record_type, {k: v for k, v in r.items() if k in (
            "started_at", "answered_at", "finished_at", "created_at", "direction", "cli", "cld", "from", "to",
            "status", "hangup_cause", "sip_hangup_cause", "call_sec", "billed_sec", "connection_name",
            "outbound_profile", "errors", "message_type", "is_telnyx_billable")})
    if "errors" in records:
        print(record_type, records["errors"])
PY
