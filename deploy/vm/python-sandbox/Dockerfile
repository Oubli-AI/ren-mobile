# Where every Oubli agent's Python runs: Oubli's python_repl is Strands' own, bound to Strands' SshSandbox
# (agent/api/core/panel_tools.py; https://strandsagents.com/docs/user-guide/sdk/sandbox/available-sandboxes/). It is
# Oubli's own image, so code finds the same Python and packages it had in Oubli, with an SSH server added. compose.yaml
# gives it none of Oubli's keys or files but Squad's working files, and a network that reaches nothing.
ARG REN_IMAGE
FROM ${REN_IMAGE}
USER root
RUN apt-get update && apt-get install -y --no-install-recommends openssh-server iptables && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/ssh/ssh_host_*
COPY sshd.conf /etc/ssh/sshd_config.d/sandbox.conf
COPY start.sh /usr/local/bin/sandbox-start
CMD ["sh", "/usr/local/bin/sandbox-start"]
