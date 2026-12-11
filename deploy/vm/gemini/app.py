"""Emrys's Strands agents for the phone: the harness for text and a BidiAgent for voice, behind FastAPI WebSockets.

The text agent runs on Claude Code, Antigravity CLI, Gemini, NVIDIA NIM, Mistral, Telnyx or xAI, the phone's choice in
Settings › Agents (`provider`,
`model`, the provider's default when left out, and `effort`, the reasoning level or `auto`). Every non-CLI provider runs
on its plain native Strands SDK model (`providers.py`);
Claude Code and Antigravity are their CLIs on this server, signed in with the owner's accounts, each a Strands model
(`cli_models.py`): the CLI keeps its native tools and its own conversation, gets the agent's tools as the MCP server `ren`
(`/bridge/<token>`, loopback only), and its native tool calls reach the phone as `{"native_tool": …}` with their whole
input and output.
`GET /gemini/models` and `GET /gemini/efforts` list each provider's live models and each model's reasoning levels.
Voice is always Gemini Live; its helpers run on the chosen text model.

Text: the phone opens `/gemini/text` with the conversation's id, the provider, text model and effort, `user_id` and the
eight `perm_*` as query parameters, then sends each message as text. Every message runs the harness's `stream_async`; the phone gets the
model's reasoning as it streams (`{"reasoning": …}`, Gemini's thoughts included), the text as it streams (`{"data": …}`), each finished message (`{"message": …}`), and how the turn ended (`{"stop_reason": …,
"interrupts": […]}`). The reply after a `handoff_to_user` goes back as its `interruptResponse`.

Voice: the phone opens `/gemini/voice` with the same parameters and streams its microphone as 16 kHz PCM frames; it
gets Strands' bidi events as they are (`bidi_audio_delta` at 24 kHz, transcripts, `bidi_barge_in`, tool uses). The
subagent tool and `web_fetch` run their children on the text model, since the Live model only talks.

The instructions are the ElevenLabs agents' own prompts, read when the conversation opens and filled in the way
ElevenLabs fills its dynamic variables.

Every agent has the accounts the user connected in Ren (Settings › Connections): ren's `/connections/mcp` serves the
user's Vercel, Netlify, GitHub, GitLab, Supabase and Bitbucket tools, and a tool that changes something asks on the
phone first.

Work mode: with `work` (a folder on the user's own computer) the instructions end with `work_prompt`, and the agent
works there through the hub's `local_*` tools, Desktop Commander on that computer (`deploy/local/computer.py`), as a
coding agent works in a terminal. Every agent has those tools whenever the computer is attached; work mode says to use
them.

Ren's voice, chosen in Vibe: Live talks in it (`voice`) when it is one of Google's studio voices; any other (a designed
Gemini voice, an ElevenLabs voice) reads each typed reply aloud (`voice` and `voice_provider` on `/gemini/text`, sent as
`{"speech": <base64>, "mime": …}` after the turn), since Live speaks only the studio voices.

Vibe: `/gemini/vibe/*` is Vibe's studio (`studio.py`) for the app's Vibe page: the user's library, what to make in it,
the voices, and Lyria RealTime on ren's own music session. Both agents have the same studio as tools.

Memory is ren desktop's own (`agent/api/core/dreaming.py` in the image's copy of ren): both agents read the user's
second brain, write the folder `phone` with Anthropic's memory tool, search it by meaning and keep a journal. `user_id`
is the signed-in ren account's (the install's when signed out) and the storage is the `ren` service's bucket, so the
brain is the one ren's pages and the Context widget use, and ren's API is the one dreamer: it files this service's
journal too, and nothing reaches the brain until the user approves the dream. The text agent's turns are journaled and
the brain's index is injected before each turn, as the SDK does both; the voice agent, a `BidiAgent`, has the index in
its prompt and the same tools.
"""

import asyncio
import audioop
import base64
import os
import re
import time
from collections import deque
from collections.abc import AsyncIterator, Callable, Mapping
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Literal
from xml.sax.saxutils import quoteattr

import uvicorn
from elevenlabs import AsyncElevenLabs
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from pydantic_core import to_jsonable_python
from strands import Agent, tool
from strands.bidi import BidiAgent
from strands.bidi.models.configs import GoogleGeminiLiveAudioConfig
from strands.bidi.models.google import GoogleGeminiLiveModel
from strands.bidi.types.io import InputStream, OutputStream
from strands.bidi.types.agent import BidiAgentInput
from strands.bidi.types.events import BidiAudioDeltaEvent, BidiBargeInEvent, BidiOutputEvent
from strands.bidi.types.media import AudioDelta
from strands.interrupt import Interrupt
from strands.models import Model
from strands.models.gemini import GeminiModel
from strands.multiagent.spec import Fixed
from strands.tools.mcp import MCPClient, MCPServerConfig
from strands.types.agent import AgentInput
from strands.types.content import Messages
from strands.types.interrupt import InterruptResponse, InterruptResponseContent
from strands.types.tools import ToolContext
from strands.vended_tools import (
    edit,
    graph,
    handoff_to_user,
    http_request,
    make_http_request,
    make_mcp_router,
    make_subagent,
    make_web_fetch,
    notebook,
    python_repl,
    read,
    shell,
    sleep,
    stop,
    swarm,
    write,
)
from strands_harness import BuiltinToolsConfig, create_harness
from strands_harness.tools.programmatic_tool_caller import programmatic_tool_caller
from telnyx import AsyncTelnyx

