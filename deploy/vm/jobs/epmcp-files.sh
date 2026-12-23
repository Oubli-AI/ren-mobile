# Read only: for the audit of electron-playwright-mcp, every file that differs (build output included) between the copy in
# the backup of 2026-12-22 and the one the server builds from now, and src/electron/index.ts of both in full.
old=backup-20261222-rollback/ren/electron-playwright-mcp new=ren/electron-playwright-mcp
echo "== files that differ, build output included (installed packages left out)"
diff -rq -x node_modules -x .venv -x __pycache__ -x .git "$old" "$new" || true
echo "== $old/src/electron/index.ts"
cat "$old/src/electron/index.ts"
echo "== $new/src/electron/index.ts"
cat "$new/src/electron/index.ts"
