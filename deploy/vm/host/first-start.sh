#!/bin/sh
# Oubli's server, first start: the machine's startup script (google-machine.sh) runs this as root until it has worked
# once (docs.cloud.google.com/compute/docs/instances/startup-scripts/linux). Docker comes from Docker's own packages
# (docs.docker.com/engine/install), /opt/emrys gets Caddy alone, and the deploy hook goes in (deploy-hook.sh). Oubli
# itself comes through deploy/vm/jobs.
set -eu
host=$(cd "$(dirname "$0")" && pwd)
. /etc/os-release
export DEBIAN_FRONTEND=noninteractive
apt() { apt-get -q -o DPkg::Lock::Timeout=600 "$@"; }

install -D -m 644 "$host/daemon.json" /etc/docker/daemon.json
install -D -m 644 "$host/journald.conf" /etc/systemd/journald.conf.d/oubli.conf
systemctl restart systemd-journald
install -m 0755 -d /etc/apt/keyrings
curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.sources <<SOURCES
Types: deb
URIs: https://download.docker.com/linux/$ID
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
SOURCES
until apt update; do sleep 10; done
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin rsync

# The machine's own address, from Google's metadata server, makes its first name; Caddy starts with the jobs' site alone.
address=$(curl -fsS -H 'Metadata-Flavor: Google' \
  http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)
mkdir -p /opt/emrys/conf
cd /opt/emrys
cp "$host/../compose.yaml" compose.yaml
echo "REN_HOST=$(echo "$address" | tr . -).sslip.io" > .env
(umask 077 && : > computer.env)
sed -n '/^# Server jobs/,/^}/p' "$host/../Caddyfile" > conf/Caddyfile
docker compose up -d --no-deps caddy
sh "$host/deploy-hook.sh"
touch /etc/oubli-deploy/first-start-done
