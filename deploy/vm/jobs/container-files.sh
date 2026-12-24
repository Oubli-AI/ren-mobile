# Read only: which files Oubli's container (ren) holds that no volume keeps (`docker diff`), so an update would lose them:
# counted by folder, with sizes, then the names of those that aren't caches. Also which of the settings that keep such
# folders the env files have (names only). Prints no file contents, env values or tokens.
list=$(mktemp)
docker diff emrys-ren-1 | sed -n 's/^[AC] //p' \
  | docker exec -i emrys-ren-1 sh -c 'while IFS= read -r f; do [ -f "$f" ] && stat -c "%s %n" "$f"; done; true' > "$list"
echo "== files by folder (MB, files, folder)"
awk '{ size = $1; sub(/^[0-9]+ /, ""); n = split($0, p, "/"); d = ""; for (i = 2; i < n && i < 6; i++) d = d "/" p[i]; s[d] += size; c[d]++ }
  END { for (d in s) printf "%.1f\t%d\t%s\n", s[d] / 1e6, c[d], d }' "$list" | sort -rn | head -n 60
echo "== files that aren't caches"
grep -vE '/\.cache/|__pycache__|\.pyc$|/node_modules/|/ms-playwright/|^[0-9]+ /tmp/|/\.npm/' "$list" | head -n 200 || true
echo "== settings"
grep -hoE '^(RON_BUILD_ROOT|RON_FIRECRAWL_MCP|RON_FIRECRAWL_OAUTH_DIR|RON_AGENT_SANDBOX_ROOT|RON_HF_BLOB_CACHE_DIR)=' ren.env search.env || echo "none set"
rm -f "$list"
