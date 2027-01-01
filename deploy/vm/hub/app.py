"""Oubli's hub: one MCP server that joins the phone, Oubli desktop and the user's computer, for each other and the agents.

The phone, Oubli desktop and the user's computer are behind home routers, so none can be called from outside. Each dials
out to the hub instead and serves its own MCP server over that WebSocket (``/attach/phone``, ``/attach/desktop``,
``/attach/local``, the MCP ``mcp`` subprotocol). The hub is an MCP client on those sockets and an MCP server at ``/mcp``
(Streamable HTTP), built with FastMCP: each side is a ``ProxyProvider`` over its live session, so the hub lists and
forwards whatever that side serves at the moment and nothing is copied or cached. A side that is away has no session:
FastMCP logs that its provider failed and skips it (``provider_error_strategy="warn"``, FastMCP's default).

The phone's tools keep their own names (``sms_send``, ``browser_navigate``), the names the agents' prompts use; the
desktop's are under ``desktop_``, and the user's computer's under ``local_``: Desktop Commander on the machine ren
desktop runs on (Oubli's ``agent/local_computer.py``, started by Oubli desktop), the tools of work mode. ``hub_peers``
says which sides are attached. Caddy puts the hub at
``https://rivet.ron-ai.dev/hub/`` behind the bearer token; the agents on the VM reach it at ``http://hub:8300/mcp``.

``/texts`` is where Telnyx delivers each text sent to Oubli's number (its messaging profile's inbound webhook): the hub
keeps it as a line of ``/config/ren-texts/texts.jsonl``, in the laptop home every agent's file tools see, and
``number_texts`` reads them back.
``/agents/mcp`` is the same hub for the ElevenLabs agents, which already run the phone's own tools as client tools on
the phone: it serves what they lack, the phone's browser (``browser_*``) and vault (``vault_*``), Oubli desktop
(``desktop_*``) and the user's computer (``local_*``). ``/desktop/mcp`` is Oubli desktop alone, under its own tool
names, for Oubli on the server (Oubli's ``RON_BROWSER_VIA_HUB``).
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from functools import partial
from pathlib import Path
from typing import Literal, Unpack

import uvicorn
from anyio.streams.memory import MemoryObjectReceiveStream, MemoryObjectSendStream
from fastmcp import Client, FastMCP
from fastmcp.client.transports import ClientTransport
from fastmcp.client.transports.base import SessionKwargs
from fastmcp.server.providers.proxy import ProxyProvider
from fastmcp.utilities.lifespan import combine_lifespans
from mcp import ClientSession
from mcp.server.websocket import websocket_server
from mcp.shared.message import SessionMessage
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import Response
from starlette.routing import Mount, Route, WebSocketRoute
from starlette.websockets import WebSocket
from telnyx import Telnyx
from telnyx.types import InboundMessageWebhookEvent
from telnyx.types.messaging_inbound_message_payload import MessagingInboundMessagePayload

Peer = Literal["phone", "desktop", "local"]


class Attached(ClientTransport):
    """An MCP client session over a WebSocket the other side dialed: the hub is the client, the dialer the server."""

    def __init__(
        self,
        read: MemoryObjectReceiveStream[SessionMessage | Exception],
        write: MemoryObjectSendStream[SessionMessage],
    ) -> None:
        self.read = read
        self.write = write

    @asynccontextmanager
    async def connect_session(self, **session_kwargs: Unpack[SessionKwargs]) -> AsyncIterator[ClientSession]:
        async with ClientSession(self.read, self.write, **session_kwargs) as session:
            yield session


#: Each side's open sessions, the newest last. Two devices can attach as the same side (the owner's phone and a test
#: emulator): the newest is used, and when it goes the hub is back on the one still open.
attached: dict[Peer, list[Client[Attached]]] = {"phone": [], "desktop": [], "local": []}


def hub_peers() -> dict[Peer, bool]:
    """Which of Oubli's sides are attached to the hub right now: the phone, Oubli desktop and the user's computer (local)."""
    return {peer: bool(sessions) for peer, sessions in attached.items()}


#: The texts sent to Oubli's number, one JSON line each, in the laptop home the agents' file tools see.
TEXTS = Path("/config/ren-texts/texts.jsonl")
#: What is kept of a text: who sent it, to which number, when, what it says and any picture links.
KEPT = {"from_", "to", "received_at", "text", "media"}
telnyx = Telnyx()


def number_texts() -> list[dict[str, object]]:
    """The texts people have sent to Oubli's own phone number (such as sign-in codes), oldest first."""
    if not TEXTS.exists():
        return []
    return [MessagingInboundMessagePayload.model_validate_json(line).to_dict(mode="json") for line in TEXTS.read_text().splitlines()]


