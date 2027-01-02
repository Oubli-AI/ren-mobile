# The move, read only, on the old server: what it holds beside what the other move jobs bring over, and whether the new one can
# reach it. Names, sizes and settings; no keys and no contents.
renice -n 19 -p $$ > /dev/null && ionice -c 3 -p $$
. /etc/os-release && echo "$PRETTY_NAME, $(uname -r), $(timedatectl show -p Timezone --value), Docker $(docker version --format '{{.Server.Version}}')"
grep '^REN_' .env
volumes=/var/lib/docker/volumes
echo "== volumes" && du -sh $volumes/*/_data
echo "== Oubli's data" && du -sh $volumes/emrys_ren_data/_data/* | sort -h
echo "== the desktop's home" && (cd $volumes/emrys_laptop_home/_data && du -sh -- .[!.]* * | sort -h | tail -n 30; ls -d .config/* | head -n 40; ls -ld workspace)
for name in laptop computer code hub; do
  echo "== files only $name's container holds" && docker diff "emrys-$name-1" | sed -n 's/^[AC] //p' | grep -vE '^/(run|tmp|proc|dev|var/(log|cache|tmp|lib/apt))(/|$)|/\.cache(/|$)|__pycache__' | head -n 60 || true
done
echo "== the most memory each has had since it started, its file cache included"
docker ps --no-trunc --format '{{.ID}} {{.Names}}' | while read -r id name; do
  echo "$(cat "/sys/fs/cgroup/system.slice/docker-$id.scope/memory.peak" || echo unknown) $name"
done | sort -rn | numfmt --to=iec --invalid=ignore
echo "== outside /opt/emrys" && ls -la /root /home /opt /opt/oubli-deploy && du -sh /root /opt/oubli-deploy /var/log/journal
crontab -l 2> /dev/null || echo "no crontab"
systemctl list-timers --all --no-pager | cut -c 1-160
echo "== doors" && ss -tlnH | awk '{print $4}' | sort -u
ufw status | head -n 20
sshd -T | grep -E '^(port|permitrootlogin|pubkeyauthentication|allowusers|allowgroups) '
ls -l /usr/bin/rsync /usr/bin/rrsync
