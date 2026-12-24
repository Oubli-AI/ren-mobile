# Unbilled: asks Anthropic's token counting endpoint (free, docs.claude.com/en/docs/build-with-claude/token-counting)
# whether a request with Claude's own web_search and a function tool also named web_search is accepted. Uses the key in
# Oubli's (ren) container; prints only each case's status and error message.
docker exec -i emrys-ren-1 python - <<'PY'
import anthropic, os
client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
hosted = {"type": "web_search_20250305", "name": "web_search"}
ours = {"name": "web_search", "description": "Search the web.", "input_schema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}
for label, tools in (("Claude's own only", [hosted]), ("ours only", [ours]), ("both", [hosted, ours])):
    try:
        count = client.messages.count_tokens(model="claude-opus-5-5", messages=[{"role": "user", "content": "hi"}], tools=tools)
        print(f"{label}: accepted ({count.input_tokens} input tokens)")
    except anthropic.APIStatusError as error:
        print(f"{label}: {error.status_code} {error.message}")
PY
