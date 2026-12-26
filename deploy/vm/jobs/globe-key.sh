# Puts one of the owner's keys for God's Eye View in its env file (compose.yaml's globe.env), under the name its
# .env.example gives it: here Mapillary's client token (owner, 2026-12-26), for the Street Level layer's Mapillary photos.
# Restarts nothing: the globe reads the file when its container is next created. The key travels encrypted to the
# server's own key (secret-key.sh) and is never printed; the job checks it against its SHA-256.
name=MAPILLARY_CLIENT_TOKEN
sealed=Py28Kb/OsAbLhX82OjGfYWkCgcUHRG7HJzmMi5k0vSMCDYW0WUKdv2AkLAbR3Px9CdAVm62ryTVwy5KLXrpqVdEcDYFxDVDvcHSEybXo8q05D3NvzW5i8Ouk4tfGWEvCbBm57RA+X+fEB5VLR+60nS2iUtuFERMVa0T4YRzYEHXf/HwF3gvMZF1aRNxfxXDfBocoV9rjl2r9XawPn16NXVcQbqkQEs9V7x0E3pZst5uUJoPnIjZuZ2UUsd3uhKGETBwBEndhnjOkAeG41LsNFdgKEIbg+Y9Bh3mUmptkW3TXFDNNdnYSQ0B4Yok5Jo0SVrx/r/dvNrJCO2/CEEMSO5GFA+LhmIL7t03wh7+UuzP8mew7y/U1gbbJxjOGa9d7YntOwDCnzsSun3IAk+Rb2V4Y2qkDib4x7LX+6R60wFEUleWdniTXysVhA861bpDmudiPirQrt0aAYYDPaaChahT0P1YEAzvW11Jd+5PWtULbXVFvSKw9f1Q3HTDU3e56
want=258d17f72ad8dde1fe2f8d23298c925f05412191cf16e1fec12acb78e814eb88
key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
[ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "key did not decrypt to the expected value"; exit 1; }
touch globe.env && chmod 600 globe.env
grep -v "^$name=" globe.env > globe.env.new || true
printf '%s=%s\n' "$name" "$key" >> globe.env.new
chmod 600 globe.env.new && mv globe.env.new globe.env
echo "globe.env: $(cut -d= -f1 globe.env | tr '\n' ' ')"
