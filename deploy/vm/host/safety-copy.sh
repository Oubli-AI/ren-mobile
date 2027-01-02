#!/bin/sh
# Every night (safety-copy.timer), a second copy of what only one place holds:
# - Oubli's bucket (chats, memory, Squad's runs) comes down to /opt/emrys/bucket-copy, where the disk's daily snapshots hold it;
# - this server's own files (settings and keys, sign-ins, Oubli's files, the desktop's home) go out to a private bucket,
#   locked: restic (restic.readthedocs.io/en/stable) packs and encrypts them in /opt/emrys/safety-copy with the password in
#   restic.env, and that folder is mirrored. The search index isn't in it: quickwit/ loads it again from open data.
# Both trips are Hugging Face's own sync (huggingface.co/docs/huggingface_hub/guides/buckets), in Oubli's image with its token.
# `safety-copy.sh out` does the second half alone. `safety-copy.sh prove` brings the locked copy back, reads every byte of it,
# unpacks the newest and compares it with this server; getting files back is the same.
set -eu
cd /opt/emrys
away=hf://buckets/IAMRonHIT/oubli-server-copy
here=/opt/emrys/safety-copy
volumes=/var/lib/docker/volumes
hf() {
  docker compose run --rm --no-deps -T -u root -e HF_HUB_DISABLE_PROGRESS_BARS=1 -v /opt/emrys:/opt/emrys --entrypoint hf \
    ren buckets "$@" < /dev/null
}
restic() {
  docker run --rm --hostname oubli --env-file restic.env -v /opt:/opt -v /etc:/host/etc:ro -v /root:/host/root:ro \
    -v /home:/host/home:ro -v $volumes:$volumes:ro restic/restic:0.20.0 --no-cache -r "$@"
}

if [ "${1:-}" = prove ]; then
  trap 'rm -rf /opt/emrys/proof' EXIT
  rm -rf proof && mkdir -p proof/copy
  hf sync $away /opt/emrys/proof/copy
  restic /opt/emrys/proof/copy check --read-data
  restic /opt/emrys/proof/copy restore latest:/opt/emrys --target /opt/emrys/proof/emrys --exclude '/backup-*'
  restic /opt/emrys/proof/copy restore latest:$volumes/emrys_ren_data/_data --target /opt/emrys/proof/ren_data
  # Python environments (.venv) aren't in it: uv marks them as caches, which the copy leaves out.
  diff -rq --no-dereference -x .venv -x 'backup-*' -x safety-copy -x bucket-copy -x move -x proof . proof/emrys
  diff -rq --no-dereference -x .venv $volumes/emrys_ren_data/_data proof/ren_data || echo "(changed since the copy was made)"
  exit
fi

mkdir -p $here bucket-copy
[ "${1:-}" = out ] || hf sync "hf://buckets/$(sed -n 's/^ *HF_BUCKET_ID: //p' compose.yaml)" /opt/emrys/bucket-copy --delete

[ -f $here/config ] || restic $here init
# 3: a file changed or went while it was read, as on any server that runs; the rest is saved.
restic $here backup --quiet --exclude-caches --exclude $here --exclude /opt/emrys/bucket-copy --exclude /opt/emrys/move \
  --exclude /opt/emrys/proof --exclude '/opt/emrys/backup-*/ren-*-*.tar.gz' /opt /host \
  $(for volume in ren_data browser_profile laptop_home caddy_data python_sandbox_ssh; do echo $volumes/emrys_$volume/_data; done) \
  || [ $? -eq 3 ]
restic $here forget --quiet --keep-daily 14 --prune
hf create "${away#hf://buckets/}" --private --exist-ok
hf sync $here $away --delete
restic $here snapshots --latest 1
