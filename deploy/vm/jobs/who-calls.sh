# Read only, no model and no storage request: what makes the requests to models. Per 5 minutes the model requests beside
# the requests people's apps made, and each run, chat or job Oubli's log names; then the live runs' own steps on disk.
docker logs -t emrys-ren-1 > /tmp/who-calls.log 2>&1
cd /tmp
echo "== model requests per 5 minutes"
grep -a 'HTTP Request: POST https://api.mistral.ai/v1/responses' who-calls.log | awk '{print substr($1,12,4) (substr($1,16,1)<5?0:5)}' | sort | uniq -c | tr '\n' ' '
echo; echo "== what apps asked Oubli to do (no reads), in order"
grep -aE '"(POST|PUT|PATCH|DELETE) /' who-calls.log | grep -avE '/context/profile|/globe/|/mcp' | sed -E 's/^.{11}(.{8})[^"]*"/\1 "/; s/\?[^ ]*//' | tail -n 60
echo "== sessions and runs opened"
grep -aE '"GET /(sessions|deep-research/runs)/' who-calls.log | grep -av '/sessions/context' | sed -E 's/^.{11}(.{8})[^"]*"/\1 "/; s/\?[^ ]*//' | tail -n 40
echo "== lines naming a run or agent, by hour"
grep -avE 'HTTP Request|"(GET|POST|PUT)' who-calls.log | grep -aoE '^.{13}|(dr|agent)-[0-9a-f-]{16,36}' | awk '/^2026/{h=substr($0,12,2);next}{print h, $0}' | sort | uniq -c | sort -rn | head -n 20
echo "== Oubli's own notes (not requests), counted"
grep -avE 'HTTP Request|"(GET|POST|PUT|OPTIONS|HEAD|DELETE|PATCH) |huggingface|429|reasoningContent|File "|\^\^\^' who-calls.log | grep -aE '(INFO|WARNING|ERROR):' | sed -E 's/^[^ ]* //; s/[0-9]+/N/g' | cut -c1-150 | sort | uniq -c | sort -rn | head -n 40
echo "== other addresses asked by Oubli since 04:00, by site"
grep -a 'T0[45]:' who-calls.log | grep -aoE 'HTTP Request: [A-Z]+ https?://[^/ ]+' | sort | uniq -c | sort -rn | head -n 25
rm -f who-calls.log