from agent.api.core import dreaming
from agent.api.core.live_music import LiveMusicSession, validate_config, validate_prompts
from agent.api.core.brave_tools import brave_tools
from agent.api.core.panel_storage import flush_panel_storage, get_panel_storage, start_background_hydration
from agent.api.core.provider_clients import (
    active_http_client,
    close_all_clients,
    close_mcp_clients,
    get_gemini_client,
    get_mcp_client,
    init_provider_clients,
)
from agent.api.core.web_tools import hosted_web_clients, web_tools

import context_windows
import media_capabilities
import studio
from cli_auth import router as cli_auth_router
from cli_models import CliModel, cli_model, cli_models
from cli_models import router as cli_bridge
from providers import (
    ProviderName,
    build_model,
    list_provider_models,
    provider_api_key,
    provider_default_model,
    reasoning_efforts,
)

VOICE_AGENT = "agent_2901m620nzwrev2r7ekqpydcxe25"
TEXT_AGENT = "agent_9601m623qa72ffs9cyy3ezc0p6tb"
VOICE_MODEL = "gemini-4-live"
# Gemini 4 Live thinks at its highest level; its tools default to NON_BLOCKING, which thinking requires
# (https://aistudio.google.com/docs/live-api/tools).
VOICE_THINKING = {"thinking_config": {"thinking_level": "HIGH"}}
# Google's prebuilt voice described as "Smooth", like the ElevenLabs voice agent's "Eric - Smooth, Trustworthy".
VOICE = "Algieba"
PERMISSIONS = (
    "perm_use_apps",
    "perm_send_messages",
    "perm_read_messages",
    "perm_purchases",
    "perm_install_apps",
    "perm_cloud_coding",
    "perm_deploy",
    "perm_create_music",
)
HOME = "/config/emrys-gemini"
# The phone's Strands agents' folder in the user's second brain and journal.
MEMORY_FOLDER = "phone"
# Every agent here searches and reads the web with ren desktop's Brave tools (`brave_tools()`, on with `RON_BRAVE_TOOLS=1`,
# which compose.yaml sets) and its web tools (`web_tools()`, each where its key is set), whatever its model.
# The harness's built-ins for Gemini. Its native web search is Google Search grounding, which a Gemini API key on the
# free tier is refused (429 on every request that carries it); `GEMINI_WEB_SEARCH=0` leaves it out for such a key.
GEMINI_BUILTINS: BuiltinToolsConfig = {"web_search": os.getenv("GEMINI_WEB_SEARCH", "1") != "0"}

# The ElevenLabs agents' MCP servers plus Ren's hub, unprefixed so the tool names match the prompt. The hub serves
# the phone's tools under their own names, ren desktop's under `desktop_` and the user's computer's under `local_`,
# whichever is attached.
SERVERS: dict[str, MCPServerConfig] = {
    "ren-hub": {"url": "http://hub:8300/mcp", "prefix": ""},
    "emrys-computer": {"url": "http://computer:8080/computer/mcp", "prefix": ""},
    "oubliai-telnyx": {
        "url": "https://oubli-catolabs.fastmcp.app/mcp",
        "headers": {"Authorization": "${TELNYX_MCP_AUTHORIZATION}"},
        "prefix": "",
    },
}



def servers(user_id: str) -> dict[str, MCPServerConfig]:
    """SERVERS and the accounts the user connected in Ren (Vercel, Netlify, GitHub, GitLab, Supabase, Bitbucket), which
    ren serves per user at /connections/mcp, each provider's tools under its name; a change asks the user first."""
    return {**SERVERS, "ren-connections": {"url": "http://ren:8765/connections/mcp/", "headers": {"X-Ren-User": user_id}, "prefix": ""}}


def pooled_mcp_clients(user_id: str) -> list[MCPClient]:
    """Lifespan-owned Strands ``MCPClient`` instances for ``servers(user_id)`` (native ToolProvider reuse)."""
    clients: list[MCPClient] = []
    for name, config in servers(user_id).items():
        url = str(config["url"])
        headers = {key: os.path.expandvars(value) for key, value in config.get("headers", {}).items()}
        prefix = str(config.get("prefix", ""))
        key = ("gemini-mcp", name, url, tuple(sorted(headers.items())), prefix)
        client: MCPClient = get_mcp_client(
            key,
            lambda u=url, h=headers, p=prefix: MCPClient(
                url=u,
                headers=h or None,
                prefix=p,
                continue_on_error=True,
                auto_reconnect=True,
            ),
        )
        clients.append(client)
    return clients


def _pooled_http_tool() -> object:
    client = active_http_client()
    return make_http_request(client=client) if client is not None else http_request


#: Strip any forced upfront memory/journal check section from the ElevenLabs prompt copy so
#: desktop's ``dreaming.MEMORY_PROTOCOL`` (no upfront search_memory/journal calls before answering)
#: is the single memory instruction for Strands agents.
_FORCED_MEMORY_SECTION = re.compile(r"\n*#\s*Journal and long-term memory\b.*?(?=\n#\s|\Z)", re.DOTALL | re.IGNORECASE)
_PROMPT_TEMPLATES: dict[str, str] = {}


