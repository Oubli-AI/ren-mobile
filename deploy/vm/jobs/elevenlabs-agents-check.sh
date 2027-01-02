# Asks ElevenLabs' real API what the model picker asks of it (ren's agent/api/endpoints/elevenlabs_agents.py, at the commit
# below): whether Oubli's key may read the owner's two agents, and keep a person's pick, settle it with a change of the
# owner's, and open a conversation on it. All but the reading happens on two agents made for this and deleted at the end.
# Starts no conversation and prints no key, link or token. The key is ren.env's, which ren itself may not run on yet
# (elevenlabs-agents-key.sh).
ELEVENLABS_AGENTS_API_KEY=$(sed -n 's/^ELEVENLABS_AGENTS_API_KEY=//p' ren.env)
export ELEVENLABS_AGENTS_API_KEY
docker exec -e ELEVENLABS_AGENTS_API_KEY -i emrys-ren-1 python - <<'PY'
import asyncio
import base64
import sys
import types
import urllib.parse
import urllib.request

from elevenlabs.core.api_error import ApiError
from elevenlabs.types import ConversationalConfig

COMMIT = "76f30800ca40adec65b59d75103e439aae56d3b2"
SOURCE = f"https://raw.githubusercontent.com/Oubli-AI/ren/{COMMIT}/agent/api/endpoints/elevenlabs_agents.py"
picker = types.ModuleType("elevenlabs_agents")
sys.modules[picker.__name__] = picker
with urllib.request.urlopen(SOURCE) as answer:
    exec(compile(answer.read(), "elevenlabs_agents.py", "exec"), picker.__dict__)
conversational = picker.elevenlabs().conversational_ai
agents = conversational.agents

OWN_ORDER = {"preference": "override", "order": ["gemini-4-neon", "gemini-4-hydrogen"]}
OWNERS = {
    "text": {"conversation": {"text_only": True}, "agent": {"prompt": {
        "prompt": "First words.", "llm": "gpt-6.2-sol", "reasoning_effort": "max", "cascade_timeout_seconds": 15, "backup_llm_config": OWN_ORDER}}},
    "voice": {"realtime_model": "eleven_realtime_v1_max", "agent": {"prompt": {
        "prompt": "First words.", "llm": "gpt-6-astra", "backup_llm_config": OWN_ORDER}}},
}
# Every kind of pick: a level and Fast, a model without levels, backups in ElevenLabs' order, in one's own, and off; for voice
# a model of its own, the smaller realtime model, and back.
PICKS = {
    "text": [
        {"llm": "gpt-5.5", "reasoning_effort": "xhigh", "service_tier": "fast", "cascade_timeout_seconds": 2, "backup_llm_config": {"preference": "default"}},
        {"llm": "claude-haiku-4-5", "cascade_timeout_seconds": 6, "backup_llm_config": {"preference": "disabled"}},
    ],
    "voice": [
        {"llm": "gemini-4-argon", "reasoning_effort": "low", "service_tier": "standard", "cascade_timeout_seconds": 4, "backup_llm_config": OWN_ORDER},
        {"llm": "gemini-4-argon", "reasoning_effort": "low", "service_tier": "standard", "cascade_timeout_seconds": 4, "backup_llm_config": OWN_ORDER,
         "realtime_model": "eleven_realtime_v1_mini"},
    ],
}


async def check() -> None:
    for kind, agent_id in picker.AGENTS.items():
        owners = await agents.get(agent_id)
        print(f"the owner's {kind} agent: role {owners.access_info and owners.access_info.role}, kept in versions {bool(owners.version_id)}")
    made = {}
    try:
        for kind, config in OWNERS.items():
            created = await agents.create(
                name=f"Oubli {kind} check (temporary)", enable_versioning=True, conversation_config=ConversationalConfig.model_validate(config))
            made[kind] = picker.AGENTS[kind] = created.agent_id
            print(f"{kind}: made {created.agent_id}")
        for kind, picks in PICKS.items():
            before = await picker.agent(kind, "check")
            print(f"{kind}: {len(before.models)} models, realtime {before.realtime}, nothing picked yet {before.mine == before.default}")
            for wanted in [*picks, before.default.model_dump()]:
                settings = picker.Settings.model_validate(wanted)
                try:
                    await picker.pick(kind, picker.Pick(user_id="check", settings=settings))
                except ApiError as error:
                    print(f"{kind}: pick of {settings.realtime_model or settings.llm} refused: {error.status_code} {error.body}")
                    continue
                kept = (await picker.agent(kind, "check")).mine
                print(f"{kind}: pick of {settings.realtime_model or settings.llm} kept {kept == settings}", "" if kept == settings else f"{settings!r} became {kept!r}")
            version = await picker._version(kind, "check")
            for name, value in (await picker.session(kind, "check")).items():
                if kind == "text":
                    link = urllib.parse.urlsplit(value)
                    where = f"{link.scheme}, on this version {[version] in urllib.parse.parse_qs(link.query).values()}"
                else:
                    claims = value.split(".")[1]
                    where = f"on this version {version.encode() in base64.urlsafe_b64decode(claims + '=' * (-len(claims) % 4))}"
                print(f"{kind}: {name} given, {where}")
        text = made["text"]
        mine = picker.Settings.model_validate(PICKS["text"][0])
        await picker.pick("text", picker.Pick(user_id="check", settings=mine))
        version = await picker._version("text", "check")
        _ = await agents.update(text, conversation_config=ConversationalConfig.model_validate(
            {"agent": {"prompt": {"prompt": "Other words.", "llm": "gpt-5.4", "reasoning_effort": "low", "service_tier": "standard"}}}))
        for _ in range(30):
            branch = next(branch for branch in (await agents.branches.list(text)).results if branch.id == version)
            attempt = branch.sync_status and branch.sync_status.last_attempt
            if attempt and attempt.outcome != "succeeded":
                break
            await asyncio.sleep(2)
        print(f"the owner changed the same settings: ElevenLabs says {attempt and attempt.outcome}")
        after = await picker.agent("text", "check")
        words = (await agents.get(text, branch_id=version)).conversation_config.agent.prompt.prompt
        print(f"the pick is kept {after.mine == mine}, the owner's new words are in it {words == 'Other words.'}, the new default is {after.default.llm}")
        tip = (await agents.get(text)).version_id
        for number in range(250):
            try:
                _ = await agents.branches.create(text, parent_version_id=tip, name=f"Oubli person{number}", description="Check.")
            except ApiError as error:
                print(f"refused after {number} more versions: {error.status_code} {error.body}")
                break
        else:
            print("250 more versions made, none refused")
        print(f"the first version is still found {await picker._version('text', 'check') == version}, and the next {bool(await picker._version('text', 'person0'))}")
    finally:
        for kind, agent_id in made.items():
            await agents.delete(agent_id)
            print(f"{kind}: {agent_id} deleted")


async def main() -> None:
    async with asyncio.timeout(1200):
        await check()


asyncio.run(main())
PY
