# Read only: Oubli's log for the last hour, without the storage requests and upload progress, the browser's log, Caddy's
# /bidi requests, and last (the hook returns the log's last 100 kB) every voice session (/bidi) and refusal in the last
# 12 hours, then the same from the host's journal, which keeps Oubli's and the hub's logs through restarts and swaps.
# Prints no env files; token values in URLs are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
echo "== Oubli (ren), last hour"
docker logs --timestamps --since 1h emrys-ren-1 2>&1 | grep -v -E 'huggingface\.co|opentelemetry\.context|Processing Files|New Data Upload|^[0-9TZ:.-]+ *$' \
  | hide | tail -n 100
echo "== browser, last hour"
docker logs --timestamps --since 1h emrys-browser-1 2>&1 | hide | tail -n 50
echo "== Caddy, /bidi and /live requests, last 12 hours"
docker logs --since 12h emrys-caddy-1 2>&1 | grep -E '"uri":"/(bidi|live)' | hide | tail -n 60
echo "== Oubli's voice sessions and refusals, last 12 hours"
docker logs --timestamps --since 12h emrys-ren-1 2>&1 | grep -E 'bidi|Live|live|WebSocket|1008|1011| 401 | 403 |Traceback|Error' \
  | grep -v -E 'huggingface\.co|opentelemetry\.context' | hide | tail -n 400
echo "== from the journal, through restarts: Oubli's /bidi, Live and browser lines, last 12 hours"
journalctl CONTAINER_NAME=emrys-ren-1 --since -12h -o short-iso-precise --no-pager 2>&1 \
  | grep -E '/bidi|bidi\.|Live|user_browser|desktop/mcp' | hide | tail -n 200
echo "== from the journal: the hub (sides attaching and leaving), last 12 hours"
journalctl CONTAINER_NAME=emrys-hub-1 --since -12h -o short-iso-precise --no-pager 2>&1 | hide | tail -n 120
