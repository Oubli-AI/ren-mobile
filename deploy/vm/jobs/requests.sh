# Read only: what the apps asked Oubli (ren) for in the last 40 minutes, in order: every request that came in through Caddy
# (addresses without their queries), the errors Oubli logged, the requests Caddy saw cut off, and when the phone and Oubli
# desktop attached to the hub or left. Prints no messages, env files or tokens.
echo "== requests through Caddy"
journalctl CONTAINER_NAME=emrys-ren-1 --since -40min -o short-iso-precise --utc --no-pager 2>&1 \
  | { grep -aE '(INFO|WARNING): +[^ ]+ - "' | grep -av ' 127\.0\.0\.1:' || true; } \
  | sed -E 's/^[^T]*T([0-9:]{8}).*"([A-Z]+ [^ ?"]+)[^"]*" ?([0-9]{3}|\[[a-z]+\])?.*/\1 \2 \3/' | uniq -c -f1 | tail -n 400
echo "== errors and warnings"
journalctl CONTAINER_NAME=emrys-ren-1 --since -40min -o short-iso-precise --utc --no-pager 2>&1 \
  | { grep -aE '(ERROR|WARNING):|Exception|Error:' || true; } | grep -avE 'xai model list|huggingface\.co' | cut -c1-260 | tail -n 25
echo "== Caddy: cut off or failed"
docker logs --since 40m emrys-caddy-1 2>&1 | { grep -aE '"level":"(error|warn)"' || true; } \
  | sed -E 's/.*"ts":([0-9]+).*"msg":"([^"]*)".*"method":"([A-Z]+)".*"uri":"([^"?]*).*/\1 \3 \4 \2/' | cut -c1-260 | tail -n 25
echo "== hub"
journalctl CONTAINER_NAME=emrys-hub-1 --since -40min -o short-iso-precise --utc --no-pager 2>&1 \
  | { grep -aiE 'attach|detach|left|open|clos|disconnect' || true; } | sed -E 's/((token|key)=)[^&" ]+/\1<hidden>/Ig' | cut -c1-220 | tail -n 40
date -u
echo "== refused for want of the pass, last 24 hours (count, hour and minute, address)"
journalctl CONTAINER_NAME=emrys-ren-1 --since -24h -o short-iso-precise --utc --no-pager 2>&1 \
  | { grep -aE ' - ".* 401 Unauthorized' || true; } | sed -E 's/^([0-9-]+T[0-9:]{5}).*"([A-Z]+ [^ ?"]+).*/\1 \2/' | grep -v 'call/answer' | sort | uniq -c | tail -n 25
