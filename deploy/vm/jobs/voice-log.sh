# Read only: Oubli's log for the last 12 hours, without the storage requests and upload progress, for live voice
# sessions (/bidi), the browser's log, and Caddy's /bidi requests. Prints no env files; token values in URLs are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
echo "== Oubli's voice sessions and refusals, last 12 hours"
docker logs --timestamps --since 12h emrys-ren-1 2>&1 | grep -E 'bidi|Live|live|WebSocket|1008|1011| 401 | 403 |Traceback|Error' \
  | grep -v -E 'huggingface\.co|opentelemetry\.context' | hide | tail -n 400
echo "== Oubli (ren), last 3 hours"
docker logs --timestamps --since 3h emrys-ren-1 2>&1 | grep -v -E 'huggingface\.co|opentelemetry\.context|Processing Files|New Data Upload|^[0-9TZ:.-]+ *$' \
  | hide | tail -n 600
echo "== browser, last 3 hours"
docker logs --timestamps --since 3h emrys-browser-1 2>&1 | hide | tail -n 150
echo "== Caddy, /bidi and /live requests, last 3 hours"
docker logs --since 3h emrys-caddy-1 2>&1 | grep -E '"uri":"/(bidi|live)' | hide | tail -n 60
