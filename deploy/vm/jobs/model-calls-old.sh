# Read only: how many requests Oubli sent to each model provider before 2026-12-24 12:22 UTC, where the journal starts, from
# the logs the backups keep: per day and address, per hour since Dec 22, and which sessions were busy or restarted. A line
# that two backups hold is counted once. Prints no messages, env files or tokens.
hosts='api\.mistral\.ai|api\.x\.ai|integrate\.api\.nvidia\.com|api\.telnyx\.com/v2/ai|api\.deepseek\.com|api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com'
calls=$(mktemp); restarts=$(mktemp)
echo "== logs"
find /opt/emrys -maxdepth 3 -name 'ren.log*' -size +0 | sort | while read -r log; do
  echo "$log $(du -h "$log" | cut -f1) $(grep -aoE '^20[0-9TZ:.-]+' "$log" | sed -n '1p;$p' | cut -c1-16 | paste -sd' ')"
  { grep -aE "HTTP Request: POST https://($hosts)" "$log" || true; } | sed -E 's#^([0-9TZ:.-]+).*POST https://([^ ?"]+)[^"]*"HTTP/[0-9.]+ ([0-9]{3}).*#\1 \2 \3#' >> "$calls"
  { grep -aE 'panel_runtime:session_id=<[^>]+>, kind=<[a-z_]+>' "$log" || true; } | sed -E 's/^([0-9TZ:.-]+).*session_id=<([^>]+)>, kind=<([a-z_]+)>.*/\1 \2 \3/' >> "$restarts"
done
old() { sort -u "$1" | awk '$1 < "2026-12-24T12:22:16"'; }
echo "== per day: requests, address, answer"
old "$calls" | awk '{ n[substr($1, 1, 10) " " $2 " " $3]++ } END { for (k in n) print n[k], k }' | sort -k2,2 -k1,1nr
echo "== Mistral per hour since Dec 22"
old "$calls" | awk '$1 >= "2026-12-22" && $2 ~ /mistral/ { n[substr($1, 1, 13)]++ } END { for (k in n) print k, n[k] }' | sort
echo "== restarts per day and session, 5 or more"
old "$restarts" | awk '{ n[substr($1, 1, 10) " " $2 " " $3]++ } END { for (k in n) if (n[k] >= 5) print n[k], k }' | sort -k2,2 -k1,1nr | head -n 60
rm -f "$calls" "$restarts"
