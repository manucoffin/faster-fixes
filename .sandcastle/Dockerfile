FROM node:22-bookworm

# Install system dependencies
RUN apt-get update && apt-get install -y \
  git \
  curl \
  jq \
  && rm -rf /var/lib/apt/lists/*

# Install GitHub CLI
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
  | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
  | tee /etc/apt/sources.list.d/github-cli.list > /dev/null \
  && apt-get update && apt-get install -y gh \
  && rm -rf /var/lib/apt/lists/*

# Headless Chromium for Playwright (e2e suite, reading pages, screenshots). Its
# system libraries need root, which the agent does not have at run time. Keep
# the version in step with `playwright` in the lockfile: each release expects
# its own browser build.
ARG PLAYWRIGHT_VERSION=1.63.0
RUN npx -y playwright@${PLAYWRIGHT_VERSION} install-deps chromium \
  && rm -rf /var/lib/apt/lists/*

# pnpm, copied from its own image like the root Dockerfile does. The whole
# directory: it also holds the node-gyp pnpm builds native dependencies with.
# Keep the tag in step with `packageManager` in package.json. Without pnpm on
# PATH the install hook and every `pnpm` call fail on "command not found", and
# the agent has no root to add it at run time.
COPY --from=ghcr.io/pnpm/pnpm:12.30.1 /opt/pnpm /opt/pnpm
RUN for bin in pnpm pnpx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

# Node sizes its default heap from the container's memory and lands near 2 GB,
# which type-aware ESLint and `tsc` on apps/web both exceed. This is a ceiling,
# not a reservation, and it must stay under the memory given to Docker.
ENV NODE_OPTIONS=--max-old-space-size=8192

# Build-args for UID/GID alignment: sandcastle docker build-image
# defaults these to the host user's UID/GID so image-built files
# and bind-mounted files share an owner without runtime chown.
ARG AGENT_UID=1000
ARG AGENT_GID=1000

# Rename the base image's "node" user to "agent" and align UID/GID.
RUN groupmod -o -g $AGENT_GID node && usermod -o -u $AGENT_UID -g $AGENT_GID -d /home/agent -m -l agent node
USER ${AGENT_UID}:${AGENT_GID}

# Install Claude Code CLI
RUN curl -fsSL https://claude.ai/install.sh | bash

# Add Claude to PATH
ENV PATH="/home/agent/.local/bin:$PATH"

RUN npx -y playwright@${PLAYWRIGHT_VERSION} install chromium

WORKDIR /home/agent

# In worktree sandbox mode, Sandcastle bind-mounts the git worktree at /home/agent/workspace
# and overrides the working directory to /home/agent/workspace at container start.
# Structure your Dockerfile so that /home/agent/workspace can serve as the project root.
ENTRYPOINT ["sleep", "infinity"]
