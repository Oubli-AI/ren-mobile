# Creates Oubli again on the env files as they are now, with the containers that share its network or its keys (its browser,
# God's Eye View, Squad's rooms), on the images they already run. Then checks, for free, that they have the owner's Gemini
# key (2026-12-26) and that Google lists the models Oubli uses it for.
want=9598a2d9b0cf218d5083d9b872de0eef72751fbbb2a92d1bd4913360f46928fb
docker compose --profile rooms up -d --no-build --no-deps --force-recreate ren browser globe rooms
sleep 45
docker compose --profile rooms ps ren browser globe rooms
for service in ren rooms globe; do
  for name in GEMINI_API_KEY GOOGLE_API_KEY; do
    value=$(docker exec "emrys-$service-1" printenv "$name" || true)
    [ -n "$value" ] || continue
    [ "$(printf %s "$value" | sha256sum | cut -c1-64)" = "$want" ] && echo "$service: $name is the new key" || echo "$service: $name is another key"
  done
done
docker compose exec -T ren python - <<'PY'
from google import genai

from agent.api.core import config

client = genai.Client(api_key=config.GEMINI_API_KEY)
for model in (config.GEMINI_DEFAULT_MODEL, "gemini-live-1", "gemini-live-duplex-1", "genie-4", "lyria-3.5", "lyria-realtime-exp"):
    try:
        print("Google has", client.models.get(model=model).name)
    except Exception as error:
        print("Google refused", model, str(error)[:200])
print("text tokens counted:", client.models.count_tokens(model=config.GEMINI_DEFAULT_MODEL, contents="hello").total_tokens)
PY
