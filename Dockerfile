# 24/7 image: dashboard + scheduled pipeline (scripts/server.ts). See docs/server.md.
FROM node:22-bookworm-slim
ENV NODE_ENV=production TZ=America/Recife PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tzdata openssh-client \
  && rm -rf /var/lib/apt/lists/* \
  && git config --global --add safe.directory /app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npx playwright install --with-deps chromium && npm cache clean --force
COPY . .
EXPOSE 4321
CMD ["node", "--disable-warning=ExperimentalWarning", "--env-file-if-exists=.env", "scripts/server.ts"]
