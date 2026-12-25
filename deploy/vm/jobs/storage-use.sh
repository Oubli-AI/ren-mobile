# Read only, no model and no storage request: what Oubli asks of its storage (Hugging Face), per 5 minutes and by file,
# and the model a request went to beside each run's helpers.
docker logs -t emrys-ren-1 > /tmp/storage-use.log 2>&1
cd /tmp
echo "== storage requests per 5 minutes"
grep -aE 'HTTP Request: [A-Z]+ https://huggingface.co' storage-use.log | awk '{print substr($1,12,4) (substr($1,16,1)<5?0:5), $4}' | sort | uniq -c
echo "== by address, since 04:00"
grep -a 'T0[45]:' storage-use.log | grep -aoE 'HTTP Request: [A-Z]+ https://huggingface.co/[^ ?"]*' | sed -E 's/%2F/\//g; s/[0-9a-f]{64}/USER/; s/IAMRonHIT\/RonBrowserRebuildBucket/B/; s/huggingface.co//' | sed -E 's/(dr|agent)-[0-9a-f-]{16,36}/\1-ID/g; s/[0-9]{4,}[0-9T-]*/N/g; s/[0-9a-f-]{32,36}/ID/g' | cut -c1-190 | sort | uniq -c | sort -rn | head -n 45
echo "== by run or chat, since 04:00"
grep -a 'T0[45]:' storage-use.log | grep -a 'https://huggingface.co' | grep -aoE '(dr|agent|context)-[0-9a-f-]{16,36}' | sort | uniq -c | sort -rn | head -n 15
echo "== five of each, plain"
for m in HEAD POST GET; do grep -a "HTTP Request: $m https://huggingface.co" storage-use.log | tail -n 200 | awk 'NR%40==0' | cut -c12-330; done
echo "== copies of the main program"
docker top emrys-ren-1 -eo pid,etime,pcpu,args | cut -c1-140 | head -n 40
rm -f storage-use.log