#: The agents' prompts come from their ElevenLabs agents when ELEVENLABS_API_KEY is set; without it, from
#: PROMPTS_DIR/<agent id>.md, a copy of each agent's system prompt (owner, 2026-11-20: ElevenLabs is not in use).
elevenlabs = AsyncElevenLabs(api_key=key) if (key := os.environ.get("ELEVENLABS_API_KEY")) else None
PROMPTS_DIR = Path(os.environ.get("PROMPTS_DIR", "/opt/gemini/prompts"))


async def _load_prompt_template(agent_id: str) -> str:
    if agent_id in _PROMPT_TEMPLATES:
        return _PROMPT_TEMPLATES[agent_id]
    if elevenlabs is None:
        raw = (PROMPTS_DIR / f"{agent_id}.md").read_text(encoding="utf-8")
    else:
        config = (await elevenlabs.conversational_ai.agents.get(agent_id)).conversation_config.agent
        if config is None or config.prompt is None or config.prompt.prompt is None:
            raise RuntimeError(f"{agent_id} has no prompt")
        raw = config.prompt.prompt
    cleaned = _FORCED_MEMORY_SECTION.sub("", raw).rstrip()
    _PROMPT_TEMPLATES[agent_id] = cleaned
    return cleaned


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    await init_provider_clients()
    # Validate HF bucket credentials at boot without blocking port 8100; hydrate panel/* in the background.
    await asyncio.to_thread(get_panel_storage, hydrate=False)
    hydrate_task = start_background_hydration()
    warm_tasks = [
        *([] if hydrate_task is None else [hydrate_task]),
        asyncio.create_task(context_windows.warm_context_windows()),
        asyncio.create_task(media_capabilities.warm_media_capabilities()),
        asyncio.create_task(_load_prompt_template(TEXT_AGENT)),
        asyncio.create_task(_load_prompt_template(VOICE_AGENT)),
        asyncio.create_task(_reap_idle_text_sessions()),
    ]
    try:
        yield
    finally:
        for task in warm_tasks:
            if not task.done():
                task.cancel()
        await _close_all_text_sessions()
        await flush_panel_storage()
        await asyncio.to_thread(close_mcp_clients)
        await close_all_clients()


app = FastAPI(lifespan=_lifespan)
# Vibe (ren://vibe) is one of the app's bundled pages, which call from that origin with the workspace token.
app.include_router(cli_bridge)
app.include_router(cli_auth_router)
app.add_middleware(CORSMiddleware, allow_origins=[os.environ.get("CORS_ORIGINS", "https://appassets.androidplatform.net")], allow_methods=["*"], allow_headers=["*"])


async def instructions(agent_id: str, values: Mapping[str, str]) -> str:
    """The agent's prompt (warmed at startup, forced memory check stripped) with ``{{variables}}`` filled in."""
    prompt = await _load_prompt_template(agent_id)
    return re.sub(r"\{\{(\w+)\}\}", lambda found: values.get(found.group(1), found.group(0)), prompt)


def work_prompt(folder: str | None) -> str:
    """Work mode's instructions: work in [folder] on the user's computer through its `local_*` tools; none when off."""
    if not folder:
        return ""
    return f"""

## Work mode
You are working on the user's own computer, in {folder}, the way a coding agent works in a terminal. The computer's
files, terminal and processes are your `local_*` tools (Desktop Commander on that computer); your own shell and file
tools run on Ren's workspace computer, not the user's, so use the `local_*` tools for this work. If you have no
`local_*` tools, the user's computer isn't connected to Ren: say so and stop.
- Look before you change: `local_list_directory`, `local_start_search`, `local_read_file`.
- Change files with `local_edit_block` (an exact, small replacement) and `local_write_file` (new files).
- Run commands, builds and tests with `local_start_process`; follow long ones with `local_read_process_output` and
  `local_interact_with_process`.
- Finish the task, check it works, then say what you changed and what you ran."""


def variables(websocket: WebSocket, text_only: bool) -> dict[str, str]:
    """The dynamic variables the prompt names, as ElevenLabs sets them for a conversation in the Emrys app."""
    query = websocket.query_params
    return {
        "system__channel": "unknown",
        "system__is_text_only": "true" if text_only else "false",
        "user_id": query.get("user_id", ""),
        **{name: query.get(name, "prompt") for name in PERMISSIONS},
    }


@tool(context=True)
def end_conversation(tool_context: ToolContext[BidiAgent]) -> str:
    """End the conversation when the user asks to stop or says goodbye."""
    tool_context.agent.cancel()
    return "Ending conversation."


class PhoneAudio(InputStream):
    """The phone's microphone, one WebSocket frame of 16 kHz PCM at a time."""

    def __init__(self, websocket: WebSocket) -> None:
        self.websocket = websocket

    async def __call__(self) -> BidiAgentInput:
        return AudioDelta(format="pcm", source={"bytes": await self.websocket.receive_bytes()})


class Phone(OutputStream):
    """Every bidi event to the phone, as JSON."""

    def __init__(self, websocket: WebSocket) -> None:
        self.websocket = websocket

    async def __call__(self, event: BidiOutputEvent) -> None:
        await self.websocket.send_json(to_jsonable_python(event, fallback=str))


