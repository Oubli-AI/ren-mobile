"""The text agent's model providers besides ElevenLabs: NVIDIA NIM, Mistral, Gemini, Telnyx and xAI, and Claude Code and
Antigravity CLI (`cli_models.py`).

Every non-CLI provider constructs the plain native upstream Strands SDK model directly:
- NIM / Telnyx -> ``strands.models.openai.OpenAIModel``
- Mistral -> ``strands.models.mistral.MistralModel``
- xAI -> ``strands_xai.xAIModel``
- Gemini -> ``strands.models.gemini.GeminiModel`` (or the harness's ``google/<id>``)
"""

from __future__ import annotations

import os
import shutil
from typing import Literal

from strands.models import Model

from cli_auth import claude_binary
from cli_models import ANTIGRAVITY_EFFORTS, CLAUDE_EFFORTS, DEFAULT_MODEL

ProviderName = Literal["nim", "mistral", "gemini", "telnyx", "xai", "claude-code", "antigravity"]
PROVIDERS: tuple[ProviderName, ...] = ("nim", "mistral", "gemini", "telnyx", "xai", "claude-code", "antigravity")

# NVIDIA NIM hosted endpoint (OpenAI-compatible chat completions): https://docs.api.nvidia.com/nim/reference/
NVIDIA_NIM_BASE_URL = os.getenv("NVIDIA_NIM_BASE_URL") or "https://integrate.api.nvidia.com/v1"
NIM_DEFAULT_MODEL = os.getenv("NIM_MODEL") or "z-ai/glm-5.3-flash"
MISTRAL_DEFAULT_MODEL = os.getenv("MISTRAL_MODEL") or "mistral-large-latest"
GEMINI_DEFAULT_MODEL = os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite"
# Telnyx Inference's OpenAI-compatible endpoint, and the model its catalogue marks "(Recommended)"
# (https://developers.telnyx.com/docs/inference/models.md).
TELNYX_BASE_URL = os.getenv("TELNYX_BASE_URL") or "https://api.telnyx.com/v2/ai/openai"
# Every Telnyx model's output limit (Tim, 2026-12-08: "make them all 64k"). Telnyx caps an omitted limit at 8,192
# tokens, reasoning included (https://developers.telnyx.com/docs/inference/llm-token-gateway/inference-api).
TELNYX_MAX_OUTPUT_TOKENS = 64000
TELNYX_DEFAULT_MODEL = os.getenv("TELNYX_MODEL") or "zai-org/GLM-5.3-Flash"
#: The catalogue's chat models; the same list carries embedding (``feature-extraction``) and audio models, and an
#: entry without ``task`` is text generation (``ModelMetadata.task`` defaults to it).
TELNYX_CHAT_TASK = "text-generation"

# xAI native provider (strands-xai). Distinct from Perplexity catalogue ids
# such as "xai/grok-4.5", which still route through the Agent API.
XAI_MODEL = os.getenv("XAI_MODEL", "grok-4.5")
XAI_DEFAULT_MODEL = XAI_MODEL
XAI_NATIVE_TOOLS_ENABLED = os.getenv("XAI_NATIVE_TOOLS_ENABLED", "true").lower() == "true"

# Comma-separated collection ids for collections_search.
XAI_COLLECTION_IDS = [
    c.strip() for c in os.getenv("XAI_COLLECTION_IDS", "").split(",") if c.strip()
]

# xai_sdk binds its tracer at import time and emits a duplicate chat.stream span,
# so this must be set before xai_sdk is first imported.
os.environ.setdefault("XAI_SDK_DISABLE_TRACING", "1")