async def text(request: Request) -> Response:
    """Telnyx's webhook for Oubli's number: keeps each received text in TEXTS."""
    event = telnyx.webhooks.unsafe_unwrap((await request.body()).decode())
    if isinstance(event, InboundMessageWebhookEvent) and event.data and event.data.payload:
        TEXTS.parent.mkdir(parents=True, exist_ok=True)
        with TEXTS.open("a") as texts:
            texts.write(event.data.payload.model_dump_json(include=KEPT, by_alias=True, exclude_unset=True) + "\n")
    return Response()


hub: FastMCP[None] = FastMCP(
    "ren-hub",
    instructions=(
        "Oubli's phone, desktop and the user's computer. Tools without a prefix run on the phone (its phone tools, its "
        "browser's `browser_*` tools and the user's vault, `vault_*`); tools under `desktop_` run in Oubli desktop; tools under `local_` are Desktop "
        "Commander on the user's own computer (files, terminal, processes). Call hub_peers to see which are attached."
    ),
)
hub.add_provider(ProxyProvider(lambda: attached["phone"][-1], cache_ttl=0))
hub.add_provider(ProxyProvider(lambda: attached["desktop"][-1], cache_ttl=0), namespace="desktop")
hub.add_provider(ProxyProvider(lambda: attached["local"][-1], cache_ttl=0), namespace="local")
hub.tool(hub_peers, annotations={"readOnlyHint": True})
hub.tool(number_texts, annotations={"readOnlyHint": True})

#: The hub as the ElevenLabs agents see it: the phone's browser and vault, Oubli desktop and the user's computer.
agents: FastMCP[None] = FastMCP(
    "ren-hub",
    instructions=(
        "Oubli's browsers and the user's computer. `browser_*` tools drive the browser in the Oubli app on the phone, and "
        "`vault_*` tools use the user's vault there without showing its values; tools "
        "under `desktop_` run in Oubli desktop (its browser and Oubli's agent there); tools under `local_` are Desktop "
        "Commander on the user's own computer. Call hub_peers to see which are attached."
    ),
)
phone_browser = ProxyProvider(lambda: attached["phone"][-1], cache_ttl=0)
phone_browser.enable(
    names={
        "browser_tabs", "browser_open", "browser_navigate", "browser_back", "browser_forward", "browser_reload",
        "browser_select", "browser_close", "browser_read", "browser_click", "browser_type", "browser_scroll",
        "browser_screenshot", "vault_list", "vault_request",
    },
    only=True,
)
agents.add_provider(phone_browser)
agents.add_provider(ProxyProvider(lambda: attached["desktop"][-1], cache_ttl=0), namespace="desktop")
agents.add_provider(ProxyProvider(lambda: attached["local"][-1], cache_ttl=0), namespace="local")
agents.tool(hub_peers, annotations={"readOnlyHint": True})
agents.tool(number_texts, annotations={"readOnlyHint": True})

#: Oubli desktop's own tools under their own names (its browser's `browser_*`, `ask_ren`), for Oubli on the server, which
#: drives the user's desktop window with the same tool names as a desktop that runs its own browser server.
desktop: FastMCP[None] = FastMCP("ren-desktop", instructions="Oubli desktop's browser tabs and Oubli's agent, on the user's computer.")
desktop.add_provider(ProxyProvider(lambda: attached["desktop"][-1], cache_ttl=0))


async def attach(peer: Peer, websocket: WebSocket) -> None:
    """One side attaching: its MCP server is on the other end of this socket until it closes."""
    async with AsyncExitStack() as stack:
        # MCP's WebSocket server keeps this block open until the socket closes (uvicorn pings it every 20 s); the side's
        # session goes after it.
        async with websocket_server(websocket.scope, websocket.receive, websocket.send) as (read, write):
            client = await stack.enter_async_context(Client(Attached(read, write)))
            attached[peer].append(client)
            stack.callback(attached[peer].remove, client)


mcp_app = hub.http_app(path="/mcp")
agents_app = agents.http_app(path="/mcp")
desktop_app = desktop.http_app(path="/mcp")

app = Starlette(
    routes=[
        *(WebSocketRoute(f"/attach/{peer}", partial(attach, peer)) for peer in attached),
        Route("/texts", text, methods=["POST"]),
        Mount("/agents", app=agents_app),
        Mount("/desktop", app=desktop_app),
        Mount("/", app=mcp_app),
    ],
    lifespan=combine_lifespans(mcp_app.lifespan, agents_app.lifespan, desktop_app.lifespan),
)

if __name__ == "__main__":
    # No access log: Telnyx calls /texts with the token in the query (uvicorn --no-access-log).
    uvicorn.run(app, host="0.0.0.0", port=8300, access_log=False)
