# Read only: what an agent finds at each of the user's accounts with Strands' MCP router (agent/api/core/connections.py,
# account_router; no model is asked), and what Oubli's log says about their sign-ins since it started, without any token.
docker exec -i emrys-ren-1 python - 2> /tmp/accounts-log.err <<'PY' || tail -n 6 /tmp/accounts-log.err
from strands import Agent

from agent.api.core.config import CONNECTIONS_DIR
from agent.api.core.connections import PROVIDERS, account_router

for folder in sorted(CONNECTIONS_DIR.iterdir()):
    agent = Agent(tools=[account_router(folder.name)], callback_handler=None)
    route = agent.tool.account_router
    for account in PROVIDERS:
        connected = route(command="connect", server_name=account, connection_id=account)
        listed = route(command="list_tools", connection_id=account)
        text = "".join(block.get("text", "") for block in listed["content"])
        print(folder.name[:8], account, connected["status"], listed["status"], text.count(f"{account}_"), text[:120].replace("\n", " "))
        route(command="disconnect", connection_id=account)
PY
docker logs emrys-ren-1 2>&1 | grep -E "mcp\.client\.auth|mcp\.netlify\.com|githubcopilot|mcp\.vercel|gitlab\.com|supabase\.(com|co)/(mcp|v1/oauth)|atlassian|OAuth(Flow|Token|Registration)Error" \
  | sed -E 's/((token|code|state|secret)=)[^&" ]+/\1<hidden>/Ig' | sort | uniq -c | sort -rn | head -n 40