#: Per-model ``reasoning_effort`` support, from two agreeing sources:
#: https://docs.x.ai/docs/guides/reasoning (summary table) and the installed
#: strands_xai 0.6.1 ``xAIConfig.reasoning_effort`` docstring. Ordered lowest to
#: highest. ``xhigh`` needs xai-sdk >= 1.18 (pinned 1.19.0). On grok-4.5 xAI
#: treats ``xhigh`` as ``high``, so it is not offered there. grok-4.20-multi-agent
#: repurposes effort as agent count, and grok-build / grok-4.20-0309 snapshots
#: reject the parameter outright, so those return no efforts. Longest prefix wins.
XAI_REASONING_EFFORTS_BY_MODEL: dict[str, tuple[str, ...]] = {
    # grok-4.7: docs "grok-4.7, grok-4.6 and grok-4.5 support reasoning_effort ...
    # xhigh is available on grok-4.6 and later"; live 2026-10-09: none -> "This model
    # does not support reasoning_effort value none", low/medium/high/xhigh accepted.
    "grok-4.7": ("low", "medium", "high", "xhigh"),
    "grok-4.6": ("low", "medium", "high", "xhigh"),
    "grok-4.5": ("low", "medium", "high"),
    "grok-4.3": ("none", "low", "medium", "high"),
    "grok-4.20-multi-agent": (),
    "grok-4.20": (),
    "grok-build": (),
}

#: ``reasoning_effort`` values documented on NVIDIA Build (build.nvidia.com) for each NIM model;
#: unlisted ids take none (``stepfun-ai/step-5-preview`` does not accept ``reasoning_effort``).
NIM_REASONING_EFFORTS_BY_MODEL: dict[str, tuple[str, ...]] = {
    "z-ai/glm-5.3-flash": ("low", "high", "max"),
    "moonshotai/kimi-k3.1-pro": ("low", "high", "max"),
    "thinkingmachines/inkling-2-mini": ("none", "minimal", "low", "medium", "high", "xhigh", "max"),
    "thinkingmachines/inkling-2-small": ("none", "minimal", "low", "medium", "high", "xhigh", "max"),
    "nvidia/nemotron-3.5-super-vl-120b-a12b": ("none", "low", "high"),
}

#: Per-model Gemini ``thinking_config.thinking_level`` values on ``generateContent``.
GEMINI_THINKING_LEVELS_BY_MODEL: dict[str, tuple[str, ...]] = {
    "gemini-3.8-flash": ("low", "medium", "high"),
    "gemini-3.7-flash": ("low", "medium", "high"),
    "gemini-3.6-flash": ("minimal", "low", "medium", "high"),
    "gemini-3.5-flash-lite": ("minimal", "low", "medium", "high"),
    "gemini-3.5-flash": ("minimal", "low", "medium", "high"),
    "gemini-3.1-pro-preview": ("low", "medium", "high"),
    "gemini-3.1-flash-lite-image": ("minimal", "high"),
    "gemini-3.1-flash-lite": ("minimal", "low", "medium", "high"),
    "gemini-3.1-flash-image": ("minimal", "high"),
    "gemini-3-flash-preview": ("minimal", "low", "medium", "high"),
    "gemini-3-pro-preview": ("low", "high"),
    "gemini-3-pro-image": (),
    "gemini-nano-banana-2.1": ("minimal", "medium", "high"),
    "gemini-2.5-pro": ("low", "medium", "high"),
    "gemini-2.5-flash-lite": ("low", "medium", "high"),
    "gemini-2.5-flash-image": (),
    "gemini-2.5-flash": ("low", "medium", "high"),
    "gemini-robotics-er-2-preview": ("minimal", "low", "medium", "high"),
    "gemini-flash-lite-latest": ("minimal", "low", "medium", "high"),
    "gemini-flash-latest": ("low", "medium", "high"),
    "gemini-pro-latest": ("low", "medium", "high"),
}

#: Gemini ids that match a family prefix above but have no thinking control.
GEMINI_THINKING_LEVELS_EXCLUDED_SUFFIXES: tuple[str, ...] = (
    "-tts",
    "-tts-preview",
    "-transcribe",
)

#: Documented popular Gemini models used when live listing is unavailable.
GEMINI_FALLBACK_MODELS = (
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
)

#: Documented Mistral example id used when live listing is unavailable.
MISTRAL_FALLBACK_MODELS = ("mistral-large-latest",)


