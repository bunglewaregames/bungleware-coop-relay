export const MAGIC = 0xc7;
export const TYPE_GAME = 0x10;
export const TYPE_DELIVER = 0x11;
export const HEADER_SIZE = 8;
export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function normalizeRoomCode(code) {
  return String(code ?? "")
    .trim()
    .toUpperCase()
    .replaceAll("-", "")
    .replaceAll(" ", "");
}

export function isRoomCode(code) {
  const cleaned = normalizeRoomCode(code);
  return cleaned.length === 4 && [...cleaned].every((ch) => ROOM_ALPHABET.includes(ch));
}

export function makeRoomCode(random = Math.random) {
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function encodeControl(payload) {
  return JSON.stringify(payload);
}

export function decodeControl(text) {
  try {
    const data = JSON.parse(String(text));
    if (!data || typeof data !== "object" || !data.op) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function encodeGamePacket(targetPeer, mode, channel, payload) {
  const body = Buffer.from(payload ?? []);
  const packet = Buffer.alloc(HEADER_SIZE + body.length);
  packet[0] = MAGIC;
  packet[1] = TYPE_GAME;
  packet.writeInt32LE(targetPeer | 0, 2);
  packet[6] = mode & 0xff;
  packet[7] = channel & 0xff;
  body.copy(packet, HEADER_SIZE);
  return packet;
}

export function encodeDeliverPacket(fromPeer, mode, channel, payload) {
  const body = Buffer.from(payload ?? []);
  const packet = Buffer.alloc(HEADER_SIZE + body.length);
  packet[0] = MAGIC;
  packet[1] = TYPE_DELIVER;
  packet.writeInt32LE(fromPeer | 0, 2);
  packet[6] = mode & 0xff;
  packet[7] = channel & 0xff;
  body.copy(packet, HEADER_SIZE);
  return packet;
}

export function decodePacket(packet) {
  const buf = Buffer.from(packet);
  if (buf.length < HEADER_SIZE || buf[0] !== MAGIC) {
    return null;
  }
  const type = buf[1];
  if (type !== TYPE_GAME && type !== TYPE_DELIVER) {
    return null;
  }
  return {
    type,
    peerId: buf.readInt32LE(2),
    mode: buf[6],
    channel: buf[7],
    payload: buf.subarray(HEADER_SIZE),
  };
}
