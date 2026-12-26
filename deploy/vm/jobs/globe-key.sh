# Puts the owner's keys for God's Eye View in its env file (compose.yaml's globe.env), under the names its .env.example
# gives them (owner, 2026-12-26): Mapillary's client token for the Street Level layer's Mapillary photos, NASA FIRMS's
# map key for the Active Fires layer, OpenAQ's key for air quality, TomTom's key for live traffic, World News API's key for
# Local news (its terms allow the one-hour cache only with their written permission), and
# Google's Maps key for 3D cities, Street View, place search and geocoding (its one shared key; the server-side calls
# fall back to it). The Maps Demo Key it replaces is taken out. One line each: name, the key encrypted to the server's own key (secret-key.sh),
# its SHA-256. Restarts nothing: the globe reads the file when its container is next created. Never printed.
keys="MAPILLARY_CLIENT_TOKEN Py28Kb/OsAbLhX82OjGfYWkCgcUHRG7HJzmMi5k0vSMCDYW0WUKdv2AkLAbR3Px9CdAVm62ryTVwy5KLXrpqVdEcDYFxDVDvcHSEybXo8q05D3NvzW5i8Ouk4tfGWEvCbBm57RA+X+fEB5VLR+60nS2iUtuFERMVa0T4YRzYEHXf/HwF3gvMZF1aRNxfxXDfBocoV9rjl2r9XawPn16NXVcQbqkQEs9V7x0E3pZst5uUJoPnIjZuZ2UUsd3uhKGETBwBEndhnjOkAeG41LsNFdgKEIbg+Y9Bh3mUmptkW3TXFDNNdnYSQ0B4Yok5Jo0SVrx/r/dvNrJCO2/CEEMSO5GFA+LhmIL7t03wh7+UuzP8mew7y/U1gbbJxjOGa9d7YntOwDCnzsSun3IAk+Rb2V4Y2qkDib4x7LX+6R60wFEUleWdniTXysVhA861bpDmudiPirQrt0aAYYDPaaChahT0P1YEAzvW11Jd+5PWtULbXVFvSKw9f1Q3HTDU3e56 258d17f72ad8dde1fe2f8d23298c925f05412191cf16e1fec12acb78e814eb88
FIRMS_MAP_KEY h7yEYbXouYM9C4uDZDh5AX587dEccfHZb7Y351FQHvD1yFhh5V26CR1+ZTCsnJs9KdkxgRt+gEnHc45rEDuxeWHM7vutUtZYXhzz+xVGhmwdDcMbZHdpqTRUR9C6JvqnDG2jvT0OXiIigJ3Zf8ZgqQPgI4nQvXs4NNEgv9NRDF6zygtuci483q6Nx5QxCE+9FxhuBHufMV9/IScDZsrHlnTmdu4ROXwI3F6qFJ+5ke9zJ7uEum0L5oNQFbuAHsFymsD295k0tdGHtU7SYrW2RKtV324rzexhXTR3ugthVT72YXv7IsF0lFkEyZqELv1Wblz+V5I/QMvJPtktAC70b9g/j7yjUslFQ1QUG+eG1In+3qoV6mdB/kZOva16lPfK5kkY2kn3JLpk5e6wcKGJXMOIQoDDqNWVBDo3s90sPD1QJR+V4vaCja5cMNxexbPbLDvOqoiOL7ZlkaYYdy+6CpmnHspo2lw/MEh3UaRuQ2K/AFmxxr3BeIXXLk1BUcwj 09085df982a8ad0f9f163a079fffa51212730371b8a4003bf39ee60f83198b21
OPENAQ_API_KEY l/xWmMcQHlZOAe92nkLLhZcME+dyqwVYSyTCzzASpH/Vi0eqQOPq56dRckbjnDrE49nX+oOT+N/qe9lDLRMCW5bsLPMAp9aoW8Ex3ZAQl/jfFglbtRb2IgadFVhptexEHWODsGtsNtujKRnzi7sZ5EV5OanW14iIQ7pDXkXSaUnDFYd84jk7Y5OAQEbEoAvAhHO9ibGfNS6p78P4MEDCUydcZ2d7ZoYj0eF6g/9cC+NbYdwwmzqqMIb8copXctQg8m+UWaUfuMkqXfoNI/1t8VRO9XoM2xpUmOaXPHvtpKvhaH19v2bMBF0zo0mn1W8MCHgF9cZGTRGcdr3C9s2el2/VcLWnlF7OPSmetuBSOZbnJ0ZR607JW66NXhXM2vf4ElxVO8bdQ0Zgf2UDYQdYnDGJSQB8pENqMMhkFItnrEab+8vAbfG4wSseC8YhTzuxfIezAxMMWcSl2TKBK79xGBWhI2g7fqTo/B7JxfBasGBuepNK9ogK1dIWkRUqt4cE 23d30b61f12de5d678bf4ad0ba387bb976661d789650c9d4d349993f175ce544
GOOGLE_MAPS_API_KEY Pg+mfIKXDei98FdqZ1Ibn5ywdYFNhQGDQ+c2zazC7oYOtanLwSeTU3mdMkth8QMdwcNTdslR8H55JNZcx1ObeCTEWyI5JHrE0ZH5FwhvbKLkIBK4Sn7aH6P5R5CfYXFz6IzGlPO/6aYIr/vd26erQVNNegABmsbjgYwhGZRZPTcgnoj65S3KBc9eSwweE8YVPoVrlfOhxe+DHuBMOMPzwv+X07k5EvlWq5WkSMw3LeISikzZHLJLIWE7oJ95OMVgNJoaD2Lp5hegntOBbhG65LxDatSgcFlUjTzpXVZsKb9OFnRdFZQn77K6Za8OX7jQQNS6VF+khL6401AkLrzqESIdX+gQzEgMzWciFeJPTthm/wmHqsiUJQw0UCAu+/gw81tPPdQAYwWpOdP9c813e3KJPfUT4teDy4pEcwstWvSZW/1T80JLQFj41F2HF+bJUDDdZtHAEYXZRjXpMJtXflctLOND+fqob1CpoRZhzlMnWhwOmVQpHai+YeENj+Qq 4e61bb91b671258534fb7fc88ada03b3ab09d268efde660628f4e5e5ea150588
TOMTOM_API_KEY bVJalGx8yPK5+fMj/9AOjGYVQfR1oyaPdYbO06fR0iuQftHz4f00VXTyU/mVr0SA/UaE0+FMmV3SFsKRMyJ5kMJ4krcvSaxFwAXd27QJH5u8Xg072Wel9x7/BbCs+1eQIUKmi+9fcdJWZohkTYoLlWIsZdNjPVnUw7Xr8wvHjrR2b1krQYo12WGWLYF3kjG+FoCiAMwQqI30Q05Ws0f2WMHdWaZ32Vp9t41fS6Zqr0HZL2Is3/L3cFdGOoLiIg9e076xoT9yAhWy0x7ApGRvJgwdZf1SDEU4WH2vcS0RpG++FQI8DrLe65HUfdmDQyXd9fmqnDhJG5IiOEJgMNKxZcC3DFNdaq4xqX/qY+pljkFGpwhco0LqpYGvVcQO1fr2jQLXtZN557ZfkzG2ooSVIM0+ijw7gyojxjy//BvPxmyqzdDDPXLpVxS6QxcpnoFY10hTAPfElD70QxInIgKuBMtHkQabrV/HWlOtAi8ZgSqtoAmRIul6Z262ZCiAGDcZ 949ee9ef4371ecc14e4af846e30c2ba0ba3e18e40c8b08feec3b8e7112c3b0a8
WORLDNEWSAPI_KEY D7eUKF/JQqm4vyioMdmImJvXIqbE2mKxyy/s0kzxJc3P2IVaIi93V4fQ/YRSYO3xlRvjyCL70AGaoBw/hxR1pffvGy0Lsd+KAphpD8lyzJYq+3vF/E8kc6GTcwJAnCfxcoPqR6TBNiOZYorOitqfLDpftnHwJSnpZUJW5d846eX9Eug4odDYzxKAdsZGOCIzWXyrrkec5LjjrYaDS9VgJAUBx1mofLjve4lRGxgppdry1hUQe0qpB5SfdL8F1X6kMJOpbtzyzngLH3im7RKIOABumCZH1pMDW6mt9/B21hMNbvrTmN6hHY+HX6LXGbyOH2AvHV5OxIM3AHPG8UOAaW+o/4ZOil0zxhbWMuTr4ior/V4JU2XWxTGBPxaqIDPJTI6qzEmfKA6A3wc+cwoY9ebkG7Xq81jyH/otDLjwgrpDVMPLEhSvmVXbAV3BAa7oM88H0cw4qY7Moq7eKk24uoszFinGfLV2F6TO6KJ+QM80er1NR7uKQFJtJetqPMUW 7cc890cfdfe2f0a1bb830f5dd180e376b60cd170a6f55d8c178a10e2d498d81b"
touch globe.env && chmod 600 globe.env
grep -v '^GOOGLE_MAPS_SERVER_API_KEY=' globe.env > globe.env.new || true
while read -r name sealed want; do
  key=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
  [ "$(printf %s "$key" | sha256sum | cut -c1-64)" = "$want" ] || { echo "$name did not decrypt to the expected value"; rm -f globe.env.new; exit 1; }
  grep -v "^$name=" globe.env.new > globe.env.next || true
  printf '%s=%s\n' "$name" "$key" >> globe.env.next
  mv globe.env.next globe.env.new
done <<EOF
$keys
EOF
chmod 600 globe.env.new && mv globe.env.new globe.env
echo "globe.env: $(cut -d= -f1 globe.env | tr '\n' ' ')"
