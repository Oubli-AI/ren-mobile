# Rollback of 2026-12-22, step 2 of 2: starts Oubli on the image compose.yaml names and recreates its browser.
docker compose up -d --no-build ren browser
sleep 60
docker compose ps -a ren browser
docker logs --since 2m emrys-ren-1 2>&1 | tail -n 60
