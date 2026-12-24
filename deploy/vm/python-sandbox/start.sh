# The host key and Oubli's login key are made once, on the python_sandbox_ssh volume, so a new container keeps the host
# key Oubli trusts (SshSandbox's StrictHostKeyChecking=accept-new). Oubli mounts only its key's folder, `client`.
set -eu
keys=/etc/ssh/sandbox
install -d -m 755 "$keys/client"
[ -f "$keys/ssh_host_ed25519_key" ] || ssh-keygen -q -t ed25519 -N '' -f "$keys/ssh_host_ed25519_key"
[ -f "$keys/client/id_ed25519" ] || ssh-keygen -q -t ed25519 -N '' -C oubli -f "$keys/client/id_ed25519"
chown ren:ren "$keys/client/id_ed25519"
install -d -o ren -g ren -m 700 /home/ren/.ssh
install -o ren -g ren -m 600 "$keys/client/id_ed25519.pub" /home/ren/.ssh/authorized_keys
# Code here starts no connection of its own: only the answers to Oubli's SSH leave.
iptables -A OUTPUT ! -o lo -m conntrack --ctstate NEW -j DROP
install -d /run/sshd
exec /usr/sbin/sshd -D -e
