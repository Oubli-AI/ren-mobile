"""Ren's hub: one MCP server that joins the phone, ren desktop and the user's computer, for each other and the agents.

The phone, ren desktop and the user's computer are behind home routers, so none can be called from outside. Each dials
out to the hub instead and serves its own MCP server over that WebSocket (``/attach/phone``, ``/attach/desktop``,
``/attach/local``, the MCP ``mcp`` subprotocol). The hub is an MCP client on those sockets and an MCP server at ``/mcp`` (Streamable HTTP), built with
FastMCP: each attached side is a ``ProxyProvider`` over its live session, so the hub lists and forwards whatever that
side serves at the moment and nothing is copied or cached.

The phone's tools keep their own names (``sms_send``, ``browser_navigate``), the names the agents' prompts use; the
desktop's are under ``desktop_``, and the user's computer's under ``local_``: Desktop Commander on the machine ren
desktop runs on (ren's ``agent/local_computer.py``, started by ren desktop), the tools of work mode. ``hub_peers``
says which sides are attached. Caddy puts the hub at
``https://rivet.ron-ai.dev/hub/`` behind the bearer token; the agents on the VM reach it at ``http://hub:8300/mcp``.

``/pages/{conversation}/{name}`` keeps a long page a browser tool read for an ElevenLabs agent, as markdown, in the
conversation's folder in the agents' folder on the VM (``/config/ren-pages``, the laptop home every agent's file tools
see, Desktop Commander's included): the phone and ren desktop PUT it there and DELETE it when the agent says it is done
with it. The hooks service deletes the conversation's folder when ElevenLabs reports the conversation over.

``/texts`` is where Telnyx delivers each text sent to Ren's number (its messaging profile's inbound webhook): the hub
keeps it as a line of ``/config/ren-texts/texts.jsonl``, in the laptop home every agent's file tools see, and
``number_texts`` reads them back.
``/agents/mcp`` is the same hub for the ElevenLabs agents, which already run the phone's own tools as client tools on
the phone: it serves what they lack, the phone's browser (``browser_*``) and vault (``vault_*``), ren desktop
(``desktop_*``) and the user's computer (``local_*``). ``/desktop/mcp`` is ren desktop alone, under its own tool
names, for Ren on the server (ren's ``RON_BROWSER_VIA_HUB``).
"""

from __future__ import annotations

import re
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal, NotRequired, TypedDict, Unpack, get_args

import anyio
import mcp.types
import uvicorn
from anyio.streams.memory import MemoryObjectReceiveStream, MemoryObjectSendStream
from fastmcp import Client, FastMCP
from fastmcp.client.transports import ClientTransport, FastMCPTransport
from fastmcp.client.transports.base import SessionKwargs
from fastmcp.server.providers.proxy import ProxyProvider
from fastmcp.server.transforms import GetToolNext, Transform
from fastmcp.tools.base import Tool
from fastmcp.utilities.versions import VersionSpec
from mcp import ClientSession
from mcp.server.websocket import websocket_server
from mcp.shared.message import SessionMessage
from pydantic import TypeAdapter
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import Response
from starlette.routing import Mount, Route, WebSocketRoute
from starlette.websockets import WebSocket

Peer = Literal["phone", "desktop", "local"]
PEERS: tuple[Peer, ...] = get_args(Peer)

#: How often the hub pings an attached side; a ping that fails means it has gone.
PING_SECONDS = 20.0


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

    def __repr__(self) -> str:
        return "<Attached>"


hub: FastMCP[None] = FastMCP(
    "ren-hub",
    instructions=(
        "Ren's phone, desktop and the user's computer. Tools without a prefix run on the phone (its phone tools, its "
        "browser's `browser_*` tools and the user's vault, `vault_*`); tools under `desktop_` run in ren desktop; tools under `local_` are Desktop "
        "Commander on the user's own computer (files, terminal, processes). Call hub_peers to see which are attached."
    ),
)

