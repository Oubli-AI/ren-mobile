# Read only: Oubli's log of the last 15 minutes with its times, without the chats' words, keys or the memory reads.
docker logs --since 15m --timestamps emrys-ren-1 2>&1 | grep -vE '"GET /(health|context|mcp)|paths-info|/mcp/ |lowlevel|streamable_http:(Received|Negotiated)|jwks|ListTools' \
  | sed -E 's/((token|code|state|secret|key)=)[^&" ]+/\1<hidden>/Ig; s/^([0-9-]+T)([0-9:.]{12})[0-9]*Z/\2/' | cut -c1-330 | tail -n 400
