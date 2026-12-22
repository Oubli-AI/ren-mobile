# Read only: the source difference between the electron-playwright-mcp copy in the backup of 2026-12-22 (Dec 21 10:46)
# and the one the server builds from now (ren/), without installed packages or build output.
diff -ru -x node_modules -x dist -x .git -x .venv -x __pycache__ \
  backup-20261222-rollback/ren/electron-playwright-mcp ren/electron-playwright-mcp || true
