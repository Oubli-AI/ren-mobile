# Read only: the agent restarts and storage rate limits in Oubli's (ren) log since it started, and what the server did in
# the two minutes after each panel chat message of the last 2 hours. Prints no env files; tokens are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
log=$(mktemp)
docker logs --timestamps --since 2h emrys-ren-1 >"$log" 2>&1
echo "== restarts per session (session, count, first, last)"
grep -aoE '^[^ ]+ WARNING:agent.api.core.panel_runtime:session_id=<[^>]+>, kind=<[a-z_]+>' "$log" \
  | awk '{ split($2, a, "<|>"); key = a[2] " " a[4]; n[key]++; if (!(key in f)) f[key] = $1; l[key] = $1 } END { for (k in n) print k, n[k], f[k], l[k] }'
echo "== the first restart's whole error"
grep -anE 'kind=<[a-z_]+>, recovery=<1>' "$log" | head -n 3 | cut -d: -f1 | while read -r line; do sed -n "${line},$((line + 14))p" "$log" | cut -c1-300; echo "--"; done
echo "== storage rate limits: $(grep -ac 'Rate limited' "$log"), first and last"
grep -a 'Rate limited' "$log" | sed -n '1p;$p' | cut -c1-160
echo "== model and session lines of each restarting session"
grep -aE 'session_id=<agent-[^>]+>' "$log" | grep -avE 'recovery=<([2-9]|[1-9][0-9]+)>' | cut -c1-260 | head -n 20
echo "== two minutes after each panel message (POST /chat 200), storage requests counted"
grep -anE '"POST /+chat HTTP/1.1" 200' "$log" | while IFS=: read -r line _; do
  start=$(sed -n "${line}p" "$log" | cut -c1-19)
  echo "-- message at $start"
  awk -v from="$line" -v until="$(date -u -d "${start} +120 seconds" +%Y-%m-%dT%H:%M:%S)" '
    NR < from { next } substr($0, 1, 19) > until { exit }
    /huggingface\.co/ { hf++; next } /opentelemetry|^[0-9TZ:.-]+ *$/ { next }
    { print substr($0, 12, 8) " " substr($0, 32, 200) } END { print "   (" hf + 0 " storage requests)" }' "$log" | grep -avE 'ListToolsRequest|streamable_http:(Received|Negotiated)' | head -n 60
done | hide
rm -f "$log"
