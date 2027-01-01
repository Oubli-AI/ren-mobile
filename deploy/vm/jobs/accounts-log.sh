# Read only: what Oubli's log says about the accounts' sign-ins since it started (agent/api/core/connections.py), the
# requests to their servers and the SDK's own notes, and why Netlify refuses a renewal, without any token.
docker logs emrys-ren-1 2>&1 | grep -E "mcp\.client\.auth|mcp\.netlify\.com|githubcopilot|mcp\.vercel|gitlab\.com|supabase\.(com|co)/(mcp|v1/oauth)|atlassian|OAuth(Flow|Token|Registration)Error" \
  | sed -E 's/((token|code|state|secret)=)[^&" ]+/\1<hidden>/Ig' | sort | uniq -c | sort -rn | head -n 40
docker exec -i emrys-ren-1 python - <<'PY'
import time
from agent.api.core.config import CONNECTIONS_DIR
from agent.api.core.connections import FileStorage

for path in sorted(CONNECTIONS_DIR.glob("*/*.json")):
    stored = FileStorage(path.parent.name, path.stem).read()
    print(path.parent.name[:8], path.stem, "changed", time.ctime(path.stat().st_mtime), "ends", stored.expires_at and time.ctime(stored.expires_at),
          "renewal kept", bool(stored.tokens and stored.tokens.refresh_token), "details", stored.oauth_metadata is not None)
PY
docker exec -i emrys-ren-1 python - <<'PY'
import asyncio

import httpx
from agent.api.core.config import CONNECTIONS_DIR
from agent.api.core.connections import oauth


async def main() -> None:
    for path in CONNECTIONS_DIR.glob("*/netlify.json"):
        sign_in = oauth(path.parent.name, "netlify")
        await sign_in._initialize()
        request = await sign_in._refresh_token()
        async with httpx.AsyncClient() as http:
            answer = await http.send(request)
        said = answer.json()
        print("netlify renewal:", answer.status_code, said.get("error"), said.get("error_description"), sorted(said))


asyncio.run(main())
PY
