# Read only: how much of what Oubli (ren) asked of Mistral goes with the memory job: per ten minutes since Dec 24 12:00 UTC,
# the requests answered and refused, the refusals for a too long conversation, the memory job's own warnings, its memory
# searches, chat messages, and saves of a Squad run. Prints counts and the memory job's warnings, no messages or tokens.
log=$(mktemp)
journalctl CONTAINER_NAME=emrys-ren-1 --since "2026-12-24 12:00:00 UTC" -o short-iso --utc --no-pager >"$log" 2>/dev/null
echo "== the memory job's warnings, per hour"
grep -aoE '^[0-9T:-]{13}|(dream failed|dream paused|dream sweep stopped|dreams could not run)[^:]*: .{0,90}' "$log" \
  | awk '/^20[0-9-]+T[0-9]+$/ { h = $0; next } { sub(/user [^ :]+/, "user <hidden>"); n[h " " $0]++ } END { for (k in n) print n[k], k }' | sort -k2,2 | tail -n 80
echo "== per ten minutes: ok, refused, too long, memory job warnings, chat messages, storage writes of dr-50fd"
awk '{ t = substr($0, 1, 15) "0" }
  /POST https:\/\/api\.mistral\.ai/ { if ($0 ~ / 200 /) ok[t]++; else bad[t]++; seen[t] = 1 }
  /context window overflow/ { over[t]++ }
  /dreaming:dream/ { dream[t]++; seen[t] = 1 }
  /"POST \/+chat/ { chat[t]++; seen[t] = 1 }
  /dr-50fdcd9de1084197/ { run[t]++ }
  END { for (t in seen) print t, ok[t] + 0, bad[t] + 0, over[t] + 0, dream[t] + 0, chat[t] + 0, run[t] + 0 }' "$log" | sort
rm -f "$log"
