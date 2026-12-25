# Read only, no model and no storage request: what Oubli did in order from 04:21:50 to 04:22:50 and from 05:13:50 to 05:16:30
# UTC on 2026-12-25, runs of the same request folded, to see what starts the reading of every saved conversation.
docker logs -t emrys-ren-1 > /tmp/storage-round.log 2>&1
cd /tmp
for w in "04:21:50 04:23:00" "05:13:50 05:16:40"; do set -- $w; echo "== $1 to $2"
awk -v a="2026-12-25T$1" -v b="2026-12-25T$2" '$1>=a && $1<b' storage-round.log | grep -aE 'HTTP Request|"(GET|POST|PUT) /|WARNING|ERROR' | grep -avE 'reasoningContent|OPTIONS|xai model' \
 | sed -E 's/%2F/\//g; s/^.{11}(.{8})[^ ]*/\1/; s/INFO:httpx:HTTP Request: //; s/IAMRonHIT\/RonBrowserRebuildBucket/B/; s/https:\/\/huggingface.co//; s/[0-9a-f]{58}([0-9a-f]{6})/U\1/; s/"HTTP[^"]*"//; s/user_id=[0-9a-f-]*/u/; s/[0-9]{8}T[0-9]+/N/g; s/\?.*limit.*//' | cut -c1-170 \
 | awk '{t=$1; $1=""; k=$0; if(k!=p){ if(n>1) print "      x" n; print t k; n=1; p=k } else n++}' | head -n 150
done
rm -f storage-round.log
