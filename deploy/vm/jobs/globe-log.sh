# Read only: whether God's Eye View has finished building and serves its page: its log since it started, what it runs now,
# and the server's load. Prints no env files or keys.
docker ps --format '{{.Names}} {{.Status}}' | grep -E '^emrys-(globe|ren|crawl4ai)-'
docker logs --timestamps emrys-globe-1 2>&1 | grep -vE 'dist/|gzip' | sed -E 's/((token|key)=)[^&" ]+/\1<hidden>/Ig' | cut -c1-240 | tail -n 40
docker top emrys-globe-1 -o pid,pcpu,rss,etime,args | cut -c1-160
uptime
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}} {{.BlockIO}}' | sort -t' ' -k2 -rn | head -n 8
vmstat 1 5
