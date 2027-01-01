# Quickwit's own image with DuckDB's CLI beside it, for load.sh. The server itself (compose's quickwit) runs Quickwit's
# image unchanged.
FROM duckdb/duckdb:2.0.1@sha256:bea79f93bb3af272364f74739bf14348d12cc7f998e743258c9bbbd0915b2f95 AS duckdb
FROM quickwit/quickwit@sha256:b51ce0fcea2c5c207d094ba06e0247769c0c3409c785dd9eb55760874ca2de8a
RUN apt-get update && apt-get install -y --no-install-recommends bzip2 curl && rm -rf /var/lib/apt/lists/*
COPY --from=duckdb /duckdb /usr/local/bin/duckdb
RUN duckdb -c "INSTALL httpfs" && mkdir -p /load/state
COPY files /load/files
COPY indexes /load/indexes
COPY sources /load/sources
COPY load.sh /load/load.sh
ENTRYPOINT ["bash", "/load/load.sh"]
