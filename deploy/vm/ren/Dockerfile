# Oubli desktop's backend for the phone, as Oubli desktop runs it (its deploy/systemd/ron-api.service runs
# `python agent/api/main.py`): Oubli's own code (github.com/Oubli-AI/ren, was ImRonAI/TheBrowser) at one commit, unmodified, with its pinned
# Strands source and requirements. compose.yaml sets what Oubli's deploy/ron.env.example leaves to the host.
FROM python:3.14-slim-bookworm
ARG REN_COMMIT=a8851e8f297ac62b7b6bf32c55dcba24ffb33aa8
RUN apt-get update && apt-get install -y --no-install-recommends git build-essential socat curl xz-utils openssh-client && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.7.12 /uv /uvx /usr/local/bin/
# Node 26 + pnpm installed before app code so code updates keep this layer cached.
ARG NODE=26.13.0
ARG NODE_SHA256=d28a96af6c38596f6d9d97c0ee531c13d238d757742387d1928de822d959e997
RUN curl -fsSLO "https://nodejs.org/dist/v$NODE/node-v$NODE-linux-x64.tar.xz" \
    && echo "$NODE_SHA256  node-v$NODE-linux-x64.tar.xz" | sha256sum -c - \
    && tar -xJf "node-v$NODE-linux-x64.tar.xz" -C /usr/local --strip-components=1 \
        --exclude CHANGELOG.md --exclude LICENSE --exclude README.md \
    && rm "node-v$NODE-linux-x64.tar.xz" && npm install -g pnpm@12.16.1 && npm cache clean --force
WORKDIR /opt/ren
RUN git clone --filter=blob:none --no-checkout https://github.com/Oubli-AI/ren.git . \
    && git sparse-checkout set agent deploy electron-playwright-mcp \
    && git checkout --detach "$REN_COMMIT"
# Every package is installed already compiled, which uv's Docker guide gives for a quicker start
# (docs.astral.sh/uv/guides/integration/docker/#compiling-bytecode): the container runs as a user that can't write
# Python's compiled files, so it would compile every module again at each start.
ENV UV_COMPILE_BYTECODE=1
# Deep research prints its report with Playwright's Chromium (playwright is in Oubli's requirements); without it ren
# writes a plain PDF.
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright
RUN bash deploy/prepare-strands.sh \
    && uv pip install --system --no-cache -r agent/api/requirements.txt \
    && uv pip install --system --no-cache 'fastmcp[apps]==3.4.0' 'mcp==1.26.0' 'pyyaml>=6.0.3' 'httpx>=0.28.1' \
    && python -m playwright install --with-deps chromium
# electron-playwright-mcp, part of Oubli's repository: Oubli's MCP server (agent/api/core/ren_mcp.py) builds its browser
# tools from it at startup.
RUN uv pip install --system --no-cache --no-deps ./electron-playwright-mcp && uv pip check --system
# Oubli's own code and its Strands source run from this checkout rather than from site-packages, so they are compiled
# here, the same way (docs.python.org/3/library/compileall.html). The SDK's documentation site and Vibe's skills hold
# snippets copied from documentation, which are not whole programs.
RUN python -m compileall -q -x 'harness-sdk/site/|agent/skills/vibe/' agent
# Squad's live voices (agent/rooms) run from this image in an environment of their own: LiveKit Agents wants newer
# versions than Oubli's pins. compose.yaml's `rooms` starts them.
RUN uv venv /opt/rooms && uv pip install --python /opt/rooms/bin/python --no-cache -r agent/rooms/requirements.txt
# Oubli's agents watch ./tools for tools they write (native load_tools_from_directory), so the agents' user owns it.
RUN useradd --create-home --uid 1000 ren && install -d -o ren -g ren /home/ren/data /opt/ren/tools && chown -R ren:ren /opt/ms-playwright
USER 1000:1000
ENV PYTHONPATH=/opt/ren PYTHONUNBUFFERED=1 API_HOST=0.0.0.0 API_PORT=8765
EXPOSE 8765 8766
# Oubli desktop serves deep research to loopback only (agent/api/endpoints/deep_research.py), as the desktop app is its
# one caller. On the VM that caller is the app's Research page behind Caddy's token, so Caddy sends /deep-research to
# 8766, which hands the connection to the backend from inside the container, where it arrives from 127.0.0.1.
CMD ["sh", "-c", "socat TCP-LISTEN:8766,fork,reuseaddr TCP:127.0.0.1:8765 & exec python agent/api/main.py"]
