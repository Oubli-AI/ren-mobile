# Read only: every line of Oubli's (ren) log from Tim's panel message at 09:38:01 UTC on Dec 24 to its first model
# answer, and one later restart of that session, with storage requests shortened. Prints no env files; tokens are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
short() { sed -E 's#https://huggingface\.co/api/buckets/[^ ]*/(tree|paths-info|resolve|xet-read-token)[^ ]*#HF:\1#; s#(\[A)+##g'; }
window() { awk -v from="$1" -v until="$2" 'substr($0, 1, 19) >= from && substr($0, 1, 19) <= until' "$log" \
  | grep -avE '^[0-9TZ:.-]+ +(Processing Files|New Data Upload)' | cut -c12-23,31-260 | short | hide; }
log=$(mktemp)
docker logs --timestamps --since 2h emrys-ren-1 >"$log" 2>&1
echo "== model ids the panel used"
grep -aoE "model_id=<[^>]+>|provider=<[^>]+>|model=<[^>]+>" "$log" | sort | uniq -c | sort -rn | head -n 20
echo "== 09:37:55 to 09:38:47"
window 2026-12-24T09:37:55 2026-12-24T09:38:47
echo "== one later restart, 09:55:00 to 09:55:12"
window 2026-12-24T09:55:00 2026-12-24T09:55:12
rm -f "$log"
