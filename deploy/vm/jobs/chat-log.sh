# Read only: what Oubli (ren) did around each panel chat in the last 2 hours, to time the wait before the first word: when
# ren started, every /chat and /sessions request, the model calls, warnings and errors, then (last, so it survives the
# hook's 100 kB) every line between each chat message and its first model call. Prints no env files; tokens are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
log=$(mktemp)
docker logs --timestamps --since 2h emrys-ren-1 >"$log" 2>&1
echo "== ren started $(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1)"
echo "== storage requests in the 2 hours: $(grep -ac 'huggingface\.co' "$log")"
echo "== warnings and errors"
grep -aE 'WARNING|ERROR|Traceback|timed out|startup_timeout|failed' "$log" | grep -avE 'huggingface\.co|opentelemetry' | hide | cut -c1-260 | tail -n 120
echo "== model calls"
grep -aE 'HTTP Request: POST https://[^ ]*(nvidia|mistral|x\.ai|googleapis|anthropic|openai|telnyx|deepseek)' "$log" | cut -c1-200 | tail -n 60
echo "== /chat and /sessions requests"
grep -aE '"(POST|GET) /+(chat|sessions)' "$log" | hide | cut -c1-200 | tail -n 120
echo "== each POST /chat to the next model call, every line between (storage requests counted, not shown)"
awk '
  /"POST \/+chat/ { open = 1; hf = 0; print "-- " $0; next }
  open && /huggingface\.co/ { hf++; next }
  open && /HTTP Request: POST https:\/\/[^ ]*(nvidia|mistral|x\.ai|googleapis|anthropic|openai|telnyx|deepseek)/ { print "   (" hf " storage requests)"; print "MODEL " $0; open = 0; next }
  open && !/opentelemetry/ { print "   " substr($0, 1, 220) }
' "$log" | hide | tail -n 400
rm -f "$log"
