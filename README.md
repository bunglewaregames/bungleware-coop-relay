# Coop Core WebSocket Relay

Minimal room-code relay for browser co-op. Godot Web exports cannot listen for inbound sockets, so every browser peer connects here. The host creates a 4-letter room; friends join with that code. The relay only forwards packets.

## Local

```bash
cd relay_server
npm install
npm start
# ws://127.0.0.1:9080
npm test
```

Health check: `http://127.0.0.1:9080/health`

Point the game at the relay with any of:

- `addons/coop_core/config/default_coop_config.tres` → `relay_url`
- environment variable `COOP_RELAY_URL`
- CLI `-- --relay ws://127.0.0.1:9080`

Web exports use the relay automatically. Desktop keeps ENet / Steam unless a relay URL is set.

## Protocol

Text JSON control frames:

- client → relay: `{"op":"host","max_players":4}`
- relay → host: `{"op":"hosted","code":"K7QM","peer_id":1}`
- client → relay: `{"op":"join","code":"K7QM"}`
- relay → guest: `{"op":"joined","code":"K7QM","peer_id":2,"host_id":1}`
- relay → others: `{"op":"peer_joined","peer_id":2}` / `{"op":"peer_left","peer_id":2}`

Binary game frames are defined in `protocol.js` and `addons/coop_core/net/relay_protocol.gd`.

## Deploy

Set `PORT` (most hosts inject this). Use a public `wss://` URL in the web build.

### Fly.io

```bash
cd relay_server
fly launch --no-deploy
fly deploy
```

### Render

- New Web Service, root `relay_server`
- Build: `npm install`
- Start: `npm start`

### Railway

- Deploy the `relay_server` directory
- Start command: `npm start`

Browsers on HTTPS pages must use `wss://`, not `ws://`.