def provider_api_key(provider: str) -> str | None:
    """The provider's key from the service's environment; Gemini's is the harness's `GOOGLE_API_KEY`.

    Claude Code and Antigravity sign in on the server (`cli_auth.py`), so their "key" is either the token or the CLI
    being installed.
    """
    if provider == "antigravity":
        return shutil.which("agy")
    if provider == "claude-code":
        return os.getenv("CLAUDE_CODE_OAUTH_TOKEN") or claude_binary()
    name = {
        "nim": "NVIDIA_NIM_API_KEY",
        "mistral": "MISTRAL_API_KEY",
        "gemini": "GOOGLE_API_KEY",
        "telnyx": "TELNYX_API_KEY",
        "xai": "XAI_API_KEY",
    }.get(provider)
    return os.getenv(name) if name else None


def provider_default_model(provider: ProviderName) -> str:
    return {
        "nim": NIM_DEFAULT_MODEL,
        "mistral": MISTRAL_DEFAULT_MODEL,
        "gemini": GEMINI_DEFAULT_MODEL,
        "telnyx": TELNYX_DEFAULT_MODEL,
        "xai": XAI_DEFAULT_MODEL,
        "claude-code": DEFAULT_MODEL,
        "antigravity": DEFAULT_MODEL,
    }[provider]


def configured_providers() -> list[ProviderName]:
    return [name for name in PROVIDERS if provider_api_key(name)]


def xai_reasoning_efforts(model_id: str) -> tuple[str, ...]:
    """Documented ``reasoning_effort`` values for a Grok model id; empty if unsupported."""
    lowered = model_id.lower()
    for family in sorted(XAI_REASONING_EFFORTS_BY_MODEL, key=len, reverse=True):
        if lowered == family or lowered.startswith(family + "-"):
            return XAI_REASONING_EFFORTS_BY_MODEL[family]
    return ()


def _efforts_by_family(table: dict[str, tuple[str, ...]], model_id: str) -> tuple[str, ...]:
    """Longest-prefix lookup shared by the per-provider effort tables."""
    lowered = model_id.lower()
    for family in sorted(table, key=len, reverse=True):
        if lowered == family or lowered.startswith((family + "-", family + ".")):
            return table[family]
    return ()


def mistral_reasoning_efforts(model_id: str) -> tuple[str, ...]:
    """Native Strands ``MistralModel`` does not expose a ``reasoning_effort`` config knob; run on Auto."""
    del model_id
    return ()


def gemini_thinking_levels(model_id: str) -> tuple[str, ...]:
    """Documented ``thinking_level`` values for a Gemini model id; empty if the model has no thinking control."""
    lowered = model_id.lower().removeprefix("models/")
    if lowered.endswith(GEMINI_THINKING_LEVELS_EXCLUDED_SUFFIXES) or "computer-use" in lowered:
        return ()
    return _efforts_by_family(GEMINI_THINKING_LEVELS_BY_MODEL, lowered)


def reasoning_efforts(provider: ProviderName, model_id: str) -> tuple[str, ...]:
    """The model's reasoning levels, lowest first, as ren's ``GET /models/{id}/efforts`` answers them.

    Telnyx takes ``reasoning_effort`` on every chat completion but documents no values per model ("Not all models
    support all values; unsupported values are rejected with a 400 error", ``ChatCompletionRequest``), so its models
    offer Auto only: the model's own default effort.
    """
    if provider == "telnyx":
        return ()
    if provider == "claude-code":
        return CLAUDE_EFFORTS
    if provider == "antigravity":
        return ANTIGRAVITY_EFFORTS
    if provider == "nim":
        return NIM_REASONING_EFFORTS_BY_MODEL.get(model_id, ())
    if provider == "xai":
        return xai_reasoning_efforts(model_id)
    if provider == "mistral":
        return mistral_reasoning_efforts(model_id)
    return gemini_thinking_levels(model_id)


