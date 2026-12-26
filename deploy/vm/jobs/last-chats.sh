# Read only, no model and no storage request: from the host's journal, which outlives a restart, the last 3 hours of chat
# messages with their answer's status, the model each used, every request to a model, and Oubli's warnings and errors.
# Prints no messages, env files or tokens.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
log=$(mktemp)
journalctl CONTAINER_NAME=emrys-ren-1 --since -3h -o short-iso --utc --no-pager 2>/dev/null | sed -E 's/^([0-9-]+)T([0-9:]{8})[^ ]* [^ ]+ [^ ]+ /\2 /' > "$log"
echo "== warnings and errors, how often"
grep -aE ' (WARNING|ERROR)[: ]' "$log" | cut -c10-190 | sed -E 's/[0-9a-f-]{24,}/ID/g' | sort | uniq -c | sort -rn | head -n 25
echo "== in order: chat messages, models, requests to models, errors"
grep -aE '"POST /+(chat|bidi)|/bidi|model_id=<|model=<|HTTP Request: POST https://[^ ]*(nvidia|mistral|x\.ai|googleapis|anthropic|openai|telnyx|deepseek|elevenlabs)| ERROR|WARNING:agent|grpc|PERMISSION|Error: ' "$log" \
  | grep -avE 'oauth|OAuth|/settings' | hide | cut -c1-240 | tail -n 120
rm -f "$log"
