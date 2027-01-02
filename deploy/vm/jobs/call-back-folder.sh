# Read only: the folder the ElevenLabs agents' background tasks are kept in (computer/hooks.py), as the webhooks' own user sees
# it: who that user is, who owns the home and each folder on the way, and whether the first one that exists can be written, which
# is all hooks.py needs to make the rest. Also which of Oubli's env files hold an Anthropic key, by file name only.
docker exec -i emrys-hooks-1 sh -s <<'SH'
id
for dir in /config /config/workspace /config/workspace/jobs; do
  ls -ld "$dir" 2> /dev/null || echo "$dir: missing"
  [ ! -e "$dir" ] || { [ -w "$dir" ] && echo "$dir: writable" || echo "$dir: NOT writable"; }
done
ls -A /config/workspace 2> /dev/null | wc -l | sed 's/$/ entries in the workspace/'
SH
docker inspect --format '{{.Name}} {{range .Mounts}}{{.Name}}:{{.Destination}} rw={{.RW}} {{end}}' emrys-hooks-1 emrys-computer-1 emrys-laptop-1
echo "== env files with an Anthropic key"
grep -l '^ANTHROPIC_API_KEY=.' ./*.env 2> /dev/null || echo none
