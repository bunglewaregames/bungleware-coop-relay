# bungleware-coop-relay — Render deploy notes

Standalone copy of relay_server/ from Origin repo michael-martucci/tmp-a923f2e4d5e04731,
branch cursor/coop-core-template-22b0 (commit 95a5e6d6bd07221d8ad35ac08e5e9094b626a920).

Render web service settings (free plan, Node runtime):
- Repo: this folder pushed as its own repo (e.g. bungleware-coop-relay), default branch main
  - Or the Origin template repo with branch cursor/coop-core-template-22b0 and rootDir relay_server
- Build command: npm ci   (or npm install)
- Start command: npm start   (runs node server.js)
- Health check path: /health   (returns {"ok":true,"rooms":N})
- Port: reads process.env.PORT (Render injects it); binds 0.0.0.0
- WebSocket endpoint: wss://<service>.onrender.com/  (same port, upgrade on any path)

MCP create_web_service args once a Git provider is connected:
  name=bungleware-coop-relay, runtime=node, plan=free, region=virginia,
  buildCommand="npm ci", startCommand="npm start", healthCheckPath="/health",
  workspaceId=tea-dcoudalckfvc73a0h3jg