def build_model(
    provider: Literal["nim", "mistral", "telnyx", "xai"],
    model_id: str,
    reasoning_effort: str | None = None,
    *,
    session_id: str | None = None,
) -> Model:
    """Construct the native SDK model instance for ``provider`` over lifespan-pooled clients.

    ``context_window_limit`` and ``accepted_mime_types`` read only startup-warmed metadata caches
    (zero synchronous HTTP requests on the hot path).
    """
    from context_windows import cached_context_window

    model = _provider_model(provider, model_id, reasoning_effort, session_id=session_id)
    window = cached_context_window(provider, model_id)
    if window:
        model.update_config(context_window_limit=window)
    if provider != "xai" and model.model_info.capabilities.accepted_mime_types is None:
        # Strands' "Model info": media the SDK's shared model info doesn't know the model reads reach it as a note.
        from media_capabilities import accepted_mime_types
        from strands.models import ModelCapabilities, ModelInfo

        model.update_config(model_info=ModelInfo(
            capabilities=ModelCapabilities(accepted_mime_types=accepted_mime_types(provider, model_id))))
    return model


def _provider_model(
    provider: Literal["nim", "mistral", "telnyx", "xai"],
    model_id: str,
    reasoning_effort: str | None,
    *,
    session_id: str | None = None,
) -> Model:
    from agent.api.core.provider_clients import (
        get_mistral_client_args,
        get_openai_client,
        get_xai_client,
    )

    if provider == "telnyx":
        telnyx_key = provider_api_key("telnyx")
        if not telnyx_key:
            raise ValueError("TELNYX_API_KEY is not configured.")
        if reasoning_effort:
            raise ValueError(f"{model_id} has no documented reasoning_effort values; Telnyx models run on Auto")
        from strands.models.openai import OpenAIModel

        # The SDK's OpenAI chat-completions model on the lifespan-pooled AsyncOpenAI client.
        return OpenAIModel(
            client=get_openai_client(api_key=telnyx_key, base_url=TELNYX_BASE_URL),
            model_id=model_id,
            params={"max_completion_tokens": TELNYX_MAX_OUTPUT_TOKENS},
        )

    if provider == "xai":
        api_key = provider_api_key("xai")
        if not api_key:
            raise ValueError("XAI_API_KEY is not configured.")
        from strands_xai import xAIModel

        cfg: xAIModel.xAIConfig = {"model_id": model_id}
        if session_id:
            cfg["params"] = {"conversation_id": session_id}
        if XAI_NATIVE_TOOLS_ENABLED:
            from xai_sdk.tools import code_execution, collections_search, web_search, x_search

            xai_tools = [
                web_search(enable_image_understanding=True, enable_image_search=True),
                x_search(enable_image_understanding=True, enable_video_understanding=True),
                code_execution(),
            ]
            if XAI_COLLECTION_IDS:
                xai_tools.append(collections_search(collection_ids=XAI_COLLECTION_IDS))
            cfg["xai_tools"] = xai_tools
            # https://docs.x.ai/developers/tools/citations ; strands_xai 0.6.1 `include` (L173/L402).
            cfg["include"] = ["inline_citations", "web_search_call_output", "x_search_call_output"]
        if reasoning_effort:
            supported = xai_reasoning_efforts(model_id)
            if reasoning_effort not in supported:
                raise ValueError(
                    f"{model_id} does not accept reasoning_effort={reasoning_effort!r}; "
                    + (f"supported: {', '.join(supported)}" if supported else "this model rejects the parameter")
                )
            cfg["reasoning_effort"] = reasoning_effort
        xai_client = get_xai_client(api_key=api_key)
        grok: Model = (
            xAIModel(client=xai_client, **cfg)
            if xai_client is not None
            else xAIModel(client_args={"api_key": api_key}, **cfg)
        )
        return grok

    if provider == "nim":
        nim_key = provider_api_key("nim")
        if not nim_key:
            raise ValueError("NVIDIA_NIM_API_KEY is not configured.")
        from strands.models.openai import OpenAIModel

        supported = NIM_REASONING_EFFORTS_BY_MODEL.get(model_id, ())
        if reasoning_effort and reasoning_effort not in supported:
            raise ValueError(f"{model_id} does not accept reasoning_effort={reasoning_effort!r}; "
                             + (f"supported: {', '.join(supported)}" if supported else "no efforts are documented"))
        # The SDK's OpenAI chat-completions model on the lifespan-pooled AsyncOpenAI client.
        return OpenAIModel(
            client=get_openai_client(api_key=nim_key, base_url=NVIDIA_NIM_BASE_URL),
            model_id=model_id,
            params={"reasoning_effort": reasoning_effort} if reasoning_effort else None,
        )

    mistral_key = provider_api_key("mistral")
    if not mistral_key:
        raise ValueError("MISTRAL_API_KEY is not configured.")
    from strands.models import CacheConfig
    from strands.models.mistral import MistralModel

    if reasoning_effort:
        raise ValueError(f"{model_id} runs on Auto with native Strands MistralModel")
    return MistralModel(
        client_args=get_mistral_client_args(api_key=mistral_key),
        model_id=model_id,
        cache_config=CacheConfig(),
    )


