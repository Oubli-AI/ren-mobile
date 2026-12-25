# Read only: how many searches Oubli answered per hour, by address and answer, from the host's journal and the backups' logs.
# What was searched for is left out. Reads no storage and calls no model.
{ journalctl CONTAINER_NAME=emrys-ren-1 -o short-iso --utc --no-pager 2>/dev/null
  cat /opt/emrys/backup-20261224T070749Z-deploy/ren.log; } \
  | { grep -aE '"(GET|POST) /(search|deep-research/runs|chat)[^ ]* HTTP' || true; } \
  | sed -nE 's#^([0-9T-]{13}).*"(GET|POST) (/[^ ?"]*)[^"]*" ([0-9]{3}).*#\1 \2 \3 \4#p' \
  | sed -E 's#/(dr|agent)-[0-9a-f-]+#/ID#' | sort | uniq -c
