# Puts the owner's Gemini key (2026-12-26) in the server's env files, in place of the old one, for every Gemini call: the text
# models, Gemini Live, Vibe and God's Eye View. Every setting that held the old key gets the new one. Restarts nothing: the
# containers read their files when they are next created (gemini-restart.sh). The key travels encrypted to the server's own
# key (secret-key.sh) and is never printed; the job checks it against its SHA-256, and keeps each file as it was next to it.
sealed=d2/0EbC5CP+rgR/0voKCKu6cbX6j7WgrqyCKPVKtnVcBav5R8zdt+3hsDStDar0dD1Zle93qnIIrJ/wK0StABd7ouN+5vxp717U1EWs8QPn8++0Ezq4rUhT0nBPJcSKrqJLxtRQZhs/qOsdUJC4qLTXtWmu2XZdpiIcNJp1wUpXBeNne4V4Rsx4Xpn9gvHAJxjzPOqmcX63b49yk/z1NQIPFFPQ/+1OhbyAybAn4evr2yZYUnNoG9ENejoml/PBpnF2mEVs/w6fb340PilkFyuU4badXb49lrnse6cpDsFrrGQdLl0YIc7uqVxtfPYyOUzFAVUclti/+UB8xRSwVjVvY0qIbdwrmXXAcVJv8t1DITOHuOOVY80AFuSV3HzIP+/cpRQOLxx0pUQNN/RGdmzDcQrSB4nZ8QBWslyPoQkRCVL1Bxej/jR8JnkCRaPAw95YjbQiWxevrRW3ObWDsviZXr/bgvyaciGdZfRfzOs+boPNZjwOmYjKsfREiP0cq
want=9598a2d9b0cf218d5083d9b872de0eef72751fbbb2a92d1bd4913360f46928fb
umask 077
key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
[ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "the key did not decrypt to the expected value"; exit 1; }
old=
for file in ren.env search.env; do
  for name in GEMINI_API_KEY GOOGLE_API_KEY; do
    value=$(sed -n "s/^$name=//p" "$file" | tail -n 1)
    [ -z "$value" ] || echo "$file: $name is set"
    [ -n "$old" ] || old=$value
  done
done
[ -n "$old" ] || { echo "no Gemini key is set in ren.env or search.env"; exit 1; }
[ "$old" != "$key" ] || { echo "the new key is already in place"; exit 0; }
echo "== what Google lists for each key (free): only the old one <, only the new one >"
models() {
  printf 'x-goog-api-key: %s\n' "$1" | curl -s -m 30 -H @- 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000' | grep -o '"name": "models/[^"]*"' | sort
}
before=$(models "$old" || true)
after=$(models "$key" || true)
echo "models: old key $(echo "$before" | grep -c . || true), new key $(echo "$after" | grep -c . || true)"
{ echo "$before" | sed 's/^/< /'; echo "$after" | sed 's/^/> /'; } | sort -k2 | uniq -u -f1
echo "== the settings that held the old key"
for file in *.env; do
  grep -qF "=$old" "$file" || continue
  cp -p "$file" "$file.before-gemini-$(date -u +%Y%m%dT%H%M%SZ)"
  OLD="$old" KEY="$key" awk '{ at = index($0, "="); if (at && substr($0, at + 1) == ENVIRON["OLD"]) print substr($0, 1, at) ENVIRON["KEY"]; else print }' \
    "$file" > "$file.new"
  chmod --reference="$file" "$file.new" && chown --reference="$file" "$file.new" && mv "$file.new" "$file"
  KEY="$key" awk -v file="$file" '{ at = index($0, "="); if (at && substr($0, at + 1) == ENVIRON["KEY"]) print file ": " substr($0, 1, at - 1) }' "$file"
done
echo "== Google settings in the env files with another key (names only)"
KEY="$key" awk '/^(GEMINI|GOOGLE)[A-Z_]*=/ { at = index($0, "="); if (substr($0, at + 1) != ENVIRON["KEY"]) print FILENAME ": " substr($0, 1, at - 1) }' *.env
