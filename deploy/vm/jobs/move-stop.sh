# The move: stops Oubli and everything else that writes here, and its daily jobs. Caddy stays, for this server's jobs. On the
# old server at the switch; on the new one before going back (move-back.sh).
for timer in bucket-cleanup safety-copy; do systemctl disable --now $timer.timer || true; done
oubli="docker compose --profile rooms --profile load"
$oubli stop $($oubli config --services | grep -vx caddy)
$oubli ps -a
