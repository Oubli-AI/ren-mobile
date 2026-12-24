# Puts Tim's LiveKit and Deepgram keys (2026-12-24) in Oubli's env file, for Squad's podcast and live rooms. They travel
# encrypted to the server's own key (secret-key.sh) and are never printed; the job checks them against their SHA-256.
# Oubli and its rooms read them when their containers are next created (swap-stop, then swap-start).
sealed=Q8aeNqufdqacGswTPm1VPO4adft0+bBVASuxS+4SDg6/zkzrXLmZfGrae9TVNQsqytZ7lWPvBWBLHvWAm//1rt6Vp+KJakWg02HHDFa9HrV8waqHjmcmiZEcbVFlX6EBPzcLITomRlt11vmndOGNeRRCCRvDcfSbnPVzHVm9+K1V+tJjSZC643MX9HLYRzd5WHF+cw6its3LhsEtdApuGogObkz04hI3ni1DAoM20nqteZ2RaIRN91zVPi1iUQf2++H4OxuZL08Dhs6NzY0Ip63a+HRi55RTiAGVqGFxQogJa/RUTGtoQOQA1i31doByriY9gQlNYVuSR9udPYQYcFx4UE/r3QfMHKtsHIVMfZPgcTIAcciA0HMMMuoUJgr9+LX+360rurFrHsf0FbBKEuzqYRUYHrvvIB+9MJutQjma0CCoD3u1WKp46Ibni027rmISLlLInkSYvWwZoNH98vnaccI/7dpg7JiaXbk5M+iKaGGkNJz/ggyvREhY4+88
want=af3a8468142f0bcabb6ab525bebd6a2e480e60a3f101e08fd55e5fee4158421d
umask 077
new=$(mktemp)
trap 'rm -f "$new"' EXIT
echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 > "$new"
[ "$(sha256sum < "$new" | cut -c1-64)" = "$want" ] || { echo "the keys did not decrypt to the expected value"; exit 1; }
names=$(cut -d= -f1 "$new" | paste -sd'|')
cp -p ren.env "ren.env.before-rooms-$(date -u +%Y%m%dT%H%M%SZ)"
{ grep -vE "^($names)=" ren.env || true; cat "$new"; } > ren.env.new
chmod --reference=ren.env ren.env.new && chown --reference=ren.env ren.env.new && mv ren.env.new ren.env
for name in $(cut -d= -f1 "$new"); do echo "$name: set $(grep -c "^$name=" ren.env) time(s) in ren.env"; done
