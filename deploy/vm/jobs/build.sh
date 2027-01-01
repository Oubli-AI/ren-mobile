# Builds Oubli's, its browser's, its hub's, the webhooks' and God's Eye View's images as this commit's compose.yaml
# names them, from its Dockerfiles, beside the running ones (nothing that runs changes), skipping a tag the server already has, and pulls the
# search engine's and Crawl4AI's pinned images. Oubli's and its browser's take Oubli's code, electron-playwright-mcp included, from
# GitHub.
for service in ren browser; do
  tag=$(grep -o "ren-$( [ $service = ren ] && echo api || echo browser ):[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
  echo "== $service as $tag"
  docker image inspect "$tag" > /dev/null 2>&1 && { echo "already here"; continue; }
  args=""
  [ $service = browser ] && args="--build-arg VITE_SUPABASE_URL=$(sed -n 's/^SUPABASE_URL=//p' .env) --build-arg VITE_SUPABASE_ANON_KEY=$(sed -n 's/^SUPABASE_ANON_KEY=//p' .env)"
  docker build --progress=plain $args -t "$tag" "$REPO/deploy/vm/$service"
done
# The Python sandbox is built on Oubli's image, so it comes after it.
echo "== python-sandbox"
tag=$(grep -o "ren-python-sandbox:[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain \
  --build-arg REN_IMAGE="$(grep -o 'ren-api:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml")" -t "$tag" "$REPO/deploy/vm/python-sandbox"
echo "== hub"
tag=$(grep -o "ren-hub:[0-9.-]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain -t "$tag" "$REPO/deploy/vm/hub"
# The webhooks' image is the computer's (compose.yaml).
echo "== hooks"
tag=$(grep -A 1 '^  hooks:' "$REPO/deploy/vm/compose.yaml" | grep -o "emrys-computer:[0-9.-]*")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain \
  --build-context toolbox="$REPO/deploy/vm/toolbox" -t "$tag" "$REPO/deploy/vm/computer"
echo "== globe"
tag=$(grep -o "oubli-globe:[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain -t "$tag" "$REPO/deploy/vm/globe"
echo "== quickwit"
docker pull "$(sed -n 's/^ *image: \(quickwit\/quickwit@sha256:[0-9a-f]*\)$/\1/p' "$REPO/deploy/vm/compose.yaml")"
echo "== crawl4ai"
docker pull "$(sed -n 's/^ *image: \(unclecode\/crawl4ai:[^ ]*\)$/\1/p' "$REPO/deploy/vm/compose.yaml")"
# Its token, made once, on this server only.
[ -s crawl4ai.env ] || (umask 077; echo "CRAWL4AI_API_TOKEN=$(openssl rand -hex 32)" > crawl4ai.env)
docker image ls --format '{{.Repository}}:{{.Tag}} {{.CreatedSince}}' | grep -E '^(ren-(api|browser|python-sandbox|hub)|emrys-computer|oubli-globe):'
# God's Eye View's keys (compose.yaml's globe.env), as its .env.example names them: Oubli's own Gemini key for its Gemini
# voice and typed chat (owner, 2026-12-26), kept in step with Oubli's. The owner's keys for its other sources are added
# by their own jobs. Never printed.
gemini=$(sed -n 's/^GEMINI_API_KEY=//p' ren.env | tail -n 1)
[ -n "$gemini" ] || gemini=$(sed -n 's/^GOOGLE_API_KEY=//p' ren.env | tail -n 1)
touch globe.env && chmod 600 globe.env
grep -v '^GEMINI_API_KEY=' globe.env > globe.env.new || true
[ -z "$gemini" ] || printf 'GEMINI_API_KEY=%s\n' "$gemini" >> globe.env.new
chmod 600 globe.env.new && mv globe.env.new globe.env
echo "globe.env: $(cut -d= -f1 globe.env | tr '\n' ' ')"
# The globe_proxy network's range (compose.yaml) must be free on this server before compose first makes it.
if ! docker network inspect emrys_globe_proxy > /dev/null 2>&1 && ip -4 route | grep -q '^10\.73\.73\.'; then
  echo "10.73.73.0/28 is in use on this server: change globe_proxy's range in compose.yaml"
  exit 1
fi
