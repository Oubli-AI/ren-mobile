# The move, first on the new server: shows what Google gave it, gives it Docker's settings (host/daemon.json) and 4 GB of swap (Red
# Hat's least for 8 to 64 GB of memory: docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/managing_storage_devices,
# "Getting started with swap"), and makes the key it reads the old server with. Prints the key's public half, for move-open.sh,
# and the old server's own key as seen from here, to compare with the one move-open.sh prints.
. /etc/os-release && echo "$PRETTY_NAME, $(uname -r), $(nproc) processors"
for fact in attributes/oubli-payer scheduling/automatic-restart scheduling/on-host-maintenance scheduling/preemptible \
  service-accounts/ network-interfaces/0/mtu; do
  echo "$fact: $(curl -sS -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/$fact")"
done
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
free -h && df -h /
if ! cmp -s "$REPO/deploy/vm/host/daemon.json" /etc/docker/daemon.json; then
  install -m 644 "$REPO/deploy/vm/host/daemon.json" /etc/docker/daemon.json
  # A network keeps the settings it was made with, so Caddy's are made again.
  docker compose down && systemctl restart docker && docker compose up -d --no-deps caddy
fi
[ -f /root/.ssh/oubli-move ] || { install -d -m 700 /root/.ssh && ssh-keygen -q -t ed25519 -N '' -C oubli-move -f /root/.ssh/oubli-move; }
ssh-keyscan -t ed25519 216-225-199-26.sslip.io > /root/.ssh/known_hosts
cat /root/.ssh/known_hosts /root/.ssh/oubli-move.pub
