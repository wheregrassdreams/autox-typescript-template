// cli/run.js
import fs from "fs";
import path from "path";
import { build } from "esbuild";
import WebSocket from "ws";

const SERVER = "ws://localhost:8889"; // 你的 server 地址
const scriptPath = process.argv[2];
const device = process.argv[3]?.replace("--device=", "");

if (!scriptPath) {
  console.error("Usage: npm run exec <script.ts> -- --device=<id>");
  process.exit(1);
}

if (!device) {
  console.error("Need --device=xxx");
  process.exit(1);
}

async function compileScript() {
  console.log("[BUILD] Bundling…");

  const outfile = path.join(process.cwd(), ".tmp-script.js");

  await build({
    entryPoints: [scriptPath],
    outfile,
    minify: false,
    bundle: true,
    platform: "neutral",
    target: "es5",
  });

  return fs.readFileSync(outfile, "utf8");
}

async function runRemote(scriptCode) {
  console.log("[CONNECT] Connecting to server…");
  const ws = new WebSocket(SERVER);

  ws.on("open", () => {
    console.log("[UPLOAD] Sending script…");

    ws.send(
      JSON.stringify({
        type: "run_remote",
        device,
        script: scriptCode,
      })
    );
  });

  ws.on("message", (msg) => {
    const data = JSON.parse(msg);

    if (data.type === "log") {
      console.log(`[DEVICE LOG]`, data.payload);
    }

    if (data.type === "script_result") {
      console.log("[DEVICE RESULT]", data.payload);
      process.exit(0);
    }
  });

  ws.on("close", () => {
    console.log("[CLOSE]");
    process.exit(0);
  });
}

(async () => {
  const code = await compileScript();
  await runRemote(code);
})();
