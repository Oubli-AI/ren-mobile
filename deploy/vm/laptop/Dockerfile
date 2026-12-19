FROM lscr.io/linuxserver/webtop:debian-xfce-536c698c-ls219
COPY --from=toolbox install.sh /tmp/toolbox.sh
# Chromium's system libraries for OpenCode's Playwright MCP too, as in the computer image.
RUN sh /tmp/toolbox.sh && rm /tmp/toolbox.sh \
    && npm_config_cache=/tmp/npm-cache npx --yes playwright@1.64.0-alpha-1790635538000 install-deps chromium \
    && rm -rf /tmp/npm-cache
# The x11 volume starts from this folder: world-writable and sticky like any /tmp/.X11-unix, so the desktop's Xvfb
# (user abc) can put display :1's socket there for the computer and browser containers.
RUN install -d -m 1777 /tmp/.X11-unix
