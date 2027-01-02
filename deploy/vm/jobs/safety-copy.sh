# Locks a copy of this server away for the first time (host/safety-copy.sh) and proves that it comes back. The copy's password
# travels encrypted to the server's own key (secret-key.sh) and is never printed; the job checks it against its SHA-256.
renice -n 19 -p $$ > /dev/null && ionice -c 3 -p $$
if [ ! -s restic.env ]; then
  sealed=gsDGCLcXgNneg9k4xpqdRxIgC1/IM0PpSxSVGS9/nIaytVfUhYaZ9TrEEKv9LbC/hJMIHx0FpvBUzJVFAzqsuD3aEqfvnfkPJPz8imb+aH/Rkm4sYPF5B9tFYDrTCjHpuBsJIOp8O9kcphdavmw7ZUn/dU6SgmiVBiBvA8/S1wlR1ClecCTQW6dQOM7nyFRt8cg8PXKoAcyACkGGdPUA8lNnzAb/D7R/Lx53zGyQ2qy5sITD2u0JQ2h4p05aY2sDVck94czaVUfUNL9cbdhbiQlDrvQDPaU4hEjyFDuzRvi9GW4aI9fAXA6O07RqLr4IV4oATGA5ajldMT/03I/migmVF/u5nfbv8+syDanLejJ/BRbgDY8JrcsQeJz+/wKlSZLP7aTbpa66sltCRGBML4dEwUJOHCsN8ylY2OXdJ8pQzuNE7/Ldf0zgz0kQtPCwqKttYtAWl/wOoANoGtA+aa5MAXxIMVj8fWrs672hOP7SBHNhlKtvxnrZEZqxGOpN
  want=8b9156d59d6d1cfd88412048855089e6b2827d756b331eb344976b21083ac1da
  key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
  [ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "password did not decrypt to the expected value"; exit 1; }
  (umask 077 && printf 'RESTIC_PASSWORD=%s\n' "$key" > restic.env)
fi
install -m 755 "$REPO/deploy/vm/host/safety-copy.sh" safety-copy.sh
./safety-copy.sh out
du -sh safety-copy
./safety-copy.sh prove
