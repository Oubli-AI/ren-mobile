# Read only: every line of Oubli's (ren) log from its start to 2.5 minutes after, storage requests counted, not shown,
# and each line's seconds since the start. Prints no env files; tokens are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
log=$(mktemp)
started=$(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1)
echo "== ren started $started"
docker logs --timestamps --since "$started" emrys-ren-1 >"$log" 2>&1
start_s=$(date -u -d "$started" +%s)
awk -v s="$start_s" '
  { cmd = "date -u -d " substr($1, 1, 19) "Z +%s"; cmd | getline t; close(cmd); d = t - s }
  d > 150 { exit }
  /huggingface\.co/ { hf++; next }
  /^[0-9TZ:.-]+ +(Processing Files|New Data Upload|\s*$)/ { next }
  /^[0-9TZ:.-]+ +(  File |    |\^)/ { next }
  { printf "+%3ds %s\n", d, substr($0, 32, 220) }
  END { print "(" hf + 0 " storage requests)" }' "$log" | hide | head -n 400
rm -f "$log"
