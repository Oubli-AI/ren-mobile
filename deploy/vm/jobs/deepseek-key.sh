# Puts Tim's DeepSeek key (2026-12-25) in Oubli's env file and adds DeepSeek to the providers Oubli offers for chat
# (RON_CHAT_PROVIDERS). Restarts nothing: Oubli reads the file when its container is next created. The key travels
# encrypted to the server's own key (secret-key.sh) and is never printed; the job checks it against its SHA-256.
sealed=DRyDEf3JNoYKuh/zkgTFXcfS6l6qzCMjFFqkZnDWFRbd8bpaDicFbFaWNZXOy5+0TIy6e67AehaSUhDmSdMuAQ0AiNN7+yRD8uAlAWT4vRA7iikMh8m8YuGyJZysYBLR/yGJNCDvMIOk6S43RqP05IujHQ03HN/HhjRvHtqSURV1TRIvj6d01pk5y62Me34ZAroim+L8f7okaMxM7Ya6jh2gBZIn4bbXS4uqbcpfu1sKNnkOXeq5WsWV38xFtT3SCkJG+Nfo94pvD5XxlXwZElPm8YYX2fzK0fSM0kkvh0dg07R49qhbkHCTRkpCLPSLW05z9wJNtzjM0TNx7qNtvkMJcrPLSAz5lkz6hWgox0S5GivvOgIeZG1zRaUHW6qc0zTNe8FBCDQ/mfg//3pJaNYR11lCSbcKEbDgiLpmH64WdbjmKA0xWlZNLp4Wqnzvppk5zGIlgYFaKlD8Cus5wahEw4o9N5a9rYVUHZCb+jT2gYKiZBlCGQvBVRo4V4At
want=a0c0a501f4bedcfc30ca9d932de834c9bfd090550c63b196de99b3f71a45e9ac
key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
[ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "key did not decrypt to the expected value"; exit 1; }
file=$(grep -l '^RON_CHAT_PROVIDERS=' ren.env search.env 2> /dev/null | head -n 1 || true)
[ -n "$file" ] || file=ren.env
cp -p "$file" "$file.before-deepseek-$(date -u +%Y%m%dT%H%M%SZ)"
providers=$(sed -n 's/^RON_CHAT_PROVIDERS=//p' "$file" | tail -n 1)
# Unset means every provider, DeepSeek included; a list gets DeepSeek added once.
case ",$providers," in ,,|*,deepseek,*) ;; *) providers="$providers,deepseek" ;; esac
grep -v -e '^DEEPSEEK_API_KEY=' -e '^RON_CHAT_PROVIDERS=' "$file" > "$file.new" || true
[ -z "$providers" ] || printf 'RON_CHAT_PROVIDERS=%s\n' "$providers" >> "$file.new"
printf 'DEEPSEEK_API_KEY=%s\n' "$key" >> "$file.new"
chmod --reference="$file" "$file.new" && chown --reference="$file" "$file.new" && mv "$file.new" "$file"
echo "in $file: RON_CHAT_PROVIDERS=$providers, DEEPSEEK_API_KEY set"
grep -c '^DEEPSEEK_API_KEY=' ren.env search.env 2> /dev/null || true
