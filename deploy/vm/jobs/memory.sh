# Read only: which container the kernel's out-of-memory killer hit, each container's memory now, root's SSH keys
# (type, fingerprint and comment only) and whether the host waits for a reboot. Prints no env files, tokens or keys.
echo "== out-of-memory kills in the kernel log (last 14 days)"
journalctl -k --since -14d --no-pager | grep -iE 'oom-kill|out of memory|killed process' || echo none
echo "== containers by id"
docker ps -a --no-trunc --format '{{.ID}}\t{{.Names}}'
echo "== containers the kernel stopped for memory, restarts, start time"
docker ps -aq | xargs docker inspect --format '{{.Name}} oomkilled={{.State.OOMKilled}} restarts={{.RestartCount}} started={{.State.StartedAt}}'
echo "== memory now"
docker stats --no-stream --format '{{.Name}}\t{{.MemUsage}}\t{{.MemPerc}}'
echo "== biggest processes in ren"
docker top emrys-ren-1 -o pid,user,rss,etime,args | sort -k3 -n -r | head -n 12 | cut -c1-220
echo "== root's SSH keys"
if [ -f /root/.ssh/authorized_keys ]; then
  wc -l < /root/.ssh/authorized_keys
  ssh-keygen -lf /root/.ssh/authorized_keys || true
  grep -c 'ID2rtf' /root/.ssh/authorized_keys || true
else
  echo "no /root/.ssh/authorized_keys"
fi
echo "== reboot"
cat /var/run/reboot-required 2>/dev/null || echo "no reboot waiting"
uname -r
