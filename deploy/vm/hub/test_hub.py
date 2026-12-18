"""The hub end to end, in one process and over real sockets: sides attach by WebSocket, a client calls them over HTTP."""

from __future__ import annotations

import socket
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import anyio
import pytest
import uvicorn
from fastmcp import Client, FastMCP
from mcp.client.websocket import websocket_client
from starlette.testclient import TestClient

import app as hub_app


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port: int = probe.getsockname()[1]
        return port


@asynccontextmanager
async def running_hub() -> AsyncIterator[int]:
    """The hub's real ASGI app on a local port."""
    port = free_port()
    server = uvicorn.Server(uvicorn.Config(hub_app.app, host="127.0.0.1", port=port, log_level="warning"))
    async with anyio.create_task_group() as tasks:
        tasks.start_soon(server.serve)
        while not server.started:
            await anyio.sleep(0.02)
        try:
            yield port
        finally:
            server.should_exit = True


@asynccontextmanager
async def attached(port: int, peer: str, side: FastMCP[None]) -> AsyncIterator[None]:
    """[side] dials the hub and serves its MCP server over that socket, the way the phone and ren desktop do."""
    async with anyio.create_task_group() as tasks:

        async def serve() -> None:
            async with websocket_client(f"ws://127.0.0.1:{port}/attach/{peer}") as (read, write):
                await side._mcp_server.run(read, write, side._mcp_server.create_initialization_options())

        tasks.start_soon(serve)
        with anyio.fail_after(5):
            while peer not in hub_app.attached:
                await anyio.sleep(0.02)
        try:
            yield
        finally:
            tasks.cancel_scope.cancel()


def phone() -> FastMCP[None]:
    side: FastMCP[None] = FastMCP("ren-phone")

    @side.tool
    def device_status() -> dict[str, int]:
        """Battery level."""
        return {"battery": 81}

    @side.tool
    def browser_tabs() -> list[str]:
        """The phone browser's tabs."""
        return ["ren://home"]

    @side.tool
    def vault_list() -> dict[str, list[str]]:
        """The vault's items."""
        return {"items": ["Chase"]}

    return side


def desktop() -> FastMCP[None]:
    side: FastMCP[None] = FastMCP("ren-desktop")

    @side.tool
    def browser_open(url: str) -> str:
        """Open a tab."""
        return f"opened {url}"

    return side


def local() -> FastMCP[None]:
    side: FastMCP[None] = FastMCP("ren-local")

    @side.tool
    def list_directory(path: str) -> list[str]:
        """List a folder on the user's computer."""
        return [f"{path}/README.md"]

    return side


async def names(port: int) -> set[str]:
    async with Client(f"http://127.0.0.1:{port}/mcp") as client:
        return {tool.name for tool in await client.list_tools()}


@pytest.mark.anyio
async def test_attached_sides_are_listed_and_called_through_the_hub(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hub_app, "PING_SECONDS", 0.1)
    async with running_hub() as port:
        assert await names(port) == {"hub_peers", "number_texts"}

        async with attached(port, "phone", phone()), attached(port, "desktop", desktop()):
            # The phone's tools keep their names; the desktop's are under desktop_.
            assert await names(port) == {"hub_peers", "number_texts", "device_status", "browser_tabs", "vault_list", "desktop_browser_open"}
            async with Client(f"http://127.0.0.1:{port}/mcp") as client:
                assert (await client.call_tool("hub_peers")).data == {"phone": True, "desktop": True, "local": False}
                assert (await client.call_tool("device_status")).data == {"battery": 81}
                opened = await client.call_tool("desktop_browser_open", {"url": "https://example.com"})
                assert opened.data == "opened https://example.com"

        # A side that goes away takes its tools with it.
        with anyio.fail_after(5):
            while hub_app.attached:
                await anyio.sleep(0.05)
        assert await names(port) == {"hub_peers", "number_texts"}


@pytest.mark.anyio
async def test_the_users_computer_is_served_under_local_on_both_endpoints(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hub_app, "PING_SECONDS", 0.1)
    async with running_hub() as port, attached(port, "local", local()):
        for path in ("/mcp", "/agents/mcp"):
            async with Client(f"http://127.0.0.1:{port}{path}") as client:
                assert {tool.name for tool in await client.list_tools()} == {"hub_peers", "number_texts", "local_list_directory"}
                assert (await client.call_tool("hub_peers")).data == {"phone": False, "desktop": False, "local": True}
                listed = await client.call_tool("local_list_directory", {"path": "/Users/tim/ren"})
                assert listed.data == ["/Users/tim/ren/README.md"]


