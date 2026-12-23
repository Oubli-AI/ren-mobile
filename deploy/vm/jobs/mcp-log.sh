# Read only: who called Oubli's MCP servers while they answered without its pass (2026-12-19 to 2026-12-23), in the logs
# the backups keep. Caddy's container address stands for a call from outside; the laptop's and loopback are inside.
echo "== container addresses now"
for name in caddy laptop computer hub browser globe hooks; do
  echo "$name $(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "emrys-$name-1" 2>&1)"
done
calls='"[A-Z]+ /+(mcp|memory/mcp|skills/mcp|connections/mcp)[/?" ]'
for log in /opt/emrys/backup-202612*/ren.log; do
  echo "== $log: $(grep -aoE '^[0-9TZ:.-]+' "$log" | sed -n '1p;$p' | cut -c1-19 | paste -sd' ')"
  echo "-- the address the phone's pages come from (Caddy)"
  grep -aE '"[A-Z]+ /(bidi|models|discover|sessions|call/answer)' "$log" | grep -aoE 'INFO: +[0-9.]+' | sort | uniq -c
  echo "-- MCP calls by day, address, path and answer"
  grep -aE "$calls" "$log" | sed -E 's/^([0-9-]+)T.*INFO: +([0-9.]+):[0-9]+ - "([A-Z]+) ([^ ?"]+)[^"]*" ([0-9]+).*/\1 \2 \3 \4 \5/' | sort | uniq -c
  echo "-- times of the ones not from loopback and not to /memory/mcp"
  grep -aE "$calls" "$log" | grep -avE '127\.0\.0\.1|/memory/mcp' | cut -c1-160 | tail -n 60
done