# A call to Ren's number reaches this service as Telnyx's media stream: G.711 at 8 kHz both ways, each frame base64 in
# JSON (https://developers.telnyx.com/docs/voice/programmable-voice/media-streaming.md). Gemini Live takes the caller's
# audio at its sample rate (Strands' `GoogleGeminiLiveAudioConfig` input) and talks PCM at 24 kHz only ("Output is mono
# PCM at 24000 Hz"), so its voice is brought to the call's rate.
CALL_RATE = 8000
CALL_CODECS = {"PCMU": (audioop.ulaw2lin, audioop.lin2ulaw), "PCMA": (audioop.alaw2lin, audioop.lin2alaw)}


class TelnyxMediaFormat(BaseModel):
    encoding: Literal["PCMU", "PCMA"]


class TelnyxStart(BaseModel):
    caller: str = Field(alias="from")
    called: str = Field(alias="to")
    media_format: TelnyxMediaFormat


class TelnyxMedia(BaseModel):
    payload: str


class TelnyxFrame(BaseModel):
    """A frame from Telnyx's stream; `connected`, `mark` and `dtmf` frames carry neither `start` nor `media`."""

    event: str
    start: TelnyxStart | None = None
    media: TelnyxMedia | None = None


class CallAudio(InputStream):
    """The caller's voice, one Telnyx media frame at a time, as 16-bit PCM at the call's rate."""

    def __init__(self, websocket: WebSocket, encoding: Literal["PCMU", "PCMA"]) -> None:
        self.websocket = websocket
        self.decode = CALL_CODECS[encoding][0]

    async def __call__(self) -> BidiAgentInput:
        while True:
            frame = TelnyxFrame.model_validate_json(await self.websocket.receive_text())
            if frame.media is not None:
                return AudioDelta(format="pcm", source={"bytes": self.decode(base64.b64decode(frame.media.payload), 2)})


class Call(OutputStream):
    """Ren's voice to the caller as Telnyx media frames; a barge-in clears what Telnyx hasn't played yet."""

    def __init__(self, websocket: WebSocket, encoding: Literal["PCMU", "PCMA"]) -> None:
        self.websocket = websocket
        self.encode = CALL_CODECS[encoding][1]
        self.state: tuple[int, tuple[tuple[int, int], ...]] | None = None

    async def __call__(self, event: BidiOutputEvent) -> None:
        if isinstance(event, BidiAudioDeltaEvent):
            pcm, self.state = audioop.ratecv(base64.b64decode(event.audio), 2, 1, event.sample_rate, CALL_RATE, self.state)
            await self.websocket.send_json({"event": "media", "media": {"payload": base64.b64encode(self.encode(pcm, 2)).decode()}})
        elif isinstance(event, BidiBargeInEvent):
            await self.websocket.send_json({"event": "clear"})


def text_model(
    provider: ProviderName,
    model: str,
    effort: str,
    *,
    session_id: str | None = None,
    web_search: bool = True,
) -> Model:
    """The text model the phone chose: native Strands GeminiModel, Claude Code / Antigravity CLI,
    or native Strands NIM, Mistral, Telnyx and xAI models (`providers.py`) on lifespan-pooled clients.

    A level the model doesn't list (one the phone kept from an earlier model) runs on Auto.
    """
    if provider == "gemini":
        from google.genai import types as genai_types

        api_key = provider_api_key("gemini")
        thinking: dict[str, object] = {"include_thoughts": True}
        level = effort.lower()
        if level in reasoning_efforts("gemini", model):
            thinking["thinking_level"] = level.upper()
        extra: dict[str, object] = {"params": {"thinking_config": genai_types.ThinkingConfig(**thinking)}}
        if web_search and GEMINI_BUILTINS.get("web_search"):
            extra["gemini_tools"] = [genai_types.Tool(google_search=genai_types.GoogleSearch())]
        if api_key:
            return GeminiModel(client=get_gemini_client(api_key=api_key), model_id=model, **extra)  # type: ignore[arg-type]
        return GeminiModel(model_id=model, **extra)  # type: ignore[arg-type]
    if provider == "claude-code" or provider == "antigravity":
        return cli_model(provider, model, effort if effort in reasoning_efforts(provider, model) else None)
    return build_model(
        provider,
        model,
        effort if effort in reasoning_efforts(provider, model) else None,
        session_id=session_id,
    )


@app.get("/gemini/models")
async def models(provider: ProviderName) -> dict[str, object]:
    """The provider's live model catalogue and its default model, as ren's `GET /models` lists them."""
    if provider == "claude-code" or provider == "antigravity":
        return {"models": await cli_models(provider), "default": provider_default_model(provider)}
    return {"models": await asyncio.to_thread(list_provider_models, provider), "default": provider_default_model(provider)}


@app.get("/gemini/efforts")
async def efforts(provider: ProviderName, model: str) -> dict[str, list[str]]:
    """The model's reasoning levels, lowest first, as ren's `GET /models/{id}/efforts` answers them."""
    return {"efforts": list(reasoning_efforts(provider, model))}


@app.websocket("/gemini/voice")
async def voice(
    websocket: WebSocket,
    user_id: str,
    provider: ProviderName = "gemini",
    model: str | None = None,
    effort: str = "auto",
    work: str | None = None,
    voice: str = VOICE,
) -> None:
    await websocket.accept()
    await talk(variables(websocket, text_only=False), user_id, provider, model, effort, work, voice,
               PhoneAudio(websocket), Phone(websocket), None)


