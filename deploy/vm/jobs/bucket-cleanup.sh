# Puts the bucket's daily cleanup in place (host/bucket-cleanup.{py,service,timer}, owner 2026-12-25: keep 14 days), puts
# host/bucket-README.md at the top of the bucket, runs the cleanup once and prints what it did. Run it again after a change.
install -m 644 "$REPO/deploy/vm/host/bucket-cleanup.py" /opt/emrys/bucket-cleanup.py
install -m 644 "$REPO/deploy/vm/host/bucket-cleanup.service" "$REPO/deploy/vm/host/bucket-cleanup.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q --now bucket-cleanup.timer
docker compose run --rm --no-deps -T -v "$REPO/deploy/vm/host/bucket-README.md:/tmp/README.md:ro" --entrypoint python ren -u - <<'PY'
import os

from huggingface_hub import HfApi

HfApi(token=os.environ["HF_TOKEN"]).batch_bucket_files(os.environ["HF_BUCKET_ID"], add=[("/tmp/README.md", "README.md")])
print("README.md is at the top of the bucket")
PY
systemctl start bucket-cleanup.service || echo "the cleanup failed:"
journalctl -u bucket-cleanup.service --since -10min --no-pager | tail -n 20
systemctl list-timers bucket-cleanup.timer --no-pager
