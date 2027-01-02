# Starts no task and places no call: what the ElevenLabs agents' call-back needs on the running server (computer/hooks.py).
# Which settings are set (never their values), whether the tasks' folder can be written, and what ElevenLabs answers to three
# free requests: to send Oubli's address its signed sample event (https://elevenlabs.io/docs/api-reference/webhooks/test), to
# open the Task agent, and to place a call with no agent and no number in it (422: the key may, and nothing is called).
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep '^emrys-hooks-'
docker exec -i emrys-hooks-1 sh -s <<'SH'
for name in ELEVENLABS_API_KEY ELEVENLABS_WEBHOOK_SECRET EMRYS_HOOKS_TOKEN EMRYS_OWNER_NUMBER; do
  printenv "$name" | grep -q . && echo "$name: set" || echo "$name: NOT set"
done
printenv EMRYS_OWNER_NUMBER | grep -Eqx '\+[0-9]{8,15}' && echo "the number is complete" || echo "the number is NOT complete"
for dir in /config/workspace /config/workspace/jobs; do
  [ -w "$dir" ] && echo "$dir: writable" || echo "$dir: missing or NOT writable"
done
SH
docker exec -i emrys-hooks-1 /opt/bridge/bin/python - <<'PY'
import os

import httpx

with httpx.Client(base_url="https://api.elevenlabs.io/v1", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}, timeout=30) as api:
    sample = api.post("/workspace/webhooks/ad421102627346b69d9c9461c782a5e2/test", json={"webhook_type": "post_call_transcription"})
    print("sample event:", sample.status_code, sample.text[:400])
    task = api.get("/convai/conversation/get-signed-url", params={"agent_id": "agent_4901m6gdwby2fetbqddcpfkevvpp"})
    print("the Task agent:", task.status_code, "" if task.is_success else task.text[:400])
    call = api.post("/convai/sip-trunk/outbound-call", json={})
    print("a call with no number:", call.status_code, call.text[:400])
PY
echo "== what reached the address since the container started"
docker logs emrys-hooks-1 2>&1 | grep -aoE '"(GET|POST) /api/[^"]*" [0-9]+' | sort | uniq -c
