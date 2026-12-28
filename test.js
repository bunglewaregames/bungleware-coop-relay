import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import {
  TYPE_DELIVER,
  TYPE_GAME,
  decodeControl,
  decodePacket,
  encodeGamePacket,
  encodeControl,
  isRoomCode,
  makeRoomCode,
} from "./protocol.js";

process.env.PORT = process.env.PORT || "19080";
const { server } = await import("./server.js");

function waitForJson(socket) {
  return new Promise((resolve, reject) => {
    const onMessage = (data, isBinary) => {
      if (isBinary) {
        return;
      }
      socket.off("message", onMessage);
      resolve(decodeControl(data.toString()));
    };
    socket.on("message", onMessage);
    socket.on("error", reject);
  });
}

function waitForBinary(socket) {
  return new Promise((resolve, reject) => {
    const onMessage = (data, isBinary) => {
      if (!isBinary) {
        return;
      }
      socket.off("message", onMessage);
      resolve(decodePacket(data));
    };
    socket.on("message", onMessage);
    socket.on("error", reject);
  });
}

async function openSocket() {
  const socket = new WebSocket(`ws://127.0.0.1:${process.env.PORT}`);
  await once(socket, "open");
  return socket;
}

async function run() {
  const code = makeRoomCode(() => 0);
  assert.equal(code.length, 4);
  assert.equal(isRoomCode(code), true);
  assert.equal(isRoomCode("nope!"), false);

  const framed = encodeGamePacket(0, 2, 1, Buffer.from([9, 8, 7]));
  const decoded = decodePacket(framed);
  assert.equal(decoded.type, TYPE_GAME);
  assert.equal(decoded.peerId, 0);
  assert.deepEqual([...decoded.payload], [9, 8, 7]);

  if (!server.listening) {
    await once(server, "listening");
  }

  const host = await openSocket();
  host.send(encodeControl({ op: "host", max_players: 4 }));
  const hosted = await waitForJson(host);
  assert.equal(hosted.op, "hosted");
  assert.equal(hosted.peer_id, 1);
  assert.equal(isRoomCode(hosted.code), true);

  const guest = await openSocket();
  const hostSawJoin = waitForJson(host);
  guest.send(encodeControl({ op: "join", code: hosted.code }));
  const joined = await waitForJson(guest);
  assert.equal(joined.op, "joined");
  assert.equal(joined.peer_id, 2);
  const peerJoined = await hostSawJoin;
  assert.equal(peerJoined.op, "peer_joined");
  assert.equal(peerJoined.peer_id, 2);

  const guestGotPacket = waitForBinary(guest);
  host.send(encodeGamePacket(2, 2, 0, Buffer.from("hello-coop")), { binary: true });
  const delivered = await guestGotPacket;
  assert.equal(delivered.type, TYPE_DELIVER);
  assert.equal(delivered.peerId, 1);
  assert.equal(delivered.payload.toString(), "hello-coop");

  const missing = await openSocket();
  missing.send(encodeControl({ op: "join", code: "ZZZZ" }));
  const error = await waitForJson(missing);
  assert.equal(error.op, "error");

  host.close();
  guest.close();
  missing.close();
  server.close();
  console.log("relay tests passed");
}

run().catch((err) => {
  console.error(err);
  server.close();
  process.exit(1);
});