async def talk(
    values: Mapping[str, str],
    user_id: str,
    provider: ProviderName,
    model: str | None,
    effort: str,
    work: str | None,
    voice: str,
    listen: InputStream,
    say: OutputStream,
    audio: GoogleGeminiLiveAudioConfig | None,
    extra_prompt: str = "",
) -> None:
    """The voice agent, a BidiAgent on Gemini Live, hearing [listen] and talking to [say]: the phone's voice mode and a
    call to Ren's number are the same agent with the same tools."""
    helper = text_model(provider, model or provider_default_model(provider), effort, web_search=False)
    system_prompt = (await instructions(VOICE_AGENT, values) + work_prompt(work) + telnyx_prompt()
                     + (f"\n\n{extra_prompt}" if extra_prompt else "") + dreaming.MEMORY_PROTOCOL
                     + "\n\n" + await dreaming.index_block(user_id))

    def build(messages: Messages | None) -> BidiAgent:
        return BidiAgent(
            model=GoogleGeminiLiveModel(model_id=VOICE_MODEL, voice=voice, params=VOICE_THINKING, audio=audio),
            system_prompt=system_prompt,
            messages=messages,
            tools=[
                *pooled_mcp_clients(user_id),
                programmatic_tool_caller,
                shell,
                read,
                write,
                edit,
                make_web_fetch(model=helper),
                python_repl,
                _pooled_http_tool(),
                notebook,
                sleep,
                swarm,
                graph,
                make_subagent(model=Fixed(helper)),
                make_mcp_router(servers=servers(user_id)),
                *brave_tools(),
                *web_tools(),
                *hosted_web_clients(),
                *dreaming.agent_memory_tools(user_id, MEMORY_FOLDER),
                *studio.VibeTools(user_id).tools,
                end_conversation,
            ],
        )

    agent = await asyncio.to_thread(build, None)
    while True:
        try:
            await agent.run(inputs=[listen], outputs=[say])
            break
        except WebSocketDisconnect:
            break
        except Exception:
            # BidiAgent already replaces its connection on a timeout or the provider's limit, keeping the history
            # (bidi docs, Connection restarts); any other failure gets a fresh agent with the conversation so far,
            # every time, until the phone hangs up.
            await asyncio.to_thread(agent.tool_registry.cleanup)
            agent = await asyncio.to_thread(build, agent.messages)


class Answering(BaseModel):
    """Who answers Ren's number: the configuration chosen in Settings › Agents, for its owner."""

    provider: ProviderName | Literal["elevenlabs"]
    model: str | None = None
    effort: str = "auto"
    user_id: str
    voice: str = VOICE


#: Ren's number (+17608769757) answers with the user's configuration: ElevenLabs' voice agent on its SIP connection
#: (the number's connection in Telnyx, `TELNYX_ELEVENLABS_CONNECTION`), every other one with this service's voice agent
#: through a TeXML application whose voice URL is `/gemini/answer` (`TELNYX_TEXML_APPLICATION`). Telnyx routes a number to
#: one connection or application (https://developers.telnyx.com/api-reference/phone-numbers/update-a-phone-number).
NUMBER = "+17608769757"
TEXML_APP_ID = os.getenv("TELNYX_TEXML_APPLICATION", "3110772920528405758")
ANSWERING = Path(HOME) / "answering.json"


def telnyx_prompt() -> str:
    """Instructions for Ren's Telnyx line via OubliTelnyxMCP (SMS, MMS, incoming and outgoing voice calls)."""
    return (
        f"\n\n## Ren's Telnyx line ({NUMBER}, TeXML app {TEXML_APP_ID})\n"
        "Use the connected OubliTelnyxMCP tools (CodeMode search/get_schema/execute and FastMCP Apps) for SMS, MMS, "
        "and voice calls on Ren's line:\n"
        f"- **Send SMS / MMS**: call Telnyx `POST /v2/messages` with `from: \"{NUMBER}\"`, `to: \"+1...\"`, `text`, "
        "and optional `media_urls` (for MMS).\n"
        "- **Read inbound SMS / MMS**: call `number_texts` (from ren-hub), which holds every text and MMS media URL "
        "sent to Ren's number.\n"
        f"- **Place an outgoing voice call (live AI voice)**: call Telnyx `POST /v2/texml/calls/{TEXML_APP_ID}` with "
        f"`From: \"{NUMBER}\"` and `To: \"+1...\"`. Omit `Url` to use the default `/gemini/answer` voice stream, or "
        "append `&direction=outbound&purpose=...&context=...` to `/gemini/answer` so Ren speaks live with the full "
        "outbound goal as soon as the callee answers."
    )


def _load_answering(default_user_id: str) -> Answering:
    if ANSWERING.is_file():
        return Answering.model_validate_json(ANSWERING.read_text(encoding="utf-8"))
    return Answering(provider="gemini", user_id=default_user_id)


@app.put("/gemini/answering")
async def answer_with(choice: Answering) -> None:
    async with AsyncTelnyx(api_key=os.environ["TELNYX_API_KEY"]) as telnyx:
        async for number in telnyx.phone_numbers.list(filter={"phone_number": NUMBER}):
            await telnyx.phone_numbers.update(number.id, connection_id=os.environ[
                "TELNYX_ELEVENLABS_CONNECTION" if choice.provider == "elevenlabs" else "TELNYX_TEXML_APPLICATION"])
    ANSWERING.write_text(choice.model_dump_json(), encoding="utf-8")


