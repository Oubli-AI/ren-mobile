# Oubli's own browser on the server: Oubli desktop's window (github.com/Oubli-AI/ren at one commit, unmodified), run the way
# Oubli's deploy/systemd/ron-browser.service runs its cloud browser (`electron` on the checkout, approval off), on Oubli's
# server desktop (display :1) instead of xvfb-run, so the user can watch it and sign in to sites at desktop.<REN_HOST>.
# compose.yaml puts it in Oubli's network, where Oubli's `cloud` browser target finds it on loopback (3000, 8931, 9222).
FROM debian:bookworm-slim
ARG REN_COMMIT=d54e8355b522d19c7f8940a638bd8a0b7a632454
# Electron's Chromium system libraries, and libatomic1 for the Node build below (Oubli's image has it through build-essential).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git xz-utils \
        libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 libatk-bridge2.0-0 libdrm2 libxkbcommon0 \
        libxcomposite1 libxdamage1 libxrandr2 libcups2 libsecret-1-0 libnotify4 xdg-utils fonts-noto-color-emoji \
        libatomic1 libx11-xcb1 \
    && rm -rf /var/lib/apt/lists/*
# Node 24 LTS: on 26.13.0, Electron's install (extract-zip) stopped after the first file of its zip, so Electron had
# no program (seen on the server, 2026-12-19).
ARG NODE=24.24.0
ARG NODE_SHA256=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17
RUN curl -fsSLO "https://nodejs.org/dist/v$NODE/node-v$NODE-linux-x64.tar.xz" \
    && echo "$NODE_SHA256  node-v$NODE-linux-x64.tar.xz" | sha256sum -c - \
    && tar -xJf "node-v$NODE-linux-x64.tar.xz" -C /usr/local --strip-components=1 \
        --exclude CHANGELOG.md --exclude LICENSE --exclude README.md \
    && rm "node-v$NODE-linux-x64.tar.xz"
# Its profile folder exists, owned by its user, so the browser_profile volume starts out writable for it.
RUN useradd --create-home --uid 1000 ren && install -d -o ren -g ren /opt/app /home/ren/.config
USER 1000:1000
WORKDIR /opt/app
# Oubli's package.json takes electron-playwright-mcp from `file:../electron-playwright-mcp`. That package has no remote;
# the build context holds a copy of the owner's checkout (as Oubli's own build context does), built here first.
COPY --chown=1000:1000 electron-playwright-mcp electron-playwright-mcp
RUN cd electron-playwright-mcp && npm install --no-audit --no-fund && npm run build --if-present
# npm runs a dependency's install scripts only when allowed (docs.npmjs.com/cli/v12/commands/npm-approve-scripts), from
# package.json or .npmrc in a project: Electron's downloads its program and chrome-sandbox, esbuild's its binary.
RUN npm config set allow-scripts=electron,esbuild --location=user
# The renderer's Supabase sign-in (Oubli's publishable values).
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_ANON_KEY=
RUN git clone --filter=blob:none https://github.com/Oubli-AI/ren.git ren && cd ren && git checkout --detach "$REN_COMMIT" \
    && npm ci --no-audit --no-fund && npm run build
USER root
# Chromium's sandbox stays on (Oubli's AGENTS.md): the setuid helper, with compose's SYS_ADMIN for its namespaces.
RUN chown root:root /opt/app/ren/node_modules/electron/dist/chrome-sandbox \
    && chmod 4755 /opt/app/ren/node_modules/electron/dist/chrome-sandbox
USER 1000:1000
ENV HOME=/home/ren ELECTRON_PLAYWRIGHT_MCP_REQUIRE_APPROVAL=false
CMD ["/opt/app/ren/node_modules/.bin/electron", "--renderer-process-limit=4", "/opt/app/ren"]
