# Deletes Oubli's old backups and old versions (owner, 2026-12-24), for the search engine's space. Kept: the newest backup,
# every image a running container uses, and the version before the running one ($previous), to go back to. An old version
# is an image and the empty container swap-stop.sh pinned it with. The saved ElevenLabs settings are not Oubli's backup, and
# the one research run that only an old backup still holds (jobs/old-versions.sh) is moved out of it first.
newest=$(cat /opt/oubli-deploy/last-backup)
[ -d "$newest/ren_data" ] || { echo "no newest backup at $newest"; exit 1; }
previous=5e3e419
run=dr-4b5eb6f8c8b54c5c
[ -d "$run" ] || mv "backup-20261222-rollback/ren_data/deep-research/artifacts/$run" .
df -h / | tail -n 1
for backup in /opt/emrys/backup-20*; do
  [ "$backup" = "$newest" ] || { echo "deleting $backup"; rm -rf "$backup"; }
done
docker ps -a --filter status=created --format '{{.Names}}' | grep '^kept-ren-' | grep -v -- "-$previous\$" | xargs -r docker rm
used=$(docker ps -a --format '{{.Image}}')
docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -E '^ren-(api|browser):' | while read -r image; do
  echo "$used" | grep -qxF "$image" || docker image rm "$image"
done
echo "== kept"
du -sh /opt/emrys/backup-* "$run"
docker image ls --format '{{.Repository}}:{{.Tag}}\t{{.Size}}' | grep '^ren-'
docker ps --format '{{.Names}}\t{{.Status}}'
docker system df
df -h / | tail -n 1
