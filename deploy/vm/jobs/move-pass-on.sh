# The move, on the old server, once Oubli answers on the new one: nginx takes this server's web ports and passes every connection
# on (move-open.sh made it ready). Only old.<REN_HOST>, this server's own jobs, stays with its Caddy.
docker compose -f compose.yaml -f passed-on.yaml up -d --no-build --no-deps caddy
docker start emrys-passed-on
sleep 5
docker logs emrys-passed-on 2>&1 | tail -n 5
