# Read only: how many requests Oubli's containers sent to each model provider, per hour, from the host's journal (Oubli and
# the hub) and the containers' own logs, how many in each of the last 20 minutes, and which agent sessions restarted, so a
# loop shows. Prints no messages, env files or tokens.
hosts='api\.mistral\.ai|api\.x\.ai|generativelanguage\.googleapis\.com|integrate\.api\.nvidia\.com|api\.telnyx\.com/v2/ai|api\.deepseek\.com|api\.openai\.com|api\.anthropic\.com'
echo "== the journal's first line for Oubli"
journalctl CONTAINER_NAME=emrys-ren-1 -o short-iso --utc --no-pager 2>/dev/null | sed -n '2p' | cut -c1-25 || true
echo "== per hour (UTC): requests, provider and address, answer"
journalctl CONTAINER_NAME=emrys-ren-1 -o short-iso --utc --no-pager 2>/dev/null | { grep -aoE "^[0-9T:-]{13}|HTTP Request: [A-Z]+ https://($hosts)[^ ?]* \"[^\"]*\"" || true; } \
  | awk '/^[0-9]/ { h = $0; next } { sub(/^HTTP Request: /, ""); split($0, a, "\""); split(a[2], s, " "); n[h " " a[1] s[2]]++ } END { for (k in n) print n[k], k }' | sort -k2,3 -k1,1nr
echo "== each of the last 20 minutes: requests to models"
journalctl CONTAINER_NAME=emrys-ren-1 --since -20min -o short-iso --utc --no-pager 2>/dev/null \
  | { grep -aE "HTTP Request: POST https://($hosts)" || true; } | sed -E "s#^([0-9T:-]{16}).*POST https://([^/]+).*#\1 \2#" | sort | uniq -c
echo "== other containers, all their logs"
for name in $(docker ps --format '{{.Names}}'); do
  [ "$name" = emrys-ren-1 ] || echo "$name $(docker logs "$name" 2>&1 | grep -acE "$hosts" || true)"
done
echo "== restarts of agent sessions per hour, all of the journal"
journalctl CONTAINER_NAME=emrys-ren-1 -o short-iso --utc --no-pager 2>/dev/null | { grep -aE 'panel_runtime:session_id=<[^>]+>, kind=<[a-z_]+>' || true; } \
  | sed -E 's/^([0-9T:-]{13}).*session_id=<([^>]+)>, kind=<([a-z_]+)>.*/\1 \2 \3/' | sort | uniq -c | sort -k2,2 -k1,1nr | tail -n 80
