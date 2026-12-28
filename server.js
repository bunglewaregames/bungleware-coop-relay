import http from "node:http";
import { WebSocketServer } from "ws";
import {
  TYPE_GAME,
  decodeControl,
  decodePacket,
  encodeControl,
  encodeDeliverPacket,
  isRoomCode,
  makeRoomCode,
  normalizeRoomCode,
} from "./protocol.js";

const PORT = Number(process.env.PORT || process.env.COOP_RELAY_PORT || 9080);
const HOST = process.env.HOST || "0.0.0.0";

const rooms = new Map();

function nextPeerId(room) {
  room.nextPeerId += 1;
  return room.nextPeerId;
}

function sendJson(socket, payload) {
  if (socket.readyState === socket.OPEN) {
    socket.send(encodeControl(payload));
  }
}

function sendBinary(socket, payload) {
  if (socket.readyState === socket.OPEN) {
    socket.send(payload, { binary: true });
  }
}

function uniqueCode() {
  for (let i = 0; i < 64; i += 1) {
    const code = makeRoomCode();
    if (!rooms.has(code)) {
      return code;
    }
  }
  throw new Error("Could not allocate a room code.");
}

function leaveRoom(socket) {
  const code = socket.roomCode;
  if (!code || !rooms.has(code)) {
    return;
  }
  const room = rooms.get(code);
  room.peers.delete(socket.peerId);
  for (const peer of room.peers.values()) {
    sendJson(peer.socket, { op: "peer_left", peer_id: socket.peerId });
  }
  if (room.peers.size === 0 || socket.peerId === room.hostId) {
    for (const peer of room.peers.values()) {
      sendJson(peer.socket, { op: "error", message: "Host closed the room." });
      peer.socket.close();
    }
    rooms.delete(code);
  }
  socket.roomCode = "";
  socket.peerId = 0;
}

function handleHost(socket, message) {
  if (socket.roomCode) {
    sendJson(socket, { op: "error", message: "Already in a room." });
    return;
  }
  const maxPlayers = Math.max(1, Math.min(8, Number(message.max_players || 4)));
  const code = uniqueCode();
  const room = {
    code,
    hostId: 1,
    maxPlayers,
    nextPeerId: 1,
    peers: new Map(),
  };
  socket.roomCode = code;
  socket.peerId = 1;
  room.peers.set(1, { socket, peerId: 1 });
  rooms.set(code, room);
  sendJson(socket, { op: "hosted", code, peer_id: 1, max_players: maxPlayers });
}

function handleJoin(socket, message) {
  if (socket.roomCode) {
    sendJson(socket, { op: "error", message: "Already in a room." });
    return;
  }
  const code = normalizeRoomCode(message.code);
  if (!isRoomCode(code) || !rooms.has(code)) {
    sendJson(socket, { op: "error", message: "Room not found." });
    return;
  }
  const room = rooms.get(code);
  if (room.peers.size >= room.maxPlayers) {
    sendJson(socket, { op: "error", message: "Room is full." });
    return;
  }
  const peerId = nextPeerId(room);
  socket.roomCode = code;
  socket.peerId = peerId;
  room.peers.set(peerId, { socket, peerId });
  sendJson(socket, { op: "joined", code, peer_id: peerId, host_id: room.hostId });
  for (const peer of room.peers.values()) {
    if (peer.peerId !== peerId) {
      sendJson(peer.socket, { op: "peer_joined", peer_id: peerId });
    }
  }
}

function handleGamePacket(socket, packet) {
  const decoded = decodePacket(packet);
  if (!decoded || decoded.type !== TYPE_GAME || !socket.roomCode) {
    return;
  }
  const room = rooms.get(socket.roomCode);
  if (!room) {
    return;
  }
  const deliver = encodeDeliverPacket(socket.peerId, decoded.mode, decoded.channel, decoded.payload);
  const target = decoded.peerId;
  for (const peer of room.peers.values()) {
    if (peer.peerId === socket.peerId) {
      continue;
    }
    if (target === 0 || target === peer.peerId || (target < 0 && peer.peerId !== Math.abs(target))) {
      sendBinary(peer.socket, deliver);
    }
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  res.writeHead(404);
  res.end("not found");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (socket) => {
  socket.roomCode = "";
  socket.peerId = 0;
  socket.on("message", (data, isBinary) => {
    if (isBinary) {
      handleGamePacket(socket, data);
      return;
    }
    const message = decodeControl(data.toString());
    if (!message) {
      sendJson(socket, { op: "error", message: "Invalid control message." });
      return;
    }
    if (message.op === "host") {
      handleHost(socket, message);
    } else if (message.op === "join") {
      handleJoin(socket, message);
    } else {
      sendJson(socket, { op: "error", message: "Unknown op." });
    }
  });
  socket.on("close", () => leaveRoom(socket));
});

server.listen(PORT, HOST, () => {
  console.log(`Coop Core relay listening on ws://${HOST}:${PORT}`);
});

export { server, rooms };
