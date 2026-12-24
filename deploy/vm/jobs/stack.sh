# Read only: where Oubli's main process (ren) is, in its own code: py-spy's stack of every thread, read twelve times over a
# minute, with its memory and processor each time. py-spy reads the process without changing it
# (https://github.com/benfred/py-spy#how-does-py-spy-work); it runs from uv's cache inside the container, and `--privileged`
# is this one command's right to read another process. Prints function names and lines only: no values, messages or tokens.
docker version --format 'Docker {{.Server.Version}}'
pid=$(docker exec emrys-ren-1 sh -c 'for p in /proc/[0-9]*; do awk -v p="${p#/proc/}" "/^VmRSS/ { print \$2, p }" "$p/status" 2>/dev/null; done; true' | sort -rn | awk 'NR == 1 { print $2 }')
echo "main process in the container: $pid"
docker exec -u root --privileged emrys-ren-1 sh -c 'command -v uvx; uvx py-spy --version' 2>&1 | tail -n 2
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  echo "== $(date -u +%T) $(docker exec emrys-ren-1 awk '/^VmRSS/ { printf "%d MB", $2 / 1024 }' "/proc/$pid/status") $(docker top emrys-ren-1 -o pid,pcpu,args | sort -k2 -rn | awk 'NR == 1 { print $2 "%" }')"
  docker exec -u root --privileged emrys-ren-1 uvx py-spy dump --pid "$pid" 2>&1 \
    | awk '/^Thread/ { show = /MainThread/ || /active/ } show' | head -n 70
  sleep 3
done
