# Read only: what the searches did since Oubli started: requests to the search page and the research agent, what they answered,
# which services they reached, and warnings. Tokens and keys in URLs are hidden.
echo "Oubli started $(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1)"
docker logs --timestamps emrys-ren-1 2>&1 | sed -E 's/((token|key|ren_token|apikey)=)[^&" ]+/\1<hidden>/Ig' > /tmp/search-now.log
grep -aE '"(GET|POST) /(search|discover|chat)[^"]*" [0-9]+' /tmp/search-now.log | cut -c1-200 | tail -n 40
echo "== calls out"
grep -aoE 'HTTP Request: [A-Z]+ https?://(api\.mistral\.ai|crawl4ai|quickwit|api\.exa\.ai|api\.apify\.com|api\.search\.brave\.com|asta-tools[^/]*|nominatim[^/]*)[^ ?]* "[^"]*"' /tmp/search-now.log | sort | uniq -c
echo "== search warnings"
grep -aiE '(page not read|search|crawl4ai|quickwit|research_agent|unknown tool).*(error|fail|warn)|(WARNING|ERROR).*(search|crawl4ai|quickwit|research)' /tmp/search-now.log | cut -c1-300 | tail -n 40
rm -f /tmp/search-now.log
