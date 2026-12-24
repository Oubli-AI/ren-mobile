# Read-only: whether OpenCode, which builds the apps the Context Agent suggests, runs on Oubli's computer (Tim,
# 2026-12-24). Prints the computer container's state, where `opencode` is on its PATH, its version and the config the
# laptop's home gives it; changes nothing.
docker compose ps -a computer laptop
docker compose exec -T computer sh -c 'command -v opencode && opencode --version; ls -la /config/.opencode/bin 2>&1 | head; ls -la /config/.config/opencode 2>&1 | head; ls /config/workspace 2>&1 | head -40'
