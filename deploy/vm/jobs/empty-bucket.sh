# Empties the Hugging Face bucket Oubli saves to (owner, 2026-12-25: "Enpty the fucking bucket there is nothing in there
# important yet"). Run it between swap-stop and swap-start, so nothing writes to the bucket. It first copies the bucket's
# workspace/ folder (files the agents made, about 5 MB) to the server's disk; the rest can't be brought back.
[ -z "$(docker compose ps -q --status running ren)" ] || { echo "Oubli is running: run swap-stop first"; exit 1; }
keep=/opt/emrys/bucket-workspace-20261225
mkdir -p "$keep"
docker compose run --rm --no-deps -T --user root -v "$keep:/keep" --entrypoint python ren -u - <<'PY' 2>&1 | cut -c1-300
import os
from pathlib import Path

from huggingface_hub import BucketFile, HfApi

NAME = "IAMRonHIT/RonBrowserRebuildBucket"
assert os.environ["HF_BUCKET_ID"] == NAME, "the server is set to another bucket"
api = HfApi(token=os.environ["HF_TOKEN"])


def listed() -> list[BucketFile]:
    return [entry for entry in api.list_bucket_tree(NAME, recursive=True) if isinstance(entry, BucketFile)]


files = listed()
other = [file.path for file in files if not file.path.startswith(("panel/users/", "panel/dreams-pending/", "workspace/"))]
assert not other, f"not Oubli's saved data: {other[:20]}"
kept = [(file, Path("/keep") / file.path) for file in files if file.path.startswith("workspace/")]
api.download_bucket_files(NAME, kept, raise_on_missing_files=True)
assert all(path.stat().st_size == file.size for file, path in kept), "the workspace copy isn't complete"
print("copied", len(kept), "workspace files")
print("in the bucket:", len(files), "files,", sum(file.size for file in files), "bytes")
api.batch_bucket_files(NAME, delete=[file.path for file in files])
print("left in the bucket:", len(listed()), "files")
PY
find "$keep" -type f | wc -l
