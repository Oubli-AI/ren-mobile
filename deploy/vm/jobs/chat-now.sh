# Read only: where the time went in the last 30 minutes' chats: each message, the model's answers and refusals in full, and each
# restart of an agent, with Oubli's log's times. No words of the chats, no keys.
log=$(mktemp)
docker logs --since 30m --timestamps emrys-ren-1 > "$log" 2>&1
echo "== messages"
grep -aE '(POST|OPTIONS) /+(chat|sessions)|"GET /+(chat|sessions|models|connections|health|context/items|agents)' "$log" | grep -av 127.0.0.1 | sed -E 's/((token|key)=)[^&" ]+/\1<hidden>/Ig; s/^.{11}([0-9:.]{12})[0-9]*Z/\1/' | cut -c1-200 | grep -av "GET /sessions/context-" | head -n 80
echo "== models asked"
grep -aoE '^.{23}|HTTP Request: POST https://[^ ]*(mistral|nvidia|x\.ai|googleapis|telnyx|deepseek)[^"]*"[^"]*"' "$log" | awk '/^20/ { t = $0; next } { print substr(t, 12), $0 }' > "$log.models"
head -n 12 "$log.models"; echo "..."; tail -n 3 "$log.models"
sed 's/^[^ ]* //' "$log.models" | sort | uniq -c
echo "== restarts, first and count"
grep -aE 'panel_runtime:session_id|endpoints\.bidi:session' "$log" | head -n 3
grep -aoE 'session_id=<[^>]+>, kind=<[a-z_]+>' "$log" | sort | uniq -c
echo "== first 25 s after the first message"
first=$(grep -am1 '"POST /*chat' "$log" | cut -c12-19)
awk -v f="$first" 'substr($0, 12, 8) >= f' "$log" | grep -avE 'huggingface|\[A' | sed -E 's/^.{11}([0-9:.]{12})[0-9]*Z/\1/' | cut -c1-170 | head -n 120
rm -f "$log" "$log.models"
