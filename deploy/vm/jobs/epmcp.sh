# Read only: which electron-playwright-mcp the server's build folders and backups hold (version, git commit if any, newest
# files, a hash of the source), how they differ, what the running containers have installed, and the build files.
tree_hash() { (cd "$1" && find . -type f -not -path '*/node_modules/*' -not -path '*/dist/*' -not -path '*/.git/*' -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16); }
for d in ren/electron-playwright-mcp browser/electron-playwright-mcp backup-*/ren/electron-playwright-mcp backup-*/browser/electron-playwright-mcp \
  backup-*/electron-playwright-mcp; do
  [ -d "$d" ] || continue
  echo "== $d hash=$(tree_hash "$d")"
  grep -m 1 -h '^version' "$d/pyproject.toml" 2>/dev/null || true
  grep -m 1 -h '"version"' "$d/package.json" 2>/dev/null || true
  [ -d "$d/.git" ] && git -C "$d" log -1 --format='git %H %ci %s' 2>/dev/null || true
  find "$d" -type f -not -path '*/node_modules/*' -not -path '*/.git/*' -printf '%TY-%Tm-%Td %TH:%TM %p\n' | sort -r | head -n 3
done
echo "== ren vs the rollback backup (taken 21:39 UTC)"
diff -rq -x node_modules -x dist -x .git ren/electron-playwright-mcp backup-20261222-rollback/ren/electron-playwright-mcp || true
echo "== browser vs the rollback backup"
diff -rq -x node_modules -x dist -x .git browser/electron-playwright-mcp backup-20261222-rollback/browser/electron-playwright-mcp || true
echo "== installed in the running containers"
docker exec emrys-ren-1 pip show electron-playwright-mcp 2>&1 | grep -E '^(Name|Version|Location)' || true
docker exec emrys-browser-1 sh -c 'cat /opt/app/electron-playwright-mcp/package.json' 2>/dev/null | grep -m 2 -E '"(name|version)"' || true
echo "== /opt/emrys/ren and browser (names)"
ls -la ren browser
echo "== browser/Dockerfile CMD and REN_COMMIT"
grep -nE '^(CMD|ARG REN_COMMIT)' browser/Dockerfile
echo "== ren/Dockerfile"
cat ren/Dockerfile
