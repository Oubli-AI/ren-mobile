# God's Eye View (github.com/bilawalsidhu/gods-eye-view) at one commit, unmodified, run as its README's quick start
# runs it (npm ci, npm run doctor, npm run dev), with the `npm run build:panel` its MCP guide (docs/MCP_SETUP.md) names
# for the globe shown in a chat. No keys: its keyless sources only. The Node image is the one its own Dockerfile pins.
FROM node:24.22.2-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c
ARG GEV_COMMIT=f08086cd25ed4e7ed1747ad9c9fc7f1ee4ec7768
# Puppeteer is only for its QA scripts (its Dockerfile skips the download too).
ENV PUPPETEER_SKIP_DOWNLOAD=1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git socat && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN chown node:node /app
USER node
RUN git clone --filter=blob:none --no-checkout https://github.com/bilawalsidhu/gods-eye-view.git . \
    && git checkout --detach "$GEV_COMMIT" \
    && npm ci && npm run doctor && npm run build:panel
# It runs in Oubli's network (compose.yaml), where Oubli reaches its MCP server at localhost:4173; that server answers
# only requests from its own machine (its server/mcp/plugin.js). Caddy's /globe route, for the ElevenLabs agents,
# reaches it the way it reaches Oubli's deep research (ren/Dockerfile): socat on 4174 hands it over from loopback.
ENV HOST=127.0.0.1 PORT=4173
EXPOSE 4174
CMD ["sh", "-c", "socat TCP-LISTEN:4174,fork,reuseaddr TCP:127.0.0.1:4173 & exec npm run dev"]
