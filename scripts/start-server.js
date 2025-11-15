const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

function run(command, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, { stdio: "inherit" });
    proc.on("error", reject);
    proc.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
      }
    });
  });
}

function parseOption(name) {
  const arg = process.argv.find((entry) => entry.startsWith(`${name}=`));
  return arg ? arg.split("=")[1] : undefined;
}

async function main() {
  const configPath = path.join(__dirname, "../autojs/device.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const defaultDevice = config.default_device;
  const deviceArg = parseOption("--device");
  const scriptArg = parseOption("--script");
  const script = scriptArg || path.join(process.cwd(), "dist", "index.js");
  const device = deviceArg || defaultDevice;

  if (!device) {
    throw new Error("No Auto.js device configured and none supplied via --device");
  }

  console.log("[START] launching Auto.js WebSocket server...");
  const serverProcess = spawn("node", [path.join("autojs", "server", "server.js")], {
    stdio: "inherit"
  });

  const cleanup = () => {
    if (!serverProcess.killed) {
      serverProcess.kill("SIGINT");
    }
  };

  process.on("SIGINT", () => {
    cleanup();
    process.exit();
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit();
  });
  process.on("exit", cleanup);

  await run("pnpm", ["build"]);
  console.log(`[START] built bundle: ${script}`);

  await run("node", [
    path.join("autojs", "bootstrap", "adb.mjs"),
    script,
    `--device=${device}`
  ]);

  console.log("[START] bootstrap completed; server is accepting devices on ws://127.0.0.1:8889");
  await new Promise(() => {});
}

main().catch((error) => {
  console.error("[START] failed:", error);
  process.exit(1);
});
