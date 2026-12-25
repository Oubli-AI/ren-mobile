# Read only: how much text one search by Oubli's memory job can bring back: per account with a review or a dream, each memory
# folder's pages, characters and biggest pages, and what the 10 biggest pages of each store add up to. Lists sizes from one
# listing of the storage bucket, opens no page, calls no model. Prints no page names of people.
docker compose exec -T -e HF_HUB_DISABLE_PROGRESS_BARS=1 ren python - <<'PY'
import os
from collections import defaultdict

from huggingface_hub import HfApi

USER = "panel/users/7120c7cc8f7895e3b7a37941510dc956d1b0f1e3bfbb8b721fb0da522646fc98/memory/"
sizes = defaultdict(list)
for item in HfApi().list_bucket_tree(os.environ["HF_BUCKET_ID"], prefix=USER, recursive=True):
    size = getattr(item, "size", None)
    path = item.path.removeprefix(USER)
    if size is None or not path.endswith(".md") or path.rsplit("/", 1)[-1].startswith("."):
        continue
    parts = path.split("/")
    sizes[parts[0]].append(size)
    if len(parts) > 2:
        sizes["/".join(parts[:2])].append(size)
print("store, pages, bytes, average, its 10 biggest together, the biggest")
for name, found in sorted(sizes.items()):
    found.sort(reverse=True)
    print(name, len(found), sum(found), sum(found) // len(found), sum(found[:10]), found[0])
from agent.api.core.context_windows import provider_context_window
print("the model's window in tokens:", provider_context_window("mistral", "mistral-5-flash"))
PY
