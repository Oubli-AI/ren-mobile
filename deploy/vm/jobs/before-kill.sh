# Read only: what Oubli (ren) was opening in the five minutes before each time it ran out of memory on Dec 24: which pages
# were asked for (counted, addresses without their queries), which saved Squad runs it read from storage, and the requests
# Caddy saw cut off. Then what Squad's live voices (rooms) do with the processor. Every read has an end time, so the job ends
# by itself. Prints no messages, env files or tokens.
for kill in "10:41:01" "16:57:50" "17:23:50" "17:58:50" "18:38:11"; do
  until=$(date -u -d "2026-12-24 $kill" +%s)
  since=$((until - 300))
  log=$(mktemp)
  journalctl CONTAINER_NAME=emrys-ren-1 --since "@$since" --until "@$until" -o short-iso-precise --utc --no-pager > "$log" 2>&1 || true
  echo "== before $kill UTC: $(wc -l < "$log") log lines"
  echo "-- pages asked for (count, method, address, answer)"
  { grep -aoE '"(GET|POST|PUT|DELETE) /[^ ?"]*[^"]*" [0-9]{3}' "$log" || true; } \
    | sed -E 's/^"([A-Z]+) ([^ ?]+)[^"]*" ([0-9]+)$/\1 \2 \3/' | sort | uniq -c | sort -rn | head -n 40
  echo "-- saved Squad runs read from storage (time, request, run, file)"
  { grep -aE 'huggingface\.co.*(dr-[0-9a-f]{16})' "$log" || true; } \
    | sed -E 's/^[^T]*T([0-9:]{8}).*(GET|HEAD|POST|PUT) .*(dr-[0-9a-f]{16})(\/|%2F)([a-z._-]+).*/\1 \2 \3 \5/;t;d' | uniq -c | tail -n 40
  echo "-- storage requests in each half minute (count, time, request, folder)"
  { grep -aE 'huggingface\.co' "$log" || true; } \
    | sed -E 's/^[^T]*T([0-9]{2}:[0-9]{2}):([0-5])[0-9].*(GET|HEAD|POST|PUT|DELETE) ([^ ]*).*/\1 \2 \3 \4/;t;d' \
    | awk '{ half = $2 < 3 ? "00" : "30"; folder = "other"
             if (match($4, /(memory|session|offloader|panel-runtime|deep_research|context|context-files|tool-repairs)(\/|%2F)/)) folder = substr($4, RSTART, RLENGTH)
             else if ($4 ~ /paths-info/) folder = "paths-info"; else if ($4 ~ /\/tree/) folder = "listing"
             else if ($4 ~ /xet/) folder = "transfer"
             print $1 ":" half, $3, folder }' | sort | uniq -c
  echo "-- who logged (count, level and part of Oubli) and which services it called (count, request, host)"
  { grep -aoE '(INFO|WARNING|ERROR):[A-Za-z_][A-Za-z0-9_.]*' "$log" || true; } | sort | uniq -c | sort -rn | head -n 25
  { grep -aoE 'HTTP Request: [A-Z]+ https?://[^/ ]+' "$log" || true; } | cut -c15- | sort | uniq -c | sort -rn | head -n 25
  echo "-- cut off, from Caddy (time, method, address, answer, seconds)"
  { docker logs --since "$since" --until "$((until + 60))" emrys-caddy-1 2>&1 | grep -aE '"status":(0|50[0-9])' || true; } \
    | sed -E 's/.*"ts":([0-9]+).*"method":"([A-Z]+)".*"uri":"([^"?]*).*"duration":([0-9.]+).*"status":([0-9]+).*/\1 \2 \3 \5 \4/;t;d' | tail -n 40
  rm -f "$log"
done
echo "== Squad's live voices: processes (processor, memory, age), then what they log (count, message)"
docker top emrys-rooms-1 -o pid,pcpu,rss,etime,args | cut -c1-140
docker logs --since 1h emrys-rooms-1 2>&1 | { grep -aoE '"message": "[^"]{0,120}"' || true; } | sort | uniq -c | sort -rn | head -n 25
