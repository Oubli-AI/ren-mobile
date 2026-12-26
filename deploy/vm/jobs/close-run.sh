# Stops the Squad run named below with Oubli's own stop (POST /deep-research/runs/<id>/cancel), which keeps its record and
# its files. A run a restart cut off is stopped before its lead is built again, so it sends no model request. Prints its state,
# and how many requests Oubli sent to a model since a minute before. Run it only on the owner's word for that run.
run=dr-993406ab36464508
since=$(date -u -d '-1 minute' +%Y-%m-%dT%H:%M:%SZ)
docker compose exec -T -e RUN="$run" ren python - <<'PY'
import json
import os
import urllib.request

address = (f"http://127.0.0.1:8765/deep-research/runs/{os.environ['RUN']}/cancel"
           "?user_id=f67117b6-82b3-4bcf-b20d-980d5e140af1")
with urllib.request.urlopen(urllib.request.Request(address, method="POST")) as answer:
    run = json.load(answer)
print("run:", run["status"], "active:", run["active"], "completed:", run["completed_at"])
PY
sleep 20
echo "requests to models since: $(docker logs --since "$since" emrys-ren-1 2>&1 | grep -acE 'HTTP Request: POST https://(api\.mistral\.ai|api\.x\.ai|generativelanguage)' || true)"
docker logs --since "$since" emrys-ren-1 2>&1 | grep -aF "$run" | grep -av huggingface | cut -c1-200 | tail -n 8
