"""Deletes what Oubli no longer needs from its Hugging Face bucket, once a day (owner, 2026-12-25: keep 14 days).

Chats (with what they set aside and their event record), Squad runs, tool repairs, large tool results and the past chats
the memory job filed go once nothing in them changed for 14 days, and each deleted chat's title and messages leave
Oubli's database with it. Memory pages, saved Context items, the library, agents' files and chats waiting for the memory
job stay. Hugging Face buckets have no expiry rules (huggingface.co/docs/hub/storage-buckets-s3, "lifecycle rules ...
are not supported"), so this runs on the server's timer: one listing, then one batch delete
(huggingface.co/docs/hub/storage-buckets#deleting-files). See bucket-README.md for the folders.
"""

import hashlib
import os
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta

from huggingface_hub import BucketFile, HfApi
from supabase import create_client

KEEP = timedelta(days=14)
USERS = "panel/users/"


def group(rest: str) -> tuple[str, str] | None:
    """What a file in a user's folder is deleted with: (kind, name), or None when it is kept."""
    parts = rest.split("/")
    if parts[0] in ("session", "context") and len(parts) > 2:
        return "chat", parts[1]
    if parts[0] == "panel-runtime":
        return "runtime", parts[1].removesuffix(".json")
    if parts[:2] == ["deep_research", "runs"] and len(parts) > 3:
        return "squad", parts[2]
    if parts[0] == "tool-repairs" and len(parts) > 2:
        return "repair", parts[1]
    if parts[0] == "offloader" or parts[:2] == ["memory", "transcripts"]:
        return "file", rest
    return None


def main() -> None:
    bucket = os.environ["HF_BUCKET_ID"]
    api = HfApi(token=os.environ["HF_TOKEN"])
    cutoff = datetime.now(UTC) - KEEP
    groups: dict[tuple[str, str, str], list[BucketFile]] = defaultdict(list)
    for entry in api.list_bucket_tree(bucket, prefix=USERS.rstrip("/"), recursive=True):
        if isinstance(entry, BucketFile) and entry.path.startswith(USERS):
            user, rest = entry.path.removeprefix(USERS).split("/", 1)
            if (found := group(rest)) is not None:
                groups[(user, *found)].append(entry)
    # A chat's event record is named by its chat's hash, so it goes with the chat when the chat is listed.
    for user, kind, name in [key for key in groups if key[1] == "chat"]:
        digest = hashlib.sha256(name.encode()).hexdigest()
        groups[(user, kind, name)] += groups.pop((user, "runtime", digest), [])

    def last_change(files: list[BucketFile]) -> datetime | None:
        times = [time for file in files if (time := file.uploaded_at or file.mtime) is not None]
        return max(times) if len(times) == len(files) else None

    old = {key: files for key, files in groups.items() if (last := last_change(files)) is not None and last < cutoff}
    paths = [file.path for files in old.values() for file in files]
    print(f"unchanged since {cutoff:%Y-%m-%d %H:%M} UTC: {dict(Counter(kind for _, kind, _ in old))}, {len(paths)} files, "
          f"{sum(file.size for files in old.values() for file in files)} bytes")
    if paths:
        api.batch_bucket_files(bucket, delete=paths)

    chats: defaultdict[str, set[str]] = defaultdict(set)
    for user, kind, name in old:
        if kind == "chat":
            chats[name].add(user)
    if not chats:
        return
    database = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    rows = database.table("threads").select("id,owner_id,session_id").in_("session_id", sorted(chats)).execute().data
    # A thread's folder is its owner's id, hashed (Oubli's panel_storage._user_scope); its messages go with it
    # (thread_messages.thread_id: ON DELETE CASCADE).
    ids = [thread for row in rows if isinstance(row, dict) and isinstance(thread := row.get("id"), str)
           and isinstance(owner := row.get("owner_id"), str) and isinstance(chat := row.get("session_id"), str)
           and hashlib.sha256(owner.encode()).hexdigest() in chats[chat]]
    if ids:
        database.table("threads").delete().in_("id", ids).execute()
    print("chat titles deleted:", len(ids))


if __name__ == "__main__":
    main()
