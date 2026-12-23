# Read only: says which of Oubli's search settings its env files set (names only, never values), and whether its xAI key
# is the one whose SHA-256 is below (Tim's key of 2026-12-23).
for name in RON_SEARCH_PROVIDER RON_SEARCH_AGENT_MODEL RON_SEARCH_SHOPPING_MODEL XAI_API_KEY; do
  where=$(grep -l "^$name=" ren.env search.env 2> /dev/null | tr '\n' ' ' || true)
  echo "$name: ${where:-not set}"
done
key=$(sed -n 's/^XAI_API_KEY=//p' ren.env search.env 2> /dev/null | head -n 1)
[ "$(printf %s "$key" | sha256sum | cut -c1-64)" = 94c1d24ec8aa91f29bec3eefb7a480eecadc1ed910570ccc2af9a68b402b98b1 ] && echo "xAI key: Tim's new one" || echo "xAI key: NOT the new one"
