# Read only: for the last three hours' chats, when each message came, when the server had the model's request ready, and when
# the model began to answer. No words of the chats, no keys. The journal outlives a restart.
journalctl CONTAINER_NAME=emrys-ren-1 --since "3 hours ago" -o short-iso-precise --no-pager 2>/dev/null |
  grep -aE '"POST /*chat|reasoningContent from another|previously injected skills|HTTP Request: POST https://[^ ]*(mistral|nvidia|x\.ai|googleapis|telnyx|deepseek)[^"]*"HTTP/1.1 200' |
  sed -E 's/^.{11}([0-9:.]{12})[^ ]* [^ ]+ [^ ]+ /\1 /' | cut -c1-130 | tail -n 130
