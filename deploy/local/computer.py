# /// script
# requires-python = ">=3.12"
# dependencies = ["fastmcp==3.4.0", "mcp==1.26.0", "websockets==15.0.1"]
# ///
"""The user's own computer on Oubli's hub: Desktop Commander, the tools of the phone's work mode.

Run it on the computer (it needs uv and Node): ``REN_HUB_URL=wss://<host>/hub REN_HUB_TOKEN=<the hub's token> uv run
deploy/local/computer.py``. It runs Desktop Commander over stdio, the version the workspace VM runs, with this user's
own environment, and serves it through FastMCP's proxy on the hub's ``/attach/local`` socket, the way the phone
attaches as ``phone``: the computer is behind a home router, so it dials out. The hub lists its tools under ``local_``
for every agent (``deploy/vm/hub/app.py``).
"""

from __future__ import annotations

import asyncio
import json
import logging
import os

import anyio
import mcp.types
from fastmcp import Client, FastMCP
from fastmcp.server import create_proxy
from mcp.shared.message import SessionMessage
from pydantic import ValidationError
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed
from websockets.typing import Subprotocol

#: The Desktop Commander the workspace VM serves (``deploy/vm/computer``).
DESKTOP_COMMANDER = "@wonderwhy-er/desktop-commander@0.3.1"

logger = logging.getLogger("ren-local")


async def serve_on_socket(server: FastMCP[None], socket: ClientConnection) -> None:
    """Serve [server] on [socket] until it closes: the dialed end is the MCP server.

    The MCP SDK's own WebSocket client transport (``mcp.client.websocket``) dials by itself and takes no headers, so it
    can't send the bearer token; this is that transport on a socket that did: JSON-RPC messages as text frames.
    """
    to_server, server_reads = anyio.create_memory_object_stream[SessionMessage | Exception](0)
    server_writes, from_server = anyio.create_memory_object_stream[SessionMessage](0)

    async def reader() -> None:
        async with to_server:
            async for raw in socket:
                try:
                    message = mcp.types.JSONRPCMessage.model_validate_json(raw)
                except ValidationError as error:
                    await to_server.send(error)
                else:
                    await to_server.send(SessionMessage(message))
        # The socket closed: a call still running has nobody to answer, and waiting for it would hold up the next dial.
        tasks.cancel_scope.cancel()

    async def writer() -> None:
        async with from_server:
            async for outgoing in from_server:
                await socket.send(json.dumps(outgoing.message.model_dump(by_alias=True, mode="json", exclude_none=True)))

    async with anyio.create_task_group() as tasks:
        tasks.start_soon(reader)
        tasks.start_soon(writer)
        # The low-level server over a pair of streams, as FastMCP's own stdio runner starts it.
        low_level = server._mcp_server
        await low_level.run(server_reads, server_writes, low_level.create_initialization_options())


async def main() -> None:
    url = os.environ["REN_HUB_URL"].rstrip("/") + "/attach/local"
    headers = {"Authorization": f"Bearer {os.environ['REN_HUB_TOKEN']}"}
    # Desktop Commander's terminal is this user's, with their environment, less the hub's token.
    environment = {name: value for name, value in os.environ.items() if not name.startswith("REN_HUB_")}
    servers = {"desktop-commander": {"command": "npx", "args": ["-y", DESKTOP_COMMANDER], "env": environment}}
    async with Client({"mcpServers": servers}) as connected:
        computer = create_proxy(connected, name="ren-local", instructions="Desktop Commander on the user's own computer.")
        # ``connect`` as an iterator dials again after every drop, with its own waits; ``process_exception`` returning
        # None has it dial again after a refusal too
        # (https://websockets.readthedocs.io/en/15.0.1/reference/asyncio/client.html).
        async for socket in connect(
            url, subprotocols=[Subprotocol("mcp")], additional_headers=headers, process_exception=lambda _error: None,
        ):
            logger.info("attached to the hub at %s", url)
            try:
                await serve_on_socket(computer, socket)
            except* ConnectionClosed:
                pass


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="[ren-local] %(message)s")
    asyncio.run(main())
