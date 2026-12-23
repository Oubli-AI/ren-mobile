# Deploys a change to Oubli desktop's screens alone: starts the server's Oubli window on this commit's image, with Oubli,
# its agents and its calls running on untouched. Needs build.sh's image, and Oubli's image as it already runs.
api=$(grep -o 'ren-api:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml")
[ "$(docker inspect -f '{{.Config.Image}}' emrys-ren-1)" = "$api" ] || { echo "Oubli runs another image than $api: use swap-stop and swap-start"; exit 1; }
docker image inspect "$(grep -o 'ren-browser:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml")" > /dev/null || { echo "no image: run build first"; exit 1; }
# The running image stays on the server to go back to, as in swap-stop.sh.
old=$(docker inspect -f '{{.Config.Image}}' emrys-browser-1)
docker create --name "kept-$(echo "$old" | tr ':' '-')" "$old" > /dev/null 2>&1 || true
cp "$REPO/deploy/vm/compose.yaml" compose.yaml
cp "$REPO/deploy/vm/browser/Dockerfile" browser/Dockerfile
docker compose up -d --no-build --no-deps browser
sleep 60
docker compose ps -a
docker logs --since 2m emrys-browser-1 2>&1 | tail -n 40