#: The live session of each attached side.
attached: dict[Peer, Client[Attached]] = {}
#: Every open session of each side, oldest first. Two devices can attach as the same side (the owner's phone and a test
#: emulator); the newest is used, and when it goes the hub falls back to the one still open instead of to nothing.
open_sessions: dict[Peer, list[Client[Attached]]] = {peer: [] for peer in PEERS}

#: What a side that isn't attached serves: nothing.
ABSENT: dict[Peer, FastMCP[None]] = {peer: FastMCP(f"ren-{peer} (not attached)") for peer in PEERS}


def session(peer: Peer) -> Client[Attached] | Client[FastMCPTransport]:
    """The client the proxy uses for [peer]: its live session, or an empty server while it is away."""
    live = attached.get(peer)
    return live if live is not None else Client(ABSENT[peer])


class Only(Transform):
    """Keeps the tools whose names start with one of the prefixes; the others are neither listed nor callable."""

    def __init__(self, *prefixes: str) -> None:
        self.prefixes = prefixes

    async def list_tools(self, tools: Sequence[Tool]) -> Sequence[Tool]:
        return [tool for tool in tools if tool.name.startswith(self.prefixes)]

    async def get_tool(self, name: str, call_next: GetToolNext, *, version: VersionSpec | None = None) -> Tool | None:
        return await call_next(name, version=version) if name.startswith(self.prefixes) else None


def hub_peers() -> dict[Peer, bool]:
    """Which of Ren's sides are attached to the hub right now: the phone, ren desktop and the user's computer (local)."""
    return {peer: peer in attached for peer in PEERS}


hub.add_provider(ProxyProvider(lambda: session("phone"), cache_ttl=0))
hub.add_provider(ProxyProvider(lambda: session("desktop"), cache_ttl=0), namespace="desktop")
hub.add_provider(ProxyProvider(lambda: session("local"), cache_ttl=0), namespace="local")
hub.tool(hub_peers, annotations={"readOnlyHint": True})


#: The texts sent to Ren's number, one JSON line each, in the laptop home the agents' file tools see.
TEXTS = Path("/config/ren-texts/texts.jsonl")


class TelnyxNumber(TypedDict):
    phone_number: str


class TelnyxMedia(TypedDict):
    url: str
    content_type: str


#: A text sent to Ren's number as Telnyx delivers it: who sent it ("from"), to which number, when, what it says and any
#: picture links.
Text = TypedDict(
    "Text",
    {"from": TelnyxNumber, "to": list[TelnyxNumber], "received_at": str, "text": NotRequired[str],
     "media": NotRequired[list[TelnyxMedia]]},
)


class TelnyxEvent(TypedDict):
    event_type: str


class TelnyxWebhook(TypedDict):
    """Any event Telnyx sends for the number's messages (received, sent, finalized)."""

    data: TelnyxEvent


class TelnyxReceived(TypedDict):
    payload: Text


class TelnyxReceivedWebhook(TypedDict):
    data: TelnyxReceived


WEBHOOK = TypeAdapter(TelnyxWebhook)
RECEIVED = TypeAdapter(TelnyxReceivedWebhook)
TEXT = TypeAdapter(Text)


def number_texts() -> list[Text]:
    """The texts people have sent to Ren's own phone number (such as sign-in codes), oldest first."""
    if not TEXTS.exists():
        return []
    return [TEXT.validate_json(line) for line in TEXTS.read_text().splitlines() if line]


hub.tool(number_texts, annotations={"readOnlyHint": True})

#: The hub as the ElevenLabs agents see it: the phone's browser and vault, ren desktop and the user's computer.
agents: FastMCP[None] = FastMCP(
    "ren-hub",
    instructions=(
        "Ren's browsers and the user's computer. `browser_*` tools drive the browser in the ren app on the phone, and "
        "`vault_*` tools use the user's vault there without showing its values; tools "
        "under `desktop_` run in ren desktop (its browser and Ren's agent there); tools under `local_` are Desktop "
        "Commander on the user's own computer. Call hub_peers to see which are attached."
    ),
)
phone_browser = ProxyProvider(lambda: session("phone"), cache_ttl=0)
phone_browser.add_transform(Only("browser_", "vault_"))
agents.add_provider(phone_browser)
agents.add_provider(ProxyProvider(lambda: session("desktop"), cache_ttl=0), namespace="desktop")
agents.add_provider(ProxyProvider(lambda: session("local"), cache_ttl=0), namespace="local")
agents.tool(hub_peers, annotations={"readOnlyHint": True})
agents.tool(number_texts, annotations={"readOnlyHint": True})


