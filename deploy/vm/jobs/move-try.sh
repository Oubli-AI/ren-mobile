# The move, on the new server: starts Oubli on the copies, cut off from what the old server still works on. It keeps its chats and
# memory in a folder of its own instead of the bucket and does nothing by itself: no schedules, no memory job, no looks at the phone,
# no unfinished ElevenLabs tasks (hooks) and no Squad voices (rooms). Nothing here calls a model.
cat > try.yaml <<'YAML'
services:
  ren:
    environment:
      PANEL_STORAGE: local
      PANEL_STORAGE_DIR: /home/ren/data/try
      RON_AGENT_SCHEDULES: "0"
      RON_MEMORY_DREAMING: "0"
      RON_CONTEXT_PHONE_CHECKS: "0"
  hooks:
    profiles: [switch]
YAML
docker compose -f compose.yaml -f try.yaml up -d --no-build
sleep 60
docker compose ps -a
docker stats --no-stream --format '{{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}'
docker logs --since 2m emrys-ren-1 2>&1 | tail -n 40
docker logs --since 2m emrys-caddy-1 2>&1 | grep -E 'certificate obtained|"level":"error"' | cut -c 1-300 | tail -n 20
