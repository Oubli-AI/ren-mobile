# Read only: every file that differs between the electron-playwright-mcp copy in the backup of 2026-12-22 and the one
# the server builds from now, build output included (installed packages left out).
diff -rq -x node_modules -x .venv -x __pycache__ -x .git backup-20261222-rollback/ren/electron-playwright-mcp ren/electron-playwright-mcp || true
diff -rq -x node_modules -x .venv -x __pycache__ -x .git backup-20261222-rollback/browser/electron-playwright-mcp browser/electron-playwright-mcp || true
