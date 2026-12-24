# Deletes Oubli's old backups and old versions (owner, 2026-12-24), for the search engine's space. Kept: the newest backup,
# what runs and what is newer, and the version that ran before it, to go back to. An old version is an image older than the
# running one, with the empty container swap-stop.sh pinned it with. The saved ElevenLabs settings are not Oubli's backup, and
# the one research run that only an old backup still holds (jobs/old-versions.sh) is moved out of it first.
newest=$(cat /opt/oubli-deploy/last-backup)
[ -d "$newest/ren_data" ] || { echo "no newest backup at $newest"; exit 1; }
run=dr-4b5eb6f8c8b54c5c
[ -d "$run" ] || mv "backup-20261222-rollback/ren_data/deep-research/artifacts/$run" .
df -h / | tail -n 1
for backup in /opt/emrys/backup-20*; do
  [ "$backup" = "$newest" ] || { echo "deleting $backup"; rm -rf "$backup"; }
done
for part in ren-api ren-browser; do
  running=$(docker ps --format '{{.Image}}' | grep "^$part:")
  previous=$(docker ps -a --filter status=created --format '{{.Names}}' | grep "^kept-$part-" | head -n 1)
  echo "$part: running $running, to go back to $previous"
  docker ps -a --filter status=created --format '{{.Names}}' | grep "^kept-$part-" | grep -vx "$previous" | xargs -r docker rm
  docker image ls --filter "before=$running" --format '{{.Repository}}:{{.Tag}}' | grep "^$part:" \
    | grep -vx "$part:${previous##*-}" | xargs -r docker image rm
done
echo "== kept"
du -sh /opt/emrys/backup-* "$run"
docker image ls --format '{{.Repository}}:{{.Tag}}\t{{.Size}}' | grep '^ren-'
docker ps --format '{{.Names}}\t{{.Status}}'
docker system df
df -h / | tail -n 1
