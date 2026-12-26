# Read only, no model and no storage request: what the host's journal, which outlives a restart, holds about Tim's Squad
# run dr-d934a67ea0644e12 (from 03:47 UTC, Dec 26 2026): when Oubli stopped and started, the lines naming the run,
# requests to models per 5 minutes and status, storage refusals, and every warning and error. Hides tokens and keys.
log=$(mktemp)
journalctl CONTAINER_NAME=emrys-ren-1 --since "2026-12-26 03:45:00 UTC" -o short-iso --utc --no-pager 2>/dev/null \
  | sed -E 's/^([0-9-]+)T([0-9:]{8})[^ ]* [^ ]+ [^ ]+ /\2 /; s/((token|key|ren_token|signature)=)[^&" ]+/\1<hidden>/Ig' > "$log"
echo "== lines $(wc -l < "$log"), first and last"
sed -n '1p;$p' "$log" | cut -c1-120
echo "== Oubli stopping and starting"
grep -aE 'Shutting down|Application startup complete|Started server process|Finished server process|Application shutdown' "$log" | cut -c1-160
echo "== requests to models, by 5 minutes, host and status"
grep -aoE '^[0-9:]{8}|HTTP Request: POST https://(api\.mistral\.ai|api\.x\.ai|generativelanguage[^ /]*|api\.elevenlabs\.io)[^ ]* "HTTP/[0-9.]+ [0-9]+' "$log" \
  | awk '/^[0-9:]+$/{t=$0; next} {split(t,p,":"); m=int(p[2]/5)*5; split($4,u,"/"); print p[1] ":" sprintf("%02d",m), u[3], $NF}' | sort | uniq -c
echo "== storage refusals"
grep -ac '429 Too Many' "$log" || true
echo "== warnings and errors, how often"
grep -aE ' ?(WARNING|ERROR)[: ]' "$log" | cut -c10-230 | sed -E 's/[0-9a-f-]{24,}/ID/g' | sort | uniq -c | sort -rn | head -n 40
echo "== lines naming the run, its polling left out"
grep -a 'd934a67ea0644e12' "$log" | grep -avE '"GET |HTTP Request: (GET|HEAD|POST) https://(huggingface|[a-z]+\.supabase)' | cut -c1-420 | tail -n 150
echo "== in order: warnings, errors and tool failures"
grep -aE 'WARNING:agent|WARNING:strands|ERROR|Error: |tool_name=<|timed out|cancel' "$log" | grep -avE 'oauth|OAuth|HTTP Request' | cut -c1-320 | uniq | tail -n 220
rm -f "$log"
