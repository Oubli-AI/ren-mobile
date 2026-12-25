# Read only: the memory job's round of Dec 25 01:00-02:00 UTC in Oubli's (ren) log: per minute the requests to Mistral
# answered, refused and refused as too long; then every line that isn't a request, a storage or a page call, without the
# messages' text. Prints no messages or tokens.
log=$(mktemp)
journalctl CONTAINER_NAME=emrys-ren-1 --since "2026-12-25 01:00:00 UTC" --until "2026-12-25 02:00:00 UTC" -o short-iso --utc --no-pager >"$log" 2>/dev/null
echo "== minute, ok, refused, too long, storage requests"
awk '{ t = substr($0, 12, 5) }
  /POST https:\/\/api\.mistral\.ai/ { if ($0 ~ / 200 /) ok[t]++; else bad[t]++; seen[t] = 1 }
  /context window overflow/ { over[t]++ }
  /huggingface\.co/ { hf[t]++; seen[t] = 1 }
  END { for (t in seen) print t, ok[t] + 0, bad[t] + 0, over[t] + 0, hf[t] + 0 }' "$log" | sort
echo "== other lines, counted"
grep -aE 'WARNING|ERROR|Error' "$log" | grep -avE 'huggingface|xai model list|context window overflow|opentelemetry' \
  | sed -E 's/^([0-9T:-]{16})[^ ]* [^ ]+ [^:]+: /\1 /' | cut -c1-220 | sort | uniq -c | tail -n 60
rm -f "$log"
