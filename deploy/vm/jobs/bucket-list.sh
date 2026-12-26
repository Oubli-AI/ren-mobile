# Read only: which Hugging Face bucket Oubli saves to, which containers use one, and what is in it: files and bytes by
# folder, newest file, and anything that isn't Oubli's own saved data. One listing (about one request per 1,000 files).
echo "== the bucket each service is set to (names only)"
grep -HE '^(HF_BUCKET_ID|PANEL_STORAGE)=' ./*.env || true
grep -nE 'HF_BUCKET_ID|PANEL_STORAGE' compose.yaml || true
for c in $(docker ps --format '{{.Names}}'); do v=$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$c" | grep -E '^(HF_BUCKET_ID|PANEL_STORAGE)=' | tr '\n' ' '); [ -z "$v" ] || echo "$c $v"; done
docker compose exec -T ren python -u - <<'PY' 2>&1 | grep -avE '^(INFO|DEBUG|WARNING)' | cut -c1-200
import collections
import os
import re

from huggingface_hub import BucketFile, HfApi

name = os.environ["HF_BUCKET_ID"]
api = HfApi(token=os.environ["HF_TOKEN"])
print("bucket:", name)
files = [e for e in api.list_bucket_tree(name, recursive=True) if isinstance(e, BucketFile)]
print("files:", len(files), "bytes:", sum(f.size for f in files))


def show(title, key, among):
    n, size = collections.Counter(), collections.Counter()
    for f in among:
        n[key(f.path)] += 1
        size[key(f.path)] += f.size
    print("==", title)
    for k, c in n.most_common(45):
        print(f"{c:7} {size[k] / 1e6:10.1f} MB  {k}")


show("top level", lambda p: p.split("/")[0] + ("/" if "/" in p else "  (a file)"), files)
show("two levels", lambda p: "/".join(p.split("/")[:2]) if not re.match(r"panel/users/", p) else "panel/users", files)
users = [f for f in files if f.path.startswith("panel/users/")]
show("per account", lambda p: p.split("/")[2][:8], users)
show("in the accounts, by kind", lambda p: "/".join(p.split("/")[3:5]), users)
print("== not under panel/")
for f in [f for f in files if not f.path.startswith("panel/")][:40]:
    print(f.size, f.path)
PY
