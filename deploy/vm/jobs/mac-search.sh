# The search settings of Oubli on the owner's Mac, encrypted with Oubli's pass, so no log holds them:
#   openssl enc -d -aes-256-cbc -pbkdf2 -a -A -pass env:PASS
host=$(sed -n 's/^REN_HOST=//p' .env)
PASS=$(sed -n 's/^EMRYS_GEMINI_TOKEN=//p' computer.env)
[ -n "$host" ] && [ -n "$PASS" ] && [ -s conf/quickwit-users ] || { echo "missing settings: run build first"; exit 1; }
export PASS
openssl enc -aes-256-cbc -pbkdf2 -a -A -pass env:PASS <<EOF
RON_CRAWL4AI_URL=https://crawl4ai.$host
$(grep '^CRAWL4AI_API_TOKEN=' crawl4ai.env)
RON_QUICKWIT_URL=https://oubli:$(sed -n 's/^QUICKWIT_PASSWORD=//p' quickwit.env)@quickwit.$host
MISTRAL_MAX_RETRIES=0
EOF
echo
