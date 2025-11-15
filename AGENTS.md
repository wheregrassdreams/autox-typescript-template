# AGENTS

- **Context**: This workspace is prepared for Auto.js development. `adb` can reach the default device at `localhost:5555` (or another serial via `--device`), the WebSocket server runs at `ws://127.0.0.1:8889`, and the runtime/client files in `autojs/` are the current targets.
- **Capabilities**: I can run `npm run autojs:start`/`scripts/start-server.js` to bootstrap the server + Auto.js client and `npm run autojs:run`/`scripts/run-remote.js` to deliver scripts over WS. If the server or device becomes unreachable, I will report it instead of continuing to assume connectivity.
