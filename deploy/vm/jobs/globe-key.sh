# Puts the owner's keys for God's Eye View in its env file (compose.yaml's globe.env), under the names its .env.example
# gives them (owner, 2026-12-26): Mapillary's client token for the Street Level layer's Mapillary photos, NASA FIRMS's
# map key for the Active Fires layer, OpenAQ's key for air quality, and
# Google's Maps Demo Key as the server-side key only: it opens Places, not 3D tiles or Street View. One line each: name, the key encrypted to the server's own key (secret-key.sh),
# its SHA-256. Restarts nothing: the globe reads the file when its container is next created. Never printed.
keys="MAPILLARY_CLIENT_TOKEN Py28Kb/OsAbLhX82OjGfYWkCgcUHRG7HJzmMi5k0vSMCDYW0WUKdv2AkLAbR3Px9CdAVm62ryTVwy5KLXrpqVdEcDYFxDVDvcHSEybXo8q05D3NvzW5i8Ouk4tfGWEvCbBm57RA+X+fEB5VLR+60nS2iUtuFERMVa0T4YRzYEHXf/HwF3gvMZF1aRNxfxXDfBocoV9rjl2r9XawPn16NXVcQbqkQEs9V7x0E3pZst5uUJoPnIjZuZ2UUsd3uhKGETBwBEndhnjOkAeG41LsNFdgKEIbg+Y9Bh3mUmptkW3TXFDNNdnYSQ0B4Yok5Jo0SVrx/r/dvNrJCO2/CEEMSO5GFA+LhmIL7t03wh7+UuzP8mew7y/U1gbbJxjOGa9d7YntOwDCnzsSun3IAk+Rb2V4Y2qkDib4x7LX+6R60wFEUleWdniTXysVhA861bpDmudiPirQrt0aAYYDPaaChahT0P1YEAzvW11Jd+5PWtULbXVFvSKw9f1Q3HTDU3e56 258d17f72ad8dde1fe2f8d23298c925f05412191cf16e1fec12acb78e814eb88
FIRMS_MAP_KEY h7yEYbXouYM9C4uDZDh5AX587dEccfHZb7Y351FQHvD1yFhh5V26CR1+ZTCsnJs9KdkxgRt+gEnHc45rEDuxeWHM7vutUtZYXhzz+xVGhmwdDcMbZHdpqTRUR9C6JvqnDG2jvT0OXiIigJ3Zf8ZgqQPgI4nQvXs4NNEgv9NRDF6zygtuci483q6Nx5QxCE+9FxhuBHufMV9/IScDZsrHlnTmdu4ROXwI3F6qFJ+5ke9zJ7uEum0L5oNQFbuAHsFymsD295k0tdGHtU7SYrW2RKtV324rzexhXTR3ugthVT72YXv7IsF0lFkEyZqELv1Wblz+V5I/QMvJPtktAC70b9g/j7yjUslFQ1QUG+eG1In+3qoV6mdB/kZOva16lPfK5kkY2kn3JLpk5e6wcKGJXMOIQoDDqNWVBDo3s90sPD1QJR+V4vaCja5cMNxexbPbLDvOqoiOL7ZlkaYYdy+6CpmnHspo2lw/MEh3UaRuQ2K/AFmxxr3BeIXXLk1BUcwj 09085df982a8ad0f9f163a079fffa51212730371b8a4003bf39ee60f83198b21
OPENAQ_API_KEY l/xWmMcQHlZOAe92nkLLhZcME+dyqwVYSyTCzzASpH/Vi0eqQOPq56dRckbjnDrE49nX+oOT+N/qe9lDLRMCW5bsLPMAp9aoW8Ex3ZAQl/jfFglbtRb2IgadFVhptexEHWODsGtsNtujKRnzi7sZ5EV5OanW14iIQ7pDXkXSaUnDFYd84jk7Y5OAQEbEoAvAhHO9ibGfNS6p78P4MEDCUydcZ2d7ZoYj0eF6g/9cC+NbYdwwmzqqMIb8copXctQg8m+UWaUfuMkqXfoNI/1t8VRO9XoM2xpUmOaXPHvtpKvhaH19v2bMBF0zo0mn1W8MCHgF9cZGTRGcdr3C9s2el2/VcLWnlF7OPSmetuBSOZbnJ0ZR607JW66NXhXM2vf4ElxVO8bdQ0Zgf2UDYQdYnDGJSQB8pENqMMhkFItnrEab+8vAbfG4wSseC8YhTzuxfIezAxMMWcSl2TKBK79xGBWhI2g7fqTo/B7JxfBasGBuepNK9ogK1dIWkRUqt4cE 23d30b61f12de5d678bf4ad0ba387bb976661d789650c9d4d349993f175ce544
GOOGLE_MAPS_SERVER_API_KEY hhdHbsAXFhcxYOsF40cgvu1UuDiK5QoJTxc9aMwU16ylxA/ehbOYhTdLn1XsMlWYUKJj3Ar7MxqwnC9XgsZ5EchT1aCuPWoA4bjGUALZqblex/8kQ9kLcF235kw3ezr/XJ5FDqwPtoIG9ao7Ug4/5hLkiaxfhDAFa4kFPl/FOz/lTv9AzTpXV2N/2mV3fNjzcrF2XLuOl4uc8BySTjvTG0yF/7gF9jsBgakHtXGKUD9Btl+Hu5LBb+8KbiT+OcKCeA8LoJNGeEhEIW+9n/rpAfpPbPZGuqM5MOX8KBWCf5ViibM4Iit1yolqndaD/gakMkHwmHVNlD3hur9oazB5EA4Y+IMsPzgKKAFyHdAhP8+iWuXoCKKKWGzIFQ9tAxRFWlfQV/KNyDzdfwNGKym7yhPOWNozCnDGaJN8xLb+EFa6QW2pQAU6nZO1Ea0OmWdkCCA5carIDMhoxs/5hYjGdxl0UTrgysWjiY2RPoJaAjLvdxvz46AdH49vSkwHUZoU 79544232df31287545324b01f185ad9dcecca8d7767e44fe9fe1aab021f16337"
touch globe.env && chmod 600 globe.env
cp globe.env globe.env.new
while read -r name sealed want; do
  key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
  [ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "$name did not decrypt to the expected value"; rm -f globe.env.new; exit 1; }
  grep -v "^$name=" globe.env.new > globe.env.next || true
  printf '%s=%s\n' "$name" "$key" >> globe.env.next
  mv globe.env.next globe.env.new
done <<< "$keys"
chmod 600 globe.env.new && mv globe.env.new globe.env
echo "globe.env: $(cut -d= -f1 globe.env | tr '\n' ' ')"
