# Ren's own browser on the server: ren desktop's window (github.com/Oubli-AI/ren at one commit, unmodified), run the way
# ren's deploy/systemd/ron-browser.service runs its cloud browser (`electron` on the checkout, approval off), on Ren's
# server desktop (display :1) instead of xvfb-run, so the user can watch it and sign in to sites at desktop.<REN_HOST>.
# compose.yaml puts it in ren's network, where ren's `cloud` browser target finds it on loopback (3000, 8931, 9222).
FROM debian:bookworm-slim
ARG REN_COMMIT=938757ecf9009821c9aa226f88a497b4b5a4c924
# Electron's Chromium system libraries, and libatomic1 for the Node build below (ren's image has it through build-essential).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git xz-utils \
        libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 libatk-bridge2.0-0 libdrm2 libxkbcommon0 \
        libxcomposite1 libxdamage1 libxrandr2 libcups2 libsecret-1-0 libnotify4 xdg-utils fonts-noto-color-emoji \
        libatomic1 \
    && rm -rf /var/lib/apt/lists/*
# The Node of ren's own image (deploy/vm/ren/Dockerfile).
ARG NODE=26.13.0
ARG NODE_SHA256=d28a96af6c38596f6d9d97c0ee531c13d238d757742387d1928de822d959e997
RUN curl -fsSLO "https://nodejs.org/dist/v$NODE/node-v$NODE-linux-x64.tar.xz" \
    && echo "$NODE_SHA256  node-v$NODE-linux-x64.tar.xz" | sha256sum -c - \
    && tar -xJf "node-v$NODE-linux-x64.tar.xz" -C /usr/local --strip-components=1 \
        --exclude CHANGELOG.md --exclude LICENSE --exclude README.md \
    && rm "node-v$NODE-linux-x64.tar.xz"
RUN useradd --create-home --uid 1000 ren && install -d -o ren -g ren /opt/app
USER 1000:1000
WORKDIR /opt/app
# ren's package.json takes electron-playwright-mcp from `file:../electron-playwright-mcp`. That package has no remote;
# the build context holds a copy of the owner's checkout (as ren's own build context does), built here first.
COPY --chown=1000:1000 electron-playwright-mcp electron-playwright-mcp
RUN cd electron-playwright-mcp && npm install --no-audit --no-fund && npm run build --if-present
# npm runs a dependency's install scripts only when allowed (docs.npmjs.com/cli/v12/commands/npm-approve-scripts), from
# package.json or .npmrc in a project: Electron's downloads its program and chrome-sandbox, esbuild's its binary.
RUN npm config set allow-scripts=electron,esbuild --location=user
# The renderer's Supabase sign-in (ren's publishable values).
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_ANON_KEY=
RUN git clone --filter=blob:none https://github.com/Oubli-AI/ren.git ren && cd ren && git checkout --detach "$REN_COMMIT" \
    && npm ci --no-audit --no-fund && npm run build
USER root
# Chromium's sandbox stays on (ren's AGENTS.md): the setuid helper, with compose's SYS_ADMIN for its namespaces.
RUN chown root:root /opt/app/ren/node_modules/electron/dist/chrome-sandbox \
    && chmod 4755 /opt/app/ren/node_modules/electron/dist/chrome-sandbox
USER 1000:1000
ENV HOME=/home/ren ELECTRON_PLAYWRIGHT_MCP_REQUIRE_APPROVAL=false
CMD ["/opt/app/ren/node_modules/.bin/electron", "/opt/app/ren"]
