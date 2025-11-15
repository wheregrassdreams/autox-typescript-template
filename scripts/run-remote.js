const fs = require("fs");
const path = require("path");
const { build } = require("esbuild");
const WebSocket = require("ws");

function parseOption(args, name) {
  const arg = args.find((entry) => entry.startsWith(`${name}=`));
  return arg ? arg.split("=")[1] : undefined;
}

function resolveArgs() {
  const rawArgs = process.argv.slice(2);
  const args = rawArgs.filter((arg) => arg !== "--");
  const entry = args.find((arg) => !arg.startsWith("--"));
  return { args, entry };
}

async function bundleScript(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    platform: "neutral",
    target: "es5",
    write: false
  });

  return result.outputFiles[0].text;
}

async function main() {
  const { args, entry } = resolveArgs();
  const configPath = path.join(__dirname, "../autojs/device.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const defaultDevice = config.default_device;
  const deviceArg = parseOption(args, "--device");
  const device = deviceArg || defaultDevice;
  const evalCode = parseOption(args, "--eval");
  const useEval = typeof evalCode === "string";
  const script = useEval ? evalCode : (entry || path.join(process.cwd(), "dist", "index.js"));

  if (!device) {
    throw new Error("No Auto.js device configured and none supplied via --device");
  }

  let scriptCode;
  if (useEval) {
    console.log(`[RUN] sending eval snippet to ws://127.0.0.1:8889`);
    scriptCode = script;
  } else {
    console.log(`[RUN] bubbling bundle for ${script} -> ws://127.0.0.1:8889`);
    scriptCode = await bundleScript(script);
  }

  const ws = new WebSocket("ws://127.0.0.1:8889");

  ws.on("open", () => {
    console.log("[RUN] connected, sending handshake");
    ws.send(JSON.stringify({ type: "cli.connect" }));
    console.log("[RUN] uploading script");
    ws.send(
      JSON.stringify({
        type: "script.execute",
        device,
        script: scriptCode
      })
    );
  });

  ws.on("message", (msg) => {
    const data = JSON.parse(msg);

    if (data.type === "script.log") {
      console.log("[DEVICE LOG]", data.payload);
    }

    if (data.type === "script.done") {
      if (data.error) {
        console.error("[DEVICE ERROR]", data.error);
        process.exit(1);
      }
      console.log("[DEVICE RESULT]", data.payload);
      process.exit(0);
    }
  });

  ws.on("close", () => {
    console.log("[RUN] connection closed");
    process.exit(0);
  });

  ws.on("error", (error) => {
    console.error("[RUN] ws error:", error);
    process.exit(1);
  });
}

main().catch((error) => {
  console.error("[RUN] failed:", error);
  process.exit(1);
});
