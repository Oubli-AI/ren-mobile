"""The steps of google-bucket-test.sh that need Python: ``ready``, ``copy``, ``search``."""

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

LIVE = "http://quickwit:7280"
GOOGLE = "http://quickwit-google:7280"
WORDS = ["space adventure", "murder mystery novel", "jazz album", "world war documentary", "romantic comedy paris",
         "beatles", "dragon fantasy series", "stephen king", "animated family film", "cooking show"]


def ask(url: str, body: object = None) -> str:
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data, {"Content-Type": "application/json"})) as answer:
        text: bytes = answer.read()
    return text.decode()


def ready() -> None:
    for _ in range(60):
        try:
            if ask(f"{GOOGLE}/health/readyz").strip() == "true":
                time.sleep(5)  # Its own search service joins a moment later.
                return
        except (urllib.error.URLError, ConnectionError):
            pass
        time.sleep(1)
    sys.exit("the second Quickwit did not start")


def copy() -> None:
    import boto3
    from botocore.config import Config

    google = boto3.client("s3", endpoint_url="https://storage.googleapis.com", region_name="auto", config=Config(
        s3={"addressing_style": "path"}, request_checksum_calculation="when_required", response_checksum_validation="when_required"))
    source = Path("/live/indexes/entertainment")
    record = json.loads((source / "metastore.json").read_text())
    for split in record["splits"]:
        name = f"{split['split_id']}.split"
        started = time.monotonic()
        with (source / name).open("rb") as file:
            google.put_object(Bucket="oubli_search", Key=f"indexes/entertainment/{name}", Body=file)
        print(name, f"{(source / name).stat().st_size / 1e6:.0f} MB in {time.monotonic() - started:.1f} s")
    record["index"]["index_config"]["index_uri"] = "s3://oubli_search/indexes/entertainment"
    (Path("/copy/indexes/entertainment") / "metastore.json").write_text(json.dumps(record))


def reads() -> tuple[int, int]:
    found = dict(line.rsplit(" ", 1) for line in ask(f"{GOOGLE}/metrics").splitlines() if line and not line.startswith("#"))
    return (int(found.get("quickwit_storage_object_storage_gets_total", 0)),
            int(found.get("quickwit_storage_object_storage_download_num_bytes", 0)))


def search() -> None:
    for words in WORDS:
        body = {"query": {"multi_match": {"query": words, "fields": ["title", "summary", "text"], "operator": "AND"}},
                "sort": ["_score"], "size": 50}
        line = [f"{words:24}"]
        for name, engine in (("server", LIVE), ("google", GOOGLE), ("google again", GOOGLE)):
            gets, size = reads()
            started = time.monotonic()
            hits = json.loads(ask(f"{engine}/api/v1/_elastic/entertainment/_search", body))["hits"]
            took = time.monotonic() - started
            after = reads()
            line.append(f"{name}: {hits['total']['value']} found, {took:.2f} s, {after[0] - gets} reads, {(after[1] - size) / 1e6:.1f} MB")
        print(" | ".join(line))


{"ready": ready, "copy": copy, "search": search}[sys.argv[1]]()