#: ren desktop's own tools under their own names (its browser's `browser_*`, `ask_ren`), for Ren on the server, which
#: drives the user's desktop window with the same tool names as a desktop that runs its own browser server.
desktop: FastMCP[None] = FastMCP("ren-desktop", instructions="ren desktop's browser tabs and Ren's agent, on the user's computer.")
desktop.add_provider(ProxyProvider(lambda: session("desktop"), cache_ttl=0))


async def attach(websocket: WebSocket) -> None:
    """One side attaching: its MCP server is on the other end of this socket until it closes."""
    name = websocket.path_params["peer"]
    peer = next((known for known in PEERS if known == name), None)
    if peer is None:
        await websocket.close(code=mcp.types.INVALID_PARAMS)
        return
    async with websocket_server(websocket.scope, websocket.receive, websocket.send) as (read, write):
        client = Client(Attached(read, write))
        async with client:
            # A side that attaches again (the app restarted) replaces its earlier session.
            open_sessions[peer].append(client)
            attached[peer] = client
            try:
                while await client.ping():
                    await anyio.sleep(PING_SECONDS)
            finally:
                open_sessions[peer].remove(client)
                if attached.get(peer) is client:
                    if open_sessions[peer]:
                        attached[peer] = open_sessions[peer][-1]
                    else:
                        del attached[peer]


#: Where the pages the browser tools read are kept for the agents, in the laptop home the agents' file tools see.
PAGES = Path("/config/ren-pages")


async def page(request: Request) -> Response:
    """PUT keeps a page's markdown as ``{conversation}/{name}.md`` in PAGES; DELETE removes it."""
    conversation, name = str(request.path_params["conversation"]), str(request.path_params["name"])
    if not all(re.fullmatch(r"[A-Za-z0-9_-]+", part) for part in (conversation, name)):
        return Response(status_code=400)
    path = PAGES / conversation / f"{name}.md"
    if request.method == "DELETE":
        path.unlink(missing_ok=True)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(await request.body())
    return Response(status_code=204)


async def text(request: Request) -> Response:
    """Telnyx's webhook for Ren's number: keeps each received text (``message.received``) in TEXTS."""
    body = await request.body()
    if WEBHOOK.validate_json(body)["data"]["event_type"] == "message.received":
        received = RECEIVED.validate_json(body)["data"]["payload"]
        TEXTS.parent.mkdir(parents=True, exist_ok=True)
        with TEXTS.open("ab") as texts:
            texts.write(TEXT.dump_json(received) + b"\n")
    return Response(status_code=200)


mcp_app = hub.http_app(path="/mcp")
agents_app = agents.http_app(path="/mcp")
desktop_app = desktop.http_app(path="/mcp")


@asynccontextmanager
async def lifespan(app: Starlette) -> AsyncIterator[None]:
    async with mcp_app.lifespan(app), agents_app.lifespan(app), desktop_app.lifespan(app):
        yield


app = Starlette(
    routes=[
        WebSocketRoute("/attach/{peer}", attach),
        Route("/pages/{conversation}/{name}", page, methods=["PUT", "DELETE"]),
        Route("/texts", text, methods=["POST"]),
        Mount("/agents", app=agents_app),
        Mount("/desktop", app=desktop_app),
        Mount("/", app=mcp_app),
    ],
    lifespan=lifespan,
)

if __name__ == "__main__":
    # No access log: Telnyx calls /texts with the token in the query (uvicorn --no-access-log).
    uvicorn.run(app, host="0.0.0.0", port=8300, access_log=False)
