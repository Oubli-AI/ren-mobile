# Puts the key of the ElevenLabs workspace the owner's agents are in, which the agents' webhooks already run on, in ren.env
# under a name of its own, for the model picker (ren's agent/api/endpoints/elevenlabs_agents.py). Vibe's key belongs to another
# workspace, and ELEVENLABS_API_KEY itself would turn on the music tools of every agent. Restarts nothing: ren reads its file
# when it is next created. Prints no key.
umask 077
key=$(docker compose exec -T hooks printenv ELEVENLABS_API_KEY)
[ -n "$key" ] || { echo "the webhooks run without an ElevenLabs key"; exit 1; }
if grep -q '^ELEVENLABS_AGENTS_API_KEY=.' ren.env; then echo "ren.env already holds ELEVENLABS_AGENTS_API_KEY"; exit 0; fi
cp -p ren.env "ren.env.before-elevenlabs-agents-$(date -u +%Y%m%dT%H%M%SZ)"
[ -z "$(tail -c 1 ren.env)" ] || echo >> ren.env
printf 'ELEVENLABS_AGENTS_API_KEY=%s\n' "$key" >> ren.env
echo "ren.env holds ELEVENLABS_AGENTS_API_KEY: $(grep -c '^ELEVENLABS_AGENTS_API_KEY=.' ren.env) line, $(printf %s "$key" | wc -c) characters"
