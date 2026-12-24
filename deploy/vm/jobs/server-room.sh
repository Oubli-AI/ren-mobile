# Read only: how busy the server is (processors, memory, disk), what the search engine's loader has left by dataset, and
# what of Oubli's old backups, stopped containers and images takes disk space, with dates.
echo "== processors: $(nproc), load: $(cut -d ' ' -f 1-3 /proc/loadavg)"
free -m
echo "== processors and disk, 3 readings of 10 seconds"
vmstat 10 4 | tail -n +2
echo "== containers now"
docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.BlockIO}}'
echo "== files the loader has left"
docker run --rm --volumes-from emrys-quickwit-load-1:ro --entrypoint bash \
  "$(docker inspect --format '{{.Image}}' emrys-quickwit-load-1)" -c \
  'cat /load/state/todo.? | sed -E "s#^([a-z0-9-]+) .*(crawl%3D[^/]*).*#\1 \2#; t; s# .*##" | sort | uniq -c; echo "set aside:"; cat /load/state/failed || true'
echo "== disk"
df -h / | tail -n 1
du -xsh /var/lib/docker /var/lib/containerd /opt/emrys 2> /dev/null || true
docker system df
echo "== backups"
cat /opt/oubli-deploy/last-backup
du -sh --time --time-style=long-iso /opt/emrys/backup-* | sort -k 2
echo "== containers that don't run"
docker ps -a --filter status=created --filter status=exited --format '{{.Names}}\t{{.Image}}\t{{.CreatedAt}}'
echo "== images"
docker image ls --format '{{.Repository}}:{{.Tag}}\t{{.ID}}\t{{.Size}}\t{{.CreatedAt}}'
