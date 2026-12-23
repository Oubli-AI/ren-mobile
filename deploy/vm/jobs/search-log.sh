# Read only: why a call to Oubli's number couldn't search. What the other containers logged during the call of 2026-12-23
# 10:08 UTC, and how each search service answered Oubli in the logs the backups keep and the running one. Tokens and keys
# in URLs are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
for name in hub computer quickwit laptop browser; do
  echo "== $name, 10:08 to 10:11"
  docker logs --timestamps --since 2026-12-23T10:08:30Z --until 2026-12-23T10:11:30Z "emrys-$name-1" 2>&1 | hide | cut -c1-400 | tail -n 60
done
hosts='api\.exa\.ai|mcp\.exa\.ai|search\.brave\.com|brightdata\.com|apify\.com|firecrawl\.dev|quickwit:7280|allen\.ai|api\.x\.ai'
answers() {
  grep -E "HTTP Request: [A-Z]+ https?://[^ ]*($hosts)" | sed -E 's/^([0-9-]+)T.*HTTP Request: ([A-Z]+) https?:\/\/([^ /?]+)([^ ?]*)[^ ]* "HTTP\/[0-9.]+ ([0-9]+).*/\1 \2 \3\4 \5/' \
    | grep -E '^[0-9-]+ [A-Z]+ [^ ]+ [0-9]+$' | sort | uniq -c
}
for log in /opt/emrys/backup-20261223*-deploy/ren.log; do
  echo "== $log: search services' answers"
  answers < "$log" | tail -n 60
done
echo "== running Oubli: search services' answers"
docker logs --timestamps emrys-ren-1 2>&1 | answers | tail -n 60
echo "== what Exa, Bright Data, Brave and Apify said when they failed (the last failures in the saved logs)"
cat /opt/emrys/backup-2026122*-deploy/ren.log | tr -d '\000' \
  | grep -oiE '.{0,160}(exceeded your credits|credits limit|out of credits|payment required|insufficient|suspended|usage limit|monthly usage|quota).{0,240}' \
  | grep -iE 'exa|bright|brave|apify|firecrawl' | hide | sort -u | tail -n 50
echo "== tools that failed, counted"
cat /opt/emrys/backup-2026122*-deploy/ren.log | grep -oE '^[0-9-]+T|tool_name=<[^>]+>, kind=<[a-z]+>' | paste -sd' ' | grep -oE '[0-9-]+T tool_name=<[^>]+>' | sort | uniq -c | tail -n 40
