# Deploy, step 2 of 2: starts Oubli and its browser on the images compose.yaml names. Only these two: the hub's running
# container is on an older image than its tag, so a plain `up` would replace it too.
docker compose up -d --no-build ren browser
sleep 60
docker compose ps -a
docker logs --since 2m emrys-ren-1 2>&1 | tail -n 60
