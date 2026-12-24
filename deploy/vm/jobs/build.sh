# Builds Oubli's, its browser's, its hub's and God's Eye View's images as this commit's compose.yaml names them, from its
# Dockerfiles, beside the running ones (nothing that runs changes), skipping a tag the server already has, and pulls the
# search engine's pinned image. Oubli's and its browser's take Oubli's code, electron-playwright-mcp included, from
# GitHub.
for service in ren browser; do
  tag=$(grep -o "ren-$( [ $service = ren ] && echo api || echo browser ):[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
  echo "== $service as $tag"
  docker image inspect "$tag" > /dev/null 2>&1 && { echo "already here"; continue; }
  args=""
  [ $service = browser ] && args="--build-arg VITE_SUPABASE_URL=$(sed -n 's/^SUPABASE_URL=//p' .env) --build-arg VITE_SUPABASE_ANON_KEY=$(sed -n 's/^SUPABASE_ANON_KEY=//p' .env)"
  docker build --progress=plain $args -t "$tag" "$REPO/deploy/vm/$service"
done
echo "== hub"
tag=$(grep -o "ren-hub:[0-9a-z.-]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain -t "$tag" "$REPO/deploy/vm/hub"
echo "== globe"
tag=$(grep -o "oubli-globe:[0-9a-f]*" "$REPO/deploy/vm/compose.yaml")
docker image inspect "$tag" > /dev/null 2>&1 && echo "already here" || docker build --progress=plain -t "$tag" "$REPO/deploy/vm/globe"
echo "== quickwit"
docker pull "$(sed -n 's/^ *image: \(quickwit\/quickwit@sha256:[0-9a-f]*\)$/\1/p' "$REPO/deploy/vm/compose.yaml")"
docker image ls --format '{{.Repository}}:{{.Tag}} {{.CreatedSince}}' | grep -E '^(ren-(api|browser|hub)|oubli-globe):'
