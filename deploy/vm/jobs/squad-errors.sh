# Read only, no model and no storage request: every error Oubli logged around the Squad run started 04:24 UTC on 2026-12-25, in
# order, and whether storage reads each saved conversation once or again and again.
docker logs -t emrys-ren-1 > /tmp/squad-errors.log 2>&1
cd /tmp
echo "== files storage opened: how many different ones, and how often each"
grep -aoE 'HTTP Request: HEAD https://huggingface.co/[^ ?"]*memory%2Ftranscripts[^ ?"]*' squad-errors.log | sort | uniq -c | awk '{n[$1]++; t+=$1} END{for(k in n) print n[k], "files opened", k, "times"; print t, "in all"}'
echo "== per 5 minutes: opened for the first time, opened again"
grep -aE 'HTTP Request: HEAD https://huggingface.co/[^ ?"]*memory%2Ftranscripts' squad-errors.log | awk '{b=substr($1,12,4) (substr($1,16,1)<5?0:5); if(seen[$5]++) r[b]++; else f[b]++; k[b]=1} END{for(b in k) print b, "first", f[b]+0, "again", r[b]+0}' | sort
echo "== refusals: first and last"
grep -a '429 Too Many' squad-errors.log | sed -n '1p;$p' | cut -c1-200
echo "== memory searches (listing all saved conversations)"
grep -aE 'tree/[^ ]*transcripts%2F(\?| )' squad-errors.log | cut -c12-20 | tr '\n' ' '
echo; echo "== warnings and errors 03:31 on, not storage refusals or the model list"
grep -anE 'WARNING|ERROR|exception=|failed|Error:' squad-errors.log | grep -avE 'huggingface_hub|HTTP Error 429|reasoningContent|xai model list|HTTP Request|ASGI|Rate limited|HfHubHTTP|StorageError|HTTPStatusError|raise |File "|trafilatura|OAuth|oauth' | sed -E 's/^([0-9]+):.{11}(.{8})[^ ]*/\1 \2/' | cut -c1-420 | tail -n 70
echo "== lines naming the runs"
grep -aE 'dr-(8de32dd851c944fe|b401fd9083b34e7b)' squad-errors.log | grep -av 'GET /' | cut -c12-300 | head -n 30
rm -f squad-errors.log