@app.api_route("/gemini/answer", methods=["GET", "POST"])
async def answer(request: Request) -> Response:
    """The TeXML that connects an inbound or outbound call to `/gemini/call` as a bidirectional stream (TeXML `<Connect>`
    and `<Stream>`, https://developers.telnyx.com/docs/voice/programmable-voice/texml-verbs/stream.md)."""
    stream = quoteattr(f"wss://{request.url.netloc}/gemini/call?{request.url.query}")
    return Response(
        f'<?xml version="1.0" encoding="UTF-8"?><Response><Connect><Stream url={stream} '
        'bidirectionalMode="rtp" bidirectionalCodec="PCMU" codec="PCMU"/></Connect></Response>',
        media_type="application/xml",
    )


@app.websocket("/gemini/call")
async def call(websocket: WebSocket) -> None:
    """An inbound or outbound call on Ren's number: the voice agent with the owner's choice."""
    await websocket.accept()
    params = websocket.query_params
    direction = (params.get("direction") or "inbound").strip().lower()
    choice = _load_answering(params.get("user_id") or "default")
    provider: ProviderName
    model = choice.model
    if choice.provider == "elevenlabs":
        if direction != "outbound":
            await websocket.close(reason="ElevenLabs answers Ren's number")
            return
        provider = "gemini"
        model = None
    else:
        provider = choice.provider
    start = None
    while start is None:
        start = TelnyxFrame.model_validate_json(await websocket.receive_text()).start
    purpose = (params.get("purpose") or "").strip()
    context = (params.get("context") or "").strip()
    opening = (params.get("opening") or "").strip()
    values = {
        "system__channel": "phone",
        "system__is_text_only": "false",
        "system__call_direction": direction,
        "system__caller_id": start.caller,
        "system__called_number": start.called,
        "user_id": choice.user_id,
        **{name: "prompt" for name in PERMISSIONS},
    }
    extra_parts: list[str] = []
    if direction == "outbound" or purpose:
        extra_parts.append("## Outbound phone call")
        extra_parts.append(f"You placed this outgoing call from {start.caller or NUMBER} to {start.called}.")
        if purpose:
            extra_parts.append(f"Goal: {purpose}")
        if context:
            extra_parts.append(f"Context: {context}")
        if opening:
            extra_parts.append(f"Opening line: {opening}")
        extra_parts.append("Greet the person as soon as the call connects and carry out the goal clearly and naturally.")
    encoding = start.media_format.encoding
    await talk(values, choice.user_id, provider, model, choice.effort, None, choice.voice,
               CallAudio(websocket, encoding), Call(websocket, encoding), {"input": {"sample_rate": CALL_RATE}},
               extra_prompt="\n".join(extra_parts))


_IDLE_TEXT_SESSION_TTL = 1800.0
_TEXT_EVENT_BUFFER_MAX = 4096


async def _retire_text_agent(agent: Agent, built: Model | None) -> None:
    with suppress(Exception):
        await agent.shutdown_async()
    with suppress(Exception):
        await asyncio.to_thread(agent.cleanup)
    if isinstance(built, CliModel):
        with suppress(Exception):
            await built.close()


