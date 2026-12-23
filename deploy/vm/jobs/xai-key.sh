# Puts Tim's xAI key (2026-12-23) in Oubli's env file and restarts Oubli and its browser on it. The key travels encrypted
# to the server's own key (secret-key.sh) and is never printed; the job checks it against its SHA-256.
sealed=EYKIU3AR64RKMzqjFFZLBgWJlGM7rxGhbEdshBlpXfNgk3TSse/JTRMeZlHnSy+NtP/wxuaF5CBxULgHhO5nns/r2iUf/DnTEbooYFasl0SxClTlzUXDgS+xp6rK/kXEix4W8cSpbipH/fiKSegFM+LgJ8cyxJm5VRlA+aUBqcwm7yC4M5UMvLTw8p/KKCrcojXq1cuFFE9oMw5PQrqlm+oOZtpj5oj6W5Y2ugggLPSEJJpr2W9AJNQuiz5obkmWzThkj9Y1qvCI7j0rUcFL83Zt2SJ7p/7ZwZspJvl3zNdtrg3YaFTAJtraPDl4xsavYcsfYcWM2PUNRRp6YPan7ESOkQ3/ycqP0cQx7RNcGVNdtpxpHC5GEH+xlALM1JSoj3uaxlvXZpNcykEr0iPJZXN4GA89J0PYRSXqvuEw3NnpO1e6I3X67uWi44uMjcAeidBp9TwTcCi+Wz69E2bfC4k6WAflRYgMmggJ5QF5qjlnFRnD/nTbCjL8VVIQW3Pd
want=94c1d24ec8aa91f29bec3eefb7a480eecadc1ed910570ccc2af9a68b402b98b1
key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
[ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "key did not decrypt to the expected value"; exit 1; }
file=$(grep -l '^XAI_API_KEY=' ren.env search.env 2> /dev/null | head -n 1 || true)
[ -n "$file" ] || file=ren.env
cp -p "$file" "$file.before-xai-$(date -u +%Y%m%dT%H%M%SZ)"
grep -v '^XAI_API_KEY=' "$file" > "$file.new" || true
printf 'XAI_API_KEY=%s\n' "$key" >> "$file.new"
chmod --reference="$file" "$file.new" && chown --reference="$file" "$file.new" && mv "$file.new" "$file"
echo "XAI_API_KEY set in $file"
# Oubli reads its env file when its container is created; the browser shares Oubli's network, so it is recreated with it.
docker compose up -d --no-build --no-deps --force-recreate ren browser
sleep 30
docker compose ps ren browser
docker compose exec -T ren python -c 'import hashlib, os, urllib.request
key = os.environ["XAI_API_KEY"]
print("key in Oubli matches:", hashlib.sha256(key.encode()).hexdigest() == "'"$want"'")
request = urllib.request.Request("https://api.x.ai/v1/api-key", headers={"Authorization": "Bearer " + key})
print("xAI api-key lookup:", urllib.request.urlopen(request).status)'
