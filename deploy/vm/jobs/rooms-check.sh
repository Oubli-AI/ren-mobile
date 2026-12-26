# Read only, no model, no voice: what Squad's podcast and round table need on the running server. The commit's image, whether
# the LiveKit and Deepgram settings are set (never their values), whether the folder of Squad's files can be written, and
# what the rooms worker logged since it started (registered, or marked unavailable by load).
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep -E '^emrys-(ren|rooms|python-sandbox|browser)-'
for service in ren rooms; do
  echo "== $service"
  docker exec -i "emrys-$service-1" sh -s <<'SH'
for name in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET DEEPGRAM_API_KEY; do
  printenv "$name" | grep -q . && echo "$name: set" || echo "$name: NOT set"
done
dir=${RON_DEEP_RESEARCH_ARTIFACTS_DIR:-/home/ren/data/deep-research/artifacts}
echo "user $(id -un), $dir: $(ls -ld "$dir" | cut -d' ' -f1-4)"
test -w "$dir" && echo "writable" || echo "NOT writable"
df -h "$dir" | tail -n 1
SH
done
echo "== rooms' log since it started"
docker logs emrys-rooms-1 2>&1 | grep -aiE 'regist|unavailable|capacity|load|error|warn' | cut -c1-260 | tail -n 40
