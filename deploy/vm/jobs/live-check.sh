# Read only, no model: whether Oubli's own Crawl4AI client connects and reads one page, the server's memory, the requests
# to models since Oubli started, and which tracing settings Oubli has (names only).
docker compose exec -T ren python - <<'PY' 2>&1 | grep -avE '^(INFO|DEBUG)' | cut -c1-300
from agent.api.core.web_tools import crawl4ai_clients

for client in crawl4ai_clients():
    with client:
        print("tools:", [tool.tool_name for tool in client.list_tools_sync()])
        result = client.call_tool_sync("live-check", "md", {"url": "https://example.com"})
        print("example.com:", result["status"], str(result["content"])[:160])
PY
echo "== memory"
free -m | head -n 2
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}}' | sort
echo "== since $(docker inspect -f '{{.State.StartedAt}}' emrys-ren-1): requests to models"
docker logs emrys-ren-1 2>&1 | grep -aoE 'HTTP Request: POST https://(api\.mistral\.ai|api\.x\.ai|generativelanguage\.googleapis\.com)[^ ]* "[^"]*"' | sort | uniq -c
echo "== errors"
docker logs emrys-ren-1 2>&1 | grep -aE 'ERROR|Traceback|WARNING' | cut -c1-200 | sort | uniq -c | sort -rn | head -n 25
echo "== tracing settings, names only"
docker compose exec -T ren sh -c 'env | cut -d= -f1 | grep -E "^(OTEL_|RON_TOOL_OBSERVATION|STRANDS_)" || echo none'
