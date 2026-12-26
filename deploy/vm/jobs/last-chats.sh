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
echo "== the last 10 minutes with a chat message: every line, storage requests counted, the page's own polling left out"
last=$(journalctl CONTAINER_NAME=emrys-ren-1 --since -3h -o short-unix --no-pager 2>/dev/null | grep -aE '"POST /+chat' | tail -n 1 | cut -d. -f1)
[ -z "$last" ] || journalctl CONTAINER_NAME=emrys-ren-1 --since "@$((last - 480))" --until "@$((last + 300))" -o short-iso --utc --no-pager 2>/dev/null \
  | sed -E 's/^([0-9-]+)T([0-9:]{8})[^ ]* [^ ]+ [^ ]+ /\2 /; s#https://[a-z]+\.supabase\.co/rest/v1/#DB:#; s#https://huggingface\.co/api/buckets/[^ ]*/(tree|paths-info|batch|resolve|xet-read-token)[^ ]*#HF:\1#' \
  | grep -avE 'HF:|huggingface|515340c1|agent_schedules|grid_bots|debug_error_string|StatusCode|details =|OAuth|oauth|^[0-9:]+ *$|/models "HTTP' | hide | sed -E 's/[0-9a-f]{8}-[0-9a-f-]{27}/ID/g' | cut -c1-230 | uniq | tail -n 260
