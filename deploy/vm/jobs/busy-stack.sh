# Read only: what Oubli's process is busy with. py-spy (github.com/benfred/py-spy) samples it for 20 seconds from a helper
# container on Oubli's own image, without stopping it, and prints the code that held Python's lock most, then every thread
# as it stands.
spy() {
  docker run --rm --user 0 --pid container:emrys-ren-1 --cap-add SYS_PTRACE --entrypoint uvx \
    "$(docker inspect --format '{{.Config.Image}}' emrys-ren-1)" py-spy "$@"
}
docker top emrys-ren-1 -eo pid,pcpu,time,args | cut -c 1-200
docker logs --since 10m emrys-ren-1 2>&1 | tail -n 60 | cut -c 1-300
echo "== most of 20 seconds"
spy record --pid 1 --duration 20 --gil --nonblocking --format raw --output /dev/stdout | awk '{n = $NF; $NF = ""; print n, $0}' \
  | sort -rn | head -n 15 | cut -c 1-2500
echo "== threads now"
spy dump --pid 1 --nonblocking | head -n 150