@pytest.mark.anyio
async def test_the_agents_endpoint_serves_the_phones_browser_and_vault_and_the_desktop_only(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hub_app, "PING_SECONDS", 0.1)
    async with running_hub() as port, attached(port, "phone", phone()), attached(port, "desktop", desktop()):
        async with Client(f"http://127.0.0.1:{port}/agents/mcp") as client:
            assert {tool.name for tool in await client.list_tools()} == {"hub_peers", "number_texts", "browser_tabs", "vault_list", "desktop_browser_open"}
            assert (await client.call_tool("browser_tabs")).data == ["ren://home"]
            assert (await client.call_tool("vault_list")).data == {"items": ["Chase"]}
            assert (await client.call_tool("desktop_browser_open", {"url": "https://example.com"})).data == "opened https://example.com"
            # The phone's own tools are the agents' client tools on the phone, not this endpoint's.
            refused = await client.call_tool("device_status", raise_on_error=False)
            assert refused.is_error


@pytest.mark.anyio
async def test_the_desktop_endpoint_serves_ren_desktop_alone_under_its_own_names(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hub_app, "PING_SECONDS", 0.1)
    async with running_hub() as port, attached(port, "phone", phone()), attached(port, "desktop", desktop()):
        async with Client(f"http://127.0.0.1:{port}/desktop/mcp") as client:
            assert {tool.name for tool in await client.list_tools()} == {"browser_open"}
            assert (await client.call_tool("browser_open", {"url": "https://example.com"})).data == "opened https://example.com"


@pytest.mark.anyio
async def test_a_side_that_attaches_again_replaces_its_earlier_session_until_it_goes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hub_app, "PING_SECONDS", 0.1)
    async with running_hub() as port:
        async with attached(port, "phone", phone()):
            first = hub_app.attached["phone"]
            second_side: FastMCP[None] = FastMCP("ren-phone")

            @second_side.tool
            def sms_list() -> list[str]:
                """Texts."""
                return []

            async with anyio.create_task_group() as tasks:

                async def serve() -> None:
                    async with websocket_client(f"ws://127.0.0.1:{port}/attach/phone") as (read, write):
                        await second_side._mcp_server.run(read, write, second_side._mcp_server.create_initialization_options())

                tasks.start_soon(serve)
                with anyio.fail_after(5):
                    while hub_app.attached.get("phone") is first:
                        await anyio.sleep(0.02)
                assert await names(port) == {"hub_peers", "number_texts", "sms_list"}
                tasks.cancel_scope.cancel()
            # The newer session gone, the hub goes back to the one still open rather than to nothing.
            with anyio.fail_after(5):
                while hub_app.attached.get("phone") is not first:
                    await anyio.sleep(0.02)
            assert "sms_list" not in await names(port)


@pytest.mark.anyio
async def test_an_unknown_side_is_refused() -> None:
    async with running_hub() as port:
        with pytest.raises(Exception):
            async with websocket_client(f"ws://127.0.0.1:{port}/attach/laptop") as (read, _write):
                async for _message in read:
                    pass
        assert hub_app.attached == {}


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


def test_a_page_is_kept_for_the_agents_until_it_is_deleted(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(hub_app, "PAGES", tmp_path / "ren-pages")
    with TestClient(hub_app.app) as client:
        assert client.put("/pages/conv_1/phone-1", content="# Title\n").status_code == 204
        assert (tmp_path / "ren-pages" / "conv_1" / "phone-1.md").read_text() == "# Title\n"
        assert client.delete("/pages/conv_1/phone-1").status_code == 204
        assert not (tmp_path / "ren-pages" / "conv_1" / "phone-1.md").exists()
        assert client.put("/pages/../phone-1", content="x").status_code in (400, 404)
        assert client.put("/pages/conv_1/..", content="x").status_code in (400, 404)


def test_a_text_to_rens_number_is_kept_and_read_back(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(hub_app, "TEXTS", tmp_path / "ren-texts" / "texts.jsonl")
    received = {"data": {"event_type": "message.received", "payload": {
        "from": {"phone_number": "+12025550100", "carrier": "x"}, "to": [{"phone_number": "+17608769757"}],
        "received_at": "2026-12-09T02:50:00.000+00:00", "text": "Your code is 123456", "media": [],
    }}}
    sent = {"data": {"event_type": "message.sent", "payload": {"from": {"phone_number": "+17608769757"}}}}
    with TestClient(hub_app.app) as client:
        assert client.post("/texts", json=received).status_code == 200
        assert client.post("/texts", json=sent).status_code == 200
    texts = hub_app.number_texts()
    assert [(text["from"]["phone_number"], text.get("text")) for text in texts] == [("+12025550100", "Your code is 123456")]
