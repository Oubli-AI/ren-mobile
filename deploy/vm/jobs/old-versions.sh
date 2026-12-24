# Read only: what Oubli's old backups hold that is nowhere newer, before any of them is deleted: the files of Oubli's data
# (counted by folder) and the names of the settings that neither the newest backup nor the server has.
newest=$(cat /opt/oubli-deploy/last-backup)
live=$(docker volume inspect --format '{{.Mountpoint}}' emrys_ren_data)
kept=$(mktemp)
{ (cd "$newest/ren_data" && find . -type f); (cd "$live" && find . -type f); } | sort -u > "$kept"
for data in /opt/emrys/backup-*/ren_data; do
  [ "$data" = "$newest/ren_data" ] && continue
  echo "== only in $data"
  (cd "$data" && find . -type f -printf '%p\t%s\n' | sort | join -t "$(printf '\t')" -v 1 - "$kept") \
    | awk -F '\t' '{split($1, p, "/"); d = p[2] "/" p[3] "/" p[4]; n[d]++; s[d] += $2}
        END {for (d in n) printf "%.1f MB\t%d files\t%s\n", s[d] / 1e6, n[d], d}' | sort -rn | head -n 25
done
echo "== settings only in old backups (names)"
names() { grep -hoE '^[A-Z][A-Z0-9_]*=' "$@" 2>/dev/null | sort -u; }
names .env ./*.env "$newest"/.env "$newest"/*.env > "$kept"
for backup in /opt/emrys/backup-*; do
  names "$backup"/.env "$backup"/*.env | comm -23 - "$kept" | sed "s#^#$backup #"
done
rm "$kept"
