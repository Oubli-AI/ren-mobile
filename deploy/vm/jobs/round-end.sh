# Read only, no model and no storage request: how the memory job's round of 04:22 UTC on 2026-12-25 ended, what Oubli has done
# since 05:14, and what xAI answered the Squad run's two Grok helpers.
docker logs -t emrys-ren-1 > /tmp/round-end.log 2>&1
cd /tmp
echo "== Grok's answers"
grep -a -A6 'subagent failed: <AioRpcError' round-end.log | cut -c12-330
echo "== the memory job: files written or moved, by minute"
grep -aE 'dreaming|memory%2F(dreams|journal)%2F[^?]|dreams-pending' round-end.log | grep -a 'T0[45]:' | awk '{print substr($1,12,5)}' | uniq -c | tail -n 40
echo "== since 05:14, by minute: model requests, storage requests, refused"
awk '$1>="2026-12-25T05:14" { m=substr($1,12,5); s[m]=1 } $1>="2026-12-25T05:14" && /POST https:\/\/api.mistral.ai/ {a[m]++} $1>="2026-12-25T05:14" && /HTTP Request.*huggingface.co/ {h[m]++} $1>="2026-12-25T05:14" && /HTTP Error 429/ {r[m]++} END {for(k in s) print k, a[k]+0, h[k]+0, r[k]+0}' round-end.log | sort
echo "== since 05:14, what apps did (no reads)"
awk '$1>="2026-12-25T05:14"' round-end.log | grep -aE '"(POST|PATCH|DELETE) /' | cut -c12-160 | tail -n 15
rm -f round-end.log