class _TextSession:
    """Server-owned text conversation detached from any single WebSocket connection.

    Leaving the phone app or dropping the WebSocket detaches only the subscriber queue:
    the running Strands ``agent.stream_async`` task keeps executing to completion, buffers
    sequenced events, and replays everything missed when the client reconnects with ``after``.
    """

    def __init__(
        self,
        key: tuple[str, str],
        config_key: tuple[object, ...],
        builder: Callable[[], tuple[Agent, Model]],
        agent: Agent,
        built: Model,
        *,
        voice: str | None,
        voice_provider: studio.Provider,
    ) -> None:
        self.key = key
        self.config_key = config_key
        self._builder = builder
        self.agent = agent
        self.built = built
        self.voice = voice
        self.voice_provider = voice_provider
        self.pending: list[Interrupt] = []
        self.seq = 0
        self.events: deque[tuple[int, dict[str, object]]] = deque(maxlen=_TEXT_EVENT_BUFFER_MAX)
        self.subscribers: set[asyncio.Queue[tuple[int, dict[str, object]] | None]] = set()
        self._queued: deque[str] = deque()
        self.run_task: asyncio.Task[None] | None = None
        self.last_active = time.monotonic()
        self.closed = False

    @property
    def running(self) -> bool:
        return self.run_task is not None and not self.run_task.done()

    def _emit(self, payload: dict[str, object]) -> None:
        self.seq += 1
        self.last_active = time.monotonic()
        event = {"seq": self.seq, **payload}
        item = (self.seq, event)
        self.events.append(item)
        for queue in tuple(self.subscribers):
            queue.put_nowait(item)

    def attach(self, after: int = 0) -> tuple[list[dict[str, object]], asyncio.Queue[tuple[int, dict[str, object]] | None]]:
        self.last_active = time.monotonic()
        missed = [event for seq, event in self.events if seq > after]
        queue: asyncio.Queue[tuple[int, dict[str, object]] | None] = asyncio.Queue()
        self.subscribers.add(queue)
        return missed, queue

    def detach(self, queue: asyncio.Queue[tuple[int, dict[str, object]] | None]) -> None:
        self.subscribers.discard(queue)
        self.last_active = time.monotonic()

    def submit(self, said: str) -> None:
        self.last_active = time.monotonic()
        self._queued.append(said)
        if not self.running:
            self.run_task = asyncio.create_task(self._drain(), name=f"gemini-text-{self.key[1]}")

    async def _drain(self) -> None:
        while self._queued and not self.closed:
            said = self._queued.popleft()
            prompt: AgentInput = (
                [InterruptResponseContent(interruptResponse=InterruptResponse(interruptId=interrupt.id, response=said)) for interrupt in self.pending]
                if self.pending
                else said
            )
            while not self.closed:
                try:
                    async for event in self.agent.stream_async(prompt):
                        if "reasoningText" in event:
                            self._emit({"reasoning": event["reasoningText"]})
                        elif "nativeTool" in event.get("event", {}):
                            # One of a CLI's own tool calls, which Strands passes on as a raw chunk (`cli_models.py`).
                            self._emit({"native_tool": event["event"]["nativeTool"]})
                        elif "data" in event:
                            self._emit({"data": event["data"]})
                        elif "message" in event:
                            self._emit({"message": to_jsonable_python(event["message"], bytes_mode="base64")})
                        elif "result" in event:
                            self.pending = list(event["result"].interrupts or [])
                            self._emit(
                                {"stop_reason": event["result"].stop_reason, "interrupts": [str(interrupt.reason) for interrupt in self.pending]}
                            )
                            reply = str(event["result"]).strip()
                            if self.voice and reply:
                                # Ren's voice is one the user chose in Vibe that Gemini Live can't speak: the reply is read in it.
                                spoken, mime = await studio.speech(self.voice_provider, reply, self.voice)
                                self._emit({"speech": base64.b64encode(spoken).decode("ascii"), "mime": mime})
                    break
                except asyncio.CancelledError:
                    raise
                except Exception:
                    if self.closed:
                        break
                    # Strands' retry strategy retries throttling only. A fresh agent on the same session id rehydrates
                    # the conversation the failed turn saved (the harness's sessions), and [] continues it, every
                    # time, until the turn finishes.
                    await _retire_text_agent(self.agent, self.built)
                    self.agent, self.built = await asyncio.to_thread(self._builder)
                    prompt = []

    async def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        if self.run_task is not None and not self.run_task.done():
            self.run_task.cancel()
            with suppress(BaseException):
                await self.run_task
        for queue in tuple(self.subscribers):
            queue.put_nowait(None)
        self.subscribers.clear()
        await _retire_text_agent(self.agent, self.built)


_TEXT_SESSIONS: dict[tuple[str, str], _TextSession] = {}
_TEXT_SESSION_LOCKS: dict[tuple[str, str], asyncio.Lock] = {}


async def _reap_idle_text_sessions() -> None:
    while True:
        await asyncio.sleep(60.0)
        now = time.monotonic()
        stale = [
            key
            for key, session in list(_TEXT_SESSIONS.items())
            if not session.running and not session.subscribers and (now - session.last_active) > _IDLE_TEXT_SESSION_TTL
        ]
        for key in stale:
            lock = _TEXT_SESSION_LOCKS.get(key)
            if lock is None:
                continue
            async with lock:
                session = _TEXT_SESSIONS.get(key)
                if session is not None and not session.running and not session.subscribers and (time.monotonic() - session.last_active) > _IDLE_TEXT_SESSION_TTL:
                    _TEXT_SESSIONS.pop(key, None)
                    await session.close()


async def _close_all_text_sessions() -> None:
    sessions = list(_TEXT_SESSIONS.values())
    _TEXT_SESSIONS.clear()
    await asyncio.gather(*(session.close() for session in sessions), return_exceptions=True)


