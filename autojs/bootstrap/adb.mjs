import path from "path";
import { execSync } from "child_process";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, "../..device.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const defaultDevice = config.default_device;
const deviceArg = process.argv.find((x) => x.startsWith("--device="))?.split("=")[1];
const DEVICE = deviceArg || defaultDevice;
const SCRIPT = process.argv[2];

if (!DEVICE || !SCRIPT) {
  console.error("Usage: npm run exec <file.ts> -- --device=<serial>");
  process.exit(1);
}

// WebSocket server address (for AutoJS client)
const SERVER = "ws://127.0.0.1:8889";

const deviceConfig = config.devices?.[DEVICE];
const autoxConfig = deviceConfig?.autoxjs;
const defaultScriptDir = "/sdcard/autoxjs/";
const scriptDir = autoxConfig?.script_path || defaultScriptDir;

const packageName = autoxConfig?.package || "org.autojs.autojs";
// const runActivityRaw = autoxConfig?.run_activity;
// const defaultRunActivity = "org.autojs.autojs/.external.open.RunIntentActivity";
const runActivity = "org.autojs.autojs/.external.open.RunIntentActivity";
// const runActivity = runActivityRaw
//   ? runActivityRaw.includes("/")
//     ? runActivityRaw
//     : `${packageName}/${runActivityRaw}`
//   : defaultRunActivity;

// build bundle
const tmpDir = path.join(process.cwd(), ".tmp");
const bundlePath = path.join(tmpDir, "bundle.js");
if (!fs.existsSync(tmpDir)) {
  fs.mkdirSync(tmpDir, { recursive: true });
}

console.log(`[BOOTSTRAP] device=${DEVICE} script=${SCRIPT}`);
console.log(`[BOOTSTRAP] runActivity=${runActivity}`);

execSync(`npx esbuild "${SCRIPT}" --bundle --outfile="${bundlePath}" --platform=neutral --target=es5`);

const scriptCode = fs.readFileSync(bundlePath, "utf8");

const clientTemplatePath = path.join(__dirname, "../runtime/client.js");
if (!fs.existsSync(clientTemplatePath)) {
  throw new Error(`Missing ${clientTemplatePath}`);
}
const customClientPath = path.join(tmpDir, "client.custom.js");
const customizedClient = fs.readFileSync(clientTemplatePath, "utf8").replace(
  "__AUTOJS_DEVICE_ALIAS__",
  DEVICE
);
fs.writeFileSync(customClientPath, customizedClient);

const remoteClientPath = path.posix.join(scriptDir, "runtime/client.js");
const remoteClientDir = path.posix.dirname(remoteClientPath);

console.log(`[BOOTSTRAP] remoteScriptDir=${remoteClientDir}`);

console.log(`[BOOTSTRAP] setting up adb reverse :8889`);
try {
  execSync(`adb -s ${DEVICE} reverse tcp:8889 tcp:8889`, { stdio: "inherit" });
} catch (e) {
  console.warn("[BOOTSTRAP] adb reverse failed:", e.message);
}

// push client.js
execSync(`adb -s ${DEVICE} shell mkdir -p "${remoteClientDir}"`, { stdio: "inherit" });
execSync(`adb -s ${DEVICE} push "${customClientPath}" "${remoteClientPath}"`, { stdio: "inherit" });

// launch AutoJS with file:// path
console.log(`[BOOTSTRAP] launching AutoJS`);
execSync(
  `adb -s ${DEVICE} shell am start -n ${runActivity} -d "file://${remoteClientPath}"`,
  { stdio: "inherit" }
);

// Done. DO NOT OPEN WEBSOCKET HERE.
console.log("[BOOTSTRAP] Done (client started on device).");
console.log("[BOOTSTRAP] Use POST /run to execute script.");
