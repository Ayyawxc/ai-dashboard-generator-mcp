FROM node:22-bookworm-slim AS ui-build
WORKDIR /app/mcp-app
COPY mcp-app/package*.json ./
RUN npm install --no-audit --no-fund
COPY mcp-app/ ./
RUN npm run build

FROM node:22-bookworm-slim
ENV PYTHONUNBUFFERED=1 PYTHONUTF8=1 PORT=3001
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY requirements-backend.txt ./
RUN pip3 install --no-cache-dir --break-system-packages -r requirements-backend.txt
COPY skills/ai-dashboard-generator/ ./skills/ai-dashboard-generator/
COPY mcp-app/package*.json ./mcp-app/
RUN cd mcp-app && npm install --omit=dev --no-audit --no-fund
COPY mcp-app/main.ts mcp-app/server.ts mcp-app/tsconfig.json mcp-app/vite.config.ts mcp-app/mcp-app.html ./mcp-app/
COPY --from=ui-build /app/mcp-app/dist ./mcp-app/dist
EXPOSE 3001
CMD ["node", "--experimental-strip-types", "mcp-app/main.ts"]
