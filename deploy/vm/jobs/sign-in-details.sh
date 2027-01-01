# One time: gives each account signed in before 2027-01-01 (agent/api/core/connections.py, Stored) what its renewal needs and
# was not kept then, the provider's own metadata, read with the MCP SDK's discovery, and marks its tokens as ended, so
# Oubli renews them at the next call. Prints names and yes or no only.
docker exec -i -w /opt/ren emrys-ren-1 python - <<'PY'
import asyncio

import httpx
from mcp.client.auth.utils import (
    build_oauth_authorization_server_metadata_discovery_urls,
    build_protected_resource_metadata_discovery_urls,
    create_oauth_metadata_request,
    handle_auth_metadata_response,
    handle_protected_resource_response,
)

from agent.api.core.config import CONNECTIONS_DIR
from agent.api.core.connections import PROVIDERS, FileStorage


async def main() -> None:
    async with httpx.AsyncClient() as http:
        for path in sorted(CONNECTIONS_DIR.glob("*/*.json")):
            storage, account = FileStorage(path.parent.name, path.stem), PROVIDERS[path.stem]
            stored = storage.read()
            renews = stored.tokens is not None and bool(stored.tokens.refresh_token)
            print(path.parent.name[:8], account.name, "can renew:", renews, "details kept:", stored.oauth_metadata is not None)
            if not renews or stored.oauth_metadata is not None:
                continue
            resource = None
            for url in build_protected_resource_metadata_discovery_urls(None, account.url):
                if resource := await handle_protected_resource_response(await http.send(create_oauth_metadata_request(url))):
                    break
            server = str(resource.authorization_servers[0]) if resource else None
            for url in build_oauth_authorization_server_metadata_discovery_urls(server, account.url):
                _, metadata = await handle_auth_metadata_response(await http.send(create_oauth_metadata_request(url)))
                if metadata:
                    storage.write(stored.model_copy(update={"expires_at": 1.0, "resource_metadata": resource, "oauth_metadata": metadata}))
                    print("  kept:", metadata.token_endpoint)
                    break


asyncio.run(main())
PY
