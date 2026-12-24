# Read only: how busy the server is (processors, memory, disk), what the search engine's loader has left by dataset, and
# what of Oubli's old backups, stopped containers and images takes disk space, with dates.
echo "== processors: $(nproc), load: $(cut -d ' ' -f 1-3 /proc/loadavg)"
free -m
echo "== processors and disk, 3 readings of 10 seconds"
vmstat 10 4 | tail -n +2
echo "== containers now"
docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.BlockIO}}'
echo "== files the loader has left"
docker exec emrys-quickwit-load-1 bash -c \
  'wc -l /load/state/todo.[a-z]*; echo "set aside:"; cat /load/state/failed || true'
echo "== disk"
df -h / | tail -n 1
docker system df
echo "== the search engine's own disk: its indexes, its indexer's working files and its intake's queue"
du -h --max-depth 2 "$(docker volume inspect --format '{{.Mountpoint}}' emrys_quickwit_data)" | sort -k 2
echo "== backups"
cat /opt/oubli-deploy/last-backup
du -sh --time --time-style=long-iso /opt/emrys/backup-* | sort -k 2
echo "== containers that don't run"
docker ps -a --filter status=created --filter status=exited --format '{{.Names}}\t{{.Image}}\t{{.CreatedAt}}'
echo "== images"
docker image ls --format '{{.Repository}}:{{.Tag}}\t{{.ID}}\t{{.Size}}\t{{.CreatedAt}}'
