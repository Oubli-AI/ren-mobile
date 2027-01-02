# Puts Oubli's xAI key among the secrets of the ElevenLabs workspace the owner's agents are in, where Brave's keys already
# are: ElevenLabs sends it to xAI when a person picks Grok for one of them (ren's agent/api/endpoints/elevenlabs_agents.py,
# https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm). Run it again when the key changes: it renews the
# same secret. Changes no agent, restarts nothing, and prints the secret's id, never a key.
docker exec -i emrys-ren-1 python - <<'PY'
import os

from elevenlabs import ElevenLabs
from elevenlabs.core.api_error import ApiError

NAME = "XAI_API_KEY"
key = os.environ[NAME]
secrets = ElevenLabs(api_key=os.environ["ELEVENLABS_AGENTS_API_KEY"]).conversational_ai.secrets
try:
    kept = next((secret.secret_id for secret in secrets.list(search=NAME).secrets if secret.name == NAME), None)
    saved = secrets.update(kept, name=NAME, value=key) if kept else secrets.create(name=NAME, value=key)
except ApiError as error:  # Its answer can repeat what was sent.
    raise SystemExit(f"ElevenLabs refused: {error.status_code} {str(error.body).replace(key, 'the key')}") from None
print("renewed" if kept else "made", saved.name, saved.secret_id)
PY
