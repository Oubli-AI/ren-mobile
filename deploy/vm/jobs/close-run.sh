# Closes the Squad run Tim asked to close (2026-12-25) with Oubli's own stop (POST /deep-research/runs/<id>/cancel), which
# keeps its record and its files. Then prints its state and how many requests Oubli sent to a model since a minute before.
since=$(date -u -d '-1 minute' +%Y-%m-%dT%H:%M:%SZ)
docker compose exec -T ren python - <<'PY'
import json
import urllib.request

address = ("http://127.0.0.1:8765/deep-research/runs/dr-50fdcd9de1084197/cancel"
           "?user_id=f67117b6-82b3-4bcf-b20d-980d5e140af1")
with urllib.request.urlopen(urllib.request.Request(address, method="POST")) as answer:
    run = json.load(answer)
print("run:", run["status"], "active:", run["active"], "completed:", run["completed_at"])
PY
sleep 30
echo "files in its workspace: $(docker compose exec -T ren sh -c 'find / -path /proc -prune -o -type d -name "dr-50fdcd9de1084197" -print 2>/dev/null | head -n 1 | xargs -r -I{} find {} -type f | wc -l')"
echo "requests to models since: $(docker logs --since "$since" emrys-ren-1 2>&1 | grep -acE 'HTTP Request: POST https://(api\.mistral\.ai|api\.x\.ai|generativelanguage)' || true)"
docker logs --since "$since" emrys-ren-1 2>&1 | grep -aE 'dr-50fdcd9de1084197' | grep -av huggingface | cut -c1-200 | tail -n 8
