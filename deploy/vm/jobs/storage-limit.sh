# Read only, no model and no storage request: when Hugging Face refused Oubli's storage requests (429), what asked for
# them, which of Oubli's addresses failed, and how the tracebacks ended.
docker logs -t emrys-ren-1 > /tmp/storage-limit.log 2>&1
cd /tmp
echo "== refused by Hugging Face, per 5 minutes"
grep -a 'HTTP Error 429' storage-limit.log | awk '{print substr($1,1,15) (substr($1,16,1)<5?0:5)}' | sort | uniq -c
echo "== refused, by what was asked"
grep -a 'HTTP Error 429' storage-limit.log | grep -aoE '(GET|POST|HEAD|PUT|DELETE) https://huggingface.co/[^ ?]*' | sed -E 's/[0-9a-f-]{24,}/ID/g' | sort | uniq -c | sort -rn | head -n 15
echo "== logged requests to Hugging Face, per hour"
grep -aE 'HTTP Request: [A-Z]+ https://huggingface.co' storage-limit.log | awk '{print substr($1,1,13)}' | sort | uniq -c
echo "== Oubli's own answers with an error, by address"
grep -aE '" 5[0-9][0-9]' storage-limit.log | grep -aoE '"(GET|POST|PATCH|PUT|DELETE) [^ ?"]*[^"]*" 5[0-9][0-9]' | sed -E 's/\?[^ ]*//; s/[0-9a-f-]{24,}/ID/g' | sort | uniq -c | sort -rn | head -n 20
echo "== last lines of errors"
grep -aoE ' ([A-Za-z_]+\.)*[A-Za-z_]+(Error|Exception|Timeout|Refused)[:(].*' storage-limit.log | cut -c1-170 | sed -E 's/[0-9a-f-]{24,}/ID/g; s/Request ID.*//' | sort | uniq -c | sort -rn | head -n 25
echo "== Oubli's addresses asked most in the last 30 minutes"
docker logs --since 30m emrys-ren-1 2>&1 | grep -aoE '"(GET|POST|PATCH|PUT|DELETE) [^ ?"]*' | sed -E 's/[0-9a-f-]{24,}/ID/g' | sort | uniq -c | sort -rn | head -n 25
echo "== last 40 lines, shortened"
tail -n 40 storage-limit.log | cut -c12-200
rm -f storage-limit.log
