# Read only: what Oubli's old backups and its stopped containers hold, before any of them is deleted.
for backup in /opt/emrys/backup-*; do
  echo "== $backup"
  du -ah --max-depth=1 "$backup" | sort -k 2 | head -n 40
done
echo "== what each stopped container wrote outside its image"
docker ps -as --filter status=created --filter status=exited --format '{{.Names}}\t{{.Size}}'
docker ps -a --filter status=created --filter status=exited --format '{{.Names}}' | while read -r name; do
  echo "== $name: $(docker inspect --format '{{range .Mounts}}{{.Type}}:{{.Name}}{{.Source}}>{{.Destination}} {{end}}' "$name")"
  docker diff "$name" | cut -c 3- | cut -d / -f 1-4 | sort | uniq -c | sort -rn | head -n 12
done
