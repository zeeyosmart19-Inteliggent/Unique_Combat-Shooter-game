// A small WebSocket server side (RFC 6455): text messages, ping and close. Enough for this game, so nothing has to be installed.
import crypto from 'node:crypto';

const MAX_IN = 4096;          // clients only send small input messages
const MAX_BACKLOG = 4e6;      // drop a client that cannot keep up

export function accept(req, socket, { message, closed, origins = new Set() }) {
  const key = req.headers['sec-websocket-key'], origin = req.headers.origin;
  let sameSite = !origin;     // browsers always send Origin; refuse pages served from anywhere else, except the sites in origins
  try { sameSite ||= new URL(origin).host === req.headers.host || origins.has(new URL(origin).origin); } catch { /* bad origin stays refused */ }
  if (req.url !== '/ws' || !key || !sameSite) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return null; }
  const hash = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${hash}\r\n\r\n`);
  socket.setNoDelay(true);
  let buf = Buffer.alloc(0), done = false;
  const frame = (op, data) => {
    const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (head.length === 10) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
    if (!done && socket.writable) socket.write(Buffer.concat([head, data]));
  };
  const end = () => { if (done) return; done = true; socket.destroy(); closed(); };
  const api = {
    send(text) { if (socket.writableLength > MAX_BACKLOG) { end(); return; } frame(1, Buffer.from(text)); },
    close() { frame(8, Buffer.alloc(0)); socket.end(); setTimeout(end, 50); },
  };
  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (!done && buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80;
      let len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      else if (len === 127) return end();
      if (!fin || !masked || len > MAX_IN) return end();
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      if (op === 1) message(data.toString('utf8'));
      else if (op === 8) return end();
      else if (op === 9) frame(10, data);
    }
  });
  socket.on('error', end);
  socket.on('close', end);
  return api;
}
