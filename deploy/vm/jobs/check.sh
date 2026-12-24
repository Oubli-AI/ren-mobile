# Read only: Oubli's state after a deploy: containers, images, its errors since it started, and the hub's attached sides.
docker compose ps -a
docker inspect --format '{{.Name}} {{.Config.Image}} started={{.State.StartedAt}} restarts={{.RestartCount}}' emrys-ren-1 emrys-browser-1
echo "== errors in Oubli's log"
docker logs emrys-ren-1 2>&1 | grep -E "Traceback|KeyError|ERROR|Error:" | tail -n 40 || echo none
echo "== last lines"
docker logs emrys-ren-1 2>&1 | tail -n 20
echo "== search engine's loader"
docker compose --profile load logs --tail 5 quickwit-load
df -h / | tail -n 1
