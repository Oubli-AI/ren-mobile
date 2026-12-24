# Pauses the search engine's loader where it is (Docker's own pause), so its processors and disk are Oubli's. What is
# loaded and its lists stay as they are, and the search engine itself keeps answering. `docker unpause` goes on.
docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}'
docker pause emrys-quickwit-load-1
sleep 20
docker ps --filter name=quickwit --format '{{.Names}}\t{{.Status}}'
docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}'
cat /proc/loadavg
