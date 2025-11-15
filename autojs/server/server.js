// --- Minimal AutoJS Remote Control Server (No Prisma) ---
const WebSocket = require("ws");
const http = require("http");
const crypto = require("crypto");

// Device registry
// Map<clientId, { ws, info, status, online, lastSeen }>
const devices = new Map();

// CLI clients waiting for logs/results
const cliClients = new Set();

// generate random fallback id
const genId = () => crypto.randomBytes(8).toString("hex");

// -----------------------
//     WebSocket Server
// -----------------------
const PORT = 8889;
const server = http.createServer();
const wss = new WebSocket.Server({
  server,
  perMessageDeflate: false
});

console.log(`[SERVER] Starting WebSocket/HTTP server on :${PORT}`);

const broadcastToCLIs = (msg) => {
  const payload = JSON.stringify(msg);
  for (const client of cliClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
};

wss.on("connection", (ws, req) => {
  console.log("[SERVER] Incoming connection:", req.socket.remoteAddress);
  ws.binaryType = "string";

  ws.on("ping", () => {});
  ws.on("pong", () => {});

  let connectionType = null; // 'device' | 'cli'
  let clientId = null;
  const timeout = setTimeout(() => {
    if (!connectionType) ws.close();
  }, 10000);

  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return ws.close();
    }

    if (!connectionType) {
        if (data.type === "client_online" && data.deviceId) {
        connectionType = "device";
        clearTimeout(timeout);
        clientId = data.deviceId || genId();
        const info = data.info || {};
        devices.set(clientId, {
          ws,
          info,
          status: {},
          online: true,
          lastSeen: Date.now()
        });
        console.log("[SERVER] Device identified:", clientId);
        send(clientId, { type: "request_status" });
      } else if (data.type === "cli.connect") {
        connectionType = "cli";
        cliClients.add(ws);
        ws.on("close", () => cliClients.delete(ws));
        console.log("[SERVER] CLI connected");
      } else {
        return ws.close();
      }
      return;
    }

    if (connectionType === "cli") {
        if (data.type === "script.execute") {
        const target = data.device;
        const dev = devices.get(target);
        if (!target || !dev || !dev.ws) {
          ws.send(JSON.stringify({ type: "error", message: "device not found" }));
          return;
        }
        send(target, {
          type: "script.execute",
          payload: { script: data.script }
        });
      }
      return;
    }

    const dev = devices.get(clientId);
    if (!dev) return;

    dev.lastSeen = Date.now();

    switch (data.type) {
      case "status":
        dev.status = { ...dev.status, ...data };
        break;

      case "script.log":
        console.log(`[${clientId}]`, data.payload);
        broadcastToCLIs({
          type: "script.log",
          device: clientId,
          payload: data.payload
        });
        break;

      case "script.done":
        console.log(`[RESULT][${clientId}]`, data.payload, data.error ? `(error: ${data.error})` : "");
        broadcastToCLIs({
          type: "script.done",
          device: clientId,
          payload: data.payload,
          error: data.error
        });
        break;

      default:
        console.log("[SERVER] Unknown device message:", data);
    }

    devices.set(clientId, dev);
  });

  ws.on("close", () => {
    if (!clientId) return;
    const dev = devices.get(clientId);
    if (!dev) return;
    dev.online = false;
    dev.ws = null;
    dev.lastSeen = Date.now();
    devices.set(clientId, dev);
    console.log(`[SERVER] Device disconnected: ${clientId}`);
  });
});

// -----------------------
//     Send Helper
// -----------------------
function send(clientId, msg) {
  const dev = devices.get(clientId);
  if (dev?.ws?.readyState === WebSocket.OPEN) {
    dev.ws.send(JSON.stringify(msg));
    return true;
  }
  return false;
}

// -----------------------
//     HTTP API
// -----------------------
server.on("request", (req, res) => {
  if (req.method === "POST" && req.url === "/run") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const { clientId, script } = JSON.parse(body);
        if (!clientId || !script) {
          res.writeHead(400);
          return res.end("clientId + script required");
        }
        const ok = send(clientId, {
          type: "command",
          payload: { script }
        });
        res.writeHead(200);
        res.end(JSON.stringify({ ok }));
      } catch {
        res.writeHead(400);
        res.end("invalid json");
      }
    });
  } else {
    res.writeHead(404);
    res.end("Not Found");
  }
});

server.listen(PORT, () =>
  console.log(`[SERVER] Running at http://127.0.0.1:${PORT}`)
);
