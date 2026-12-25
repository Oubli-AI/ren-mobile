# Builds Oubli's, its browser's and God's Eye View's images as this commit's compose.yaml names them, from its
# Dockerfiles, beside the running ones (nothing that runs changes), skipping a tag the server already has, and pulls the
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
echo "== globe"
tag=$(grep -o "oubli-globe:[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain -t "$tag" "$REPO/deploy/vm/globe"
echo "== quickwit"
docker pull "$(sed -n 's/^ *image: \(quickwit\/quickwit@sha256:[0-9a-f]*\)$/\1/p' "$REPO/deploy/vm/compose.yaml")"
echo "== crawl4ai"
docker pull "$(sed -n 's/^ *image: \(unclecode\/crawl4ai:[^ ]*\)$/\1/p' "$REPO/deploy/vm/compose.yaml")"
# Its token, made once, on this server only.
[ -s crawl4ai.env ] || (umask 077; echo "CRAWL4AI_API_TOKEN=$(openssl rand -hex 32)" > crawl4ai.env)
# The search engine's password for Oubli on the owner's Mac, made the same way; Caddy reads only its hash.
[ -s quickwit.env ] || (umask 077; echo "QUICKWIT_PASSWORD=$(openssl rand -hex 32)" > quickwit.env)
[ -s conf/quickwit-users ] || echo "oubli $(sed -n 's/^QUICKWIT_PASSWORD=//p' quickwit.env | docker compose exec -T caddy caddy hash-password)" > conf/quickwit-users
docker image ls --format '{{.Repository}}:{{.Tag}} {{.CreatedSince}}' | grep -E '^(ren-(api|browser|python-sandbox)|oubli-globe):'
