# Builds Oubli's image at the commit deploy/vm/ren/Dockerfile pins, tagged as compose.yaml names it, beside the running
# one (nothing that runs changes). The build context is that Dockerfile and the server's copy of electron-playwright-mcp.
commit=$(sed -n 's/^ARG REN_COMMIT=//p' "$REPO/deploy/vm/ren/Dockerfile")
tag=$(grep -o 'ren-api:[0-9a-f]*' "$REPO/deploy/vm/compose.yaml")
[ "$tag" = "ren-api:$(echo "$commit" | cut -c1-7)" ] || { echo "compose.yaml's $tag is not $commit"; exit 1; }
context=/opt/oubli-deploy/build-ren
rm -rf "$context" && install -d "$context"
cp "$REPO/deploy/vm/ren/Dockerfile" "$context/" && cp -a ren/electron-playwright-mcp "$context/"
docker build --progress=plain -t "$tag" "$context"
docker images "$tag"
