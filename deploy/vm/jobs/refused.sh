# Read only: the requests Oubli refused for want of its pass in the last three hours, by minute and kind, with who sent them
# (the proxy's own record: the app's name, never an address, a key or a word of a chat).
journalctl CONTAINER_NAME=emrys-ren-1 --since "3 hours ago" -o short-iso-precise --no-pager 2>/dev/null |
  grep -a '401 Unauthorized' | sed -E 's/^.{11}([0-9:]{5}).*"([A-Z]+ [^ ?"]+).*/\1 \2/' | sort | uniq -c | tail -n 60
echo "== around 12:14"
journalctl CONTAINER_NAME=emrys-ren-1 --since "2027-01-01 12:13:40" --until "2027-01-01 12:15:10" -o short-iso-precise --no-pager 2>/dev/null |
  grep -aE '"(GET|POST|PUT|OPTIONS) ' | grep -av "HTTP Request" | sed -E 's/^.{11}([0-9:.]{12})[^ ]* [^ ]+ [^ ]+ /\1 /; s/((token|key)=)[^&" ]+/\1<hidden>/Ig' | cut -c1-170 | head -n 60
echo "== proxy"
docker logs --since 3h emrys-caddy-1 2>&1 | python3 -I -c '
import json, sys, collections, time
seen = collections.Counter()
for line in sys.stdin:
    try: row = json.loads(line)
    except ValueError: continue
    if row.get("status") == 401 and "request" in row:
        r = row["request"]
        seen[time.strftime("%H:%M", time.gmtime(row["ts"])), r["method"], r["uri"].split("?")[0][:40], str(r["headers"].get("User-Agent"))[:120]] += 1
for key, n in sorted(seen.items())[-40:]: print(n, *key)'