@app.websocket("/gemini/text")
async def text(
    websocket: WebSocket,
    conversation: str,
    user_id: str,
    provider: ProviderName = "gemini",
    model: str | None = None,
    effort: str = "auto",
    work: str | None = None,
    voice: str | None = None,
    voice_provider: studio.Provider = "gemini",
    after: int = 0,
) -> None:
    await websocket.accept()
    chosen = model or provider_default_model(provider)
    prompt_text = await instructions(TEXT_AGENT, variables(websocket, text_only=True)) + work_prompt(work) + telnyx_prompt() + dreaming.MEMORY_PROTOCOL
    session_key = (user_id, conversation)
    config_key = (provider, chosen, effort, work)

    def build() -> tuple[Agent, Model]:
        built = text_model(provider, chosen, effort, session_id=conversation)
        agent = create_harness(
            model=built,
            effort="auto",
            caching=False,
            # A CLI keeps its own conversation (a stateful model), which the Agent refuses a context manager for.
            context_manager=None if isinstance(built, CliModel) else "auto",
            instructions=prompt_text,
            tools=[
                *pooled_mcp_clients(user_id),
                python_repl,
                _pooled_http_tool(),
                notebook,
                sleep,
                stop,
                handoff_to_user,
                swarm,
                graph,
                make_mcp_router(servers=servers(user_id)),
                *brave_tools(),
                *web_tools(),
                *hosted_web_clients(),
                *studio.VibeTools(user_id).tools,
            ],
            builtin_tools={"web_search": False},
            session={"id": conversation, "dir": f"{HOME}/sessions"},
            memory=dreaming.brain_memory(user_id, MEMORY_FOLDER),
            sort_tools=True,
        )
        return agent, built

    lock = _TEXT_SESSION_LOCKS.setdefault(session_key, asyncio.Lock())
    async with lock:
        session = _TEXT_SESSIONS.get(session_key)
        if session is not None and session.config_key != config_key and not session.running:
            _TEXT_SESSIONS.pop(session_key, None)
            await session.close()
            session = None
        if session is None:
            agent, built = await asyncio.to_thread(build)
            session = _TextSession(
                session_key,
                config_key,
                build,
                agent,
                built,
                voice=voice,
                voice_provider=voice_provider,
            )
            _TEXT_SESSIONS[session_key] = session
        else:
            session.voice = voice
            session.voice_provider = voice_provider

    missed, queue = session.attach(after=after)
    last_sent = after
    try:
        for event in missed:
            ev_seq = int(event.get("seq", 0))  # type: ignore[arg-type]
            if ev_seq > last_sent:
                last_sent = ev_seq
                await websocket.send_json(event)

        async def _sender() -> None:
            nonlocal last_sent
            while True:
                item = await queue.get()
                if item is None:
                    return
                ev_seq, event = item
                if ev_seq <= last_sent:
                    continue
                last_sent = ev_seq
                await websocket.send_json(event)

        async def _receiver() -> None:
            while True:
                said = await websocket.receive_text()
                session.submit(said)

        sender_task = asyncio.create_task(_sender())
        receiver_task = asyncio.create_task(_receiver())
        done, pending_tasks = await asyncio.wait({sender_task, receiver_task}, return_when=asyncio.FIRST_COMPLETED)
        for task in pending_tasks:
            task.cancel()
        await asyncio.gather(*pending_tasks, return_exceptions=True)
        for task in done:
            exc = task.exception()
            if exc is not None and not isinstance(exc, WebSocketDisconnect):
                raise exc
    except WebSocketDisconnect:
        pass
    finally:
        # Detach only this socket: any active agent turn continues running to completion and buffers events for reconnect.
        session.detach(queue)


class Make(BaseModel):
    """What Vibe asks the studio to make (`studio.create`)."""

    user_id: str
    kind: studio.Kind
    provider: studio.Provider
    prompt: str
    title: str = ""
    voice: str = ""
    style: str = ""
    seconds: float | None = None


@app.get("/gemini/vibe/library")
async def vibe_library(user_id: str) -> list[studio.Item]:
    return studio.library(user_id)


@app.post("/gemini/vibe/library")
async def vibe_make(make: Make) -> studio.Item:
    try:
        return await studio.create(make.user_id, make.kind, make.provider, make.prompt, make.title, make.voice, make.style, make.seconds)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
    except Exception as error:
        # The provider's own refusal (a quota, a key, a filtered prompt), as it said it.
        raise HTTPException(502, f"{type(error).__name__}: {error}") from error


@app.get("/gemini/vibe/library/{item}")
async def vibe_audio(user_id: str, item: str) -> FileResponse:
    try:
        path, record = studio.audio(user_id, item)
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(404, "Not in the library") from error
    return FileResponse(path, media_type=record.mime)


@app.delete("/gemini/vibe/library/{item}")
async def vibe_forget(user_id: str, item: str) -> None:
    try:
        studio.forget(user_id, item)
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(404, "Not in the library") from error


@app.get("/gemini/vibe/voices")
async def vibe_voices(user_id: str, provider: studio.Provider) -> list[studio.Voice]:
    try:
        return await studio.voices(provider, user_id)
    except Exception as error:
        raise HTTPException(502, f"{type(error).__name__}: {error}") from error


@app.websocket("/gemini/vibe/music")
async def vibe_music(websocket: WebSocket, user_id: str) -> None:
    """Lyria RealTime for Vibe, on ren's own session: the page sends `{"prompts": [...]}`, `{"config": {...}}`,
    `{"action": "play" | "pause" | "stop" | "reset_context"}` or `{"save": <title>}` and gets ren's `music_*` frames,
    the audio as `music_audio_delta` (48 kHz stereo PCM16), and `{"type": "vibe_saved", "item": ...}` for a kept take."""
    await websocket.accept()
    session = LiveMusicSession(websocket.send_json)
    try:
        while True:
            asked = await websocket.receive_json()
            try:
                if "prompts" in asked:
                    await session.set_weighted_prompts(validate_prompts(asked["prompts"]))
                    # As ren's music_set_weighted_prompts does: the first prompts on an idle stream play at once.
                    if session.playback == "idle":
                        await session.playback_control("play")
                elif "config" in asked:
                    await session.set_music_generation_config(validate_config(asked["config"]))
                elif "action" in asked:
                    await session.playback_control(asked["action"])
                elif "save" in asked:
                    prompt = ", ".join(prompt["text"] for prompt in session.prompts)
                    item = studio.keep(user_id, "music", "gemini", prompt, asked["save"], bytes(session.recorder.wav()), "audio/wav")
                    session.recorder.clear()
                    await websocket.send_json({"type": "vibe_saved", "item": item.model_dump()})
            except WebSocketDisconnect:
                raise
            except Exception as error:
                await websocket.send_json({"type": "music_error", "message": f"{type(error).__name__}: {error}"})
    except WebSocketDisconnect:
        pass
    finally:
        await session.close()


if __name__ == "__main__":
    # No access log: Telnyx reaches /gemini/answer and /gemini/call with the token in the query (uvicorn --no-access-log).
    uvicorn.run(app, host="0.0.0.0", port=8100, access_log=False)
