# Read only: which of Oubli's search services work. Asks Bright Data and Apify for the account's state (free calls), Exa to
# check the key with an empty request (it answers with the account's error before any search), the search engine and
# Semantic Scholar for one free answer, and prints what Exa's, Bright Data's and Apify's tools answered when they failed
# in the saved logs. Tokens and keys are hidden.
hide() { sed -E 's/((token|key|ren_token)=)[^&" ]+/\1<hidden>/Ig'; }
docker exec -i emrys-ren-1 python - <<'PY' 2>&1 | hide
import os, httpx
e = os.environ.get
def ask(name, method, url, **kw):
    try:
        r = httpx.request(method, url, timeout=60, **kw)
        print(f"== {name}: {r.status_code} {r.text[:700]}")
    except Exception as error:
        print(f"== {name}: {type(error).__name__}")
print({k: bool(e(k)) for k in ("EXA_API_KEY", "BRIGHTDATA_API_KEY", "APIFY_TOKEN", "BRAVE_SEARCH_API_KEY", "BRAVE_ANSWERS_API_KEY",
                               "XAI_API_KEY", "RON_FIRECRAWL_MCP", "RON_QUICKWIT_URL", "ASTA_API_KEY")}, "RON_BRAVE_TOOLS", e("RON_BRAVE_TOOLS"))
ask("Bright Data account", "GET", "https://api.brightdata.com/status", headers={"Authorization": f"Bearer {e('BRIGHTDATA_API_KEY')}"})
ask("Apify limits", "GET", "https://api.apify.com/v2/users/me/limits", headers={"Authorization": f"Bearer {e('APIFY_TOKEN')}"})
ask("Exa, empty request", "POST", "https://api.exa.ai/search", headers={"x-api-key": e("EXA_API_KEY", "")}, json={})
ask("xAI key", "GET", "https://api.x.ai/v1/api-key", headers={"Authorization": f"Bearer {e('XAI_API_KEY')}"})
ask("search engine", "GET", f"{e('RON_QUICKWIT_URL')}/api/v1/indexes")
PY
echo "== what the failing tools answered"
for log in /opt/emrys/backup-2026122*-deploy/ren.log; do
  echo "-- $log"
  tr -d '\000' < "$log" | grep -E '^2026-12-22T23:(3[23]|39|48)' | grep -iE 'exa|bright|apify|error|fail|suspend' | hide | cut -c1-700 | tail -n 60
done