def _strip_model_prefix(name: str) -> str:
    return name.removeprefix("models/") if name.startswith("models/") else name


def list_provider_models(provider: Literal["nim", "mistral", "gemini", "telnyx", "xai"]) -> list[dict[str, str]]:
    """Live catalogue for one provider. Raises on hard failures; callers log and skip."""
    if provider == "nim":
        if not provider_api_key("nim"):
            return []
        from openai import OpenAI

        with OpenAI(api_key=provider_api_key("nim"), base_url=NVIDIA_NIM_BASE_URL) as client:
            return [{"id": item.id, "owned_by": getattr(item, "owned_by", None) or "nvidia", "provider": "nim"}
                    for item in client.models.list()]

    if provider == "xai":
        if not provider_api_key("xai"):
            return []
        from xai_sdk import Client

        client = Client(api_key=provider_api_key("xai"))
        models = []
        for item in client.models.list_language_models():
            model_id = _strip_model_prefix(getattr(item, "name", "") or "")
            if model_id:
                models.append({"id": model_id, "owned_by": "xai", "provider": "xai"})
        return models

    if provider == "telnyx":
        if not provider_api_key("telnyx"):
            return []
        from openai import OpenAI

        with OpenAI(api_key=provider_api_key("telnyx"), base_url=TELNYX_BASE_URL) as client:
            return [{"id": item.id, "owned_by": item.owned_by, "provider": "telnyx"}
                    for item in client.models.list()
                    if (getattr(item, "task", None) or TELNYX_CHAT_TASK) == TELNYX_CHAT_TASK]

    if provider == "gemini":
        if not provider_api_key("gemini"):
            return []
        from google import genai

        google = genai.Client(api_key=provider_api_key("gemini"))
        models = []
        for item in google.models.list():
            model_id = _strip_model_prefix(getattr(item, "name", "") or "")
            actions = getattr(item, "supported_actions", None) or []
            if not model_id.startswith(("gemini", "gemma")):
                continue
            if actions and "generateContent" not in actions:
                continue
            models.append({"id": model_id, "owned_by": "google", "provider": "gemini"})
        return models or [
            {"id": model_id, "owned_by": "google", "provider": "gemini"}
            for model_id in GEMINI_FALLBACK_MODELS
        ]

    if not provider_api_key("mistral"):
        return []
    from mistralai.client import Mistral

    mistral = Mistral(api_key=provider_api_key("mistral"))
    payload = mistral.models.list()
    items = getattr(payload, "data", None) or []
    mistral_models = []
    for item in items:
        mistral_id = getattr(item, "id", None) or getattr(item, "name", None)
        if not mistral_id:
            continue
        owned_by = getattr(item, "owned_by", None) or "mistral"
        mistral_models.append({"id": str(mistral_id), "owned_by": str(owned_by), "provider": "mistral"})
    return mistral_models or [
        {"id": model_id, "owned_by": "mistral", "provider": "mistral"}
        for model_id in MISTRAL_FALLBACK_MODELS
    ]
