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
echo "== search errors in the saved logs"
cat /opt/emrys/backup-20261223*-deploy/ren.log | grep -iE '(exa|brave|bright|apify|firecrawl|web_search|mcp_router).{0,200}(error|fail|402|401|403|429|credit|quota|limit)' \
  | grep -v 'huggingface\.co' | hide | cut -c1-400 | sort -u | tail -n 60
echo "== which search keys are set"
docker exec emrys-ren-1 sh -c 'for k in EXA_API_KEY BRAVE_SEARCH_API_KEY BRAVE_ANSWERS_API_KEY BRIGHTDATA_API_KEY APIFY_TOKEN RON_BRAVE_TOOLS XAI_API_KEY; do [ -n "$(printenv $k)" ] && echo "$k set" || echo "$k not set"; done'
