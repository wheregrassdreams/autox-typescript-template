// ========== IMPORT ==========
try {
    importPackage(Packages["okhttp3"]);
    importPackage(Packages["okio"]);
} catch (e) {
    console.error("Missing OkHttp library!", e);
}

// ========== CONFIG ==========
const SERVER = "ws://127.0.0.1:8889";
const DEVICE_ALIAS = "__AUTOJS_DEVICE_ALIAS__";
const DEVICE_ID = DEVICE_ALIAS !== "__AUTOJS_DEVICE_ALIAS__"
    ? DEVICE_ALIAS
    : device.getAndroidId() || String(java.util.UUID.randomUUID());

// global WebSocket instance
var wsObj = null;


// ==========================================================
//                    GLOBAL ERROR TRACKING
// ==========================================================
function reportError(tag, err) {
    try {
        const msg = {
            type: "script.log",
            deviceId: DEVICE_ID,
            payload: `[ERROR:${tag}] ${err}`
        };
        wsObj && wsObj.send(JSON.stringify(msg));
    } catch (_) {}
}

// 捕获同步执行异常
try {
    throw new Error("test global error capture init");
} catch (e) {
    // 不打印（初始化验证）
}

// 捕获未捕获异常
try {
    // AutoJS doesn't support process, so we simulate
    // override global uncaughtException handler
    java.lang.Thread.setDefaultUncaughtExceptionHandler(
        new java.lang.Thread.UncaughtExceptionHandler({
            uncaughtException: function (thread, ex) {
                reportError("UNCAUGHT_THREAD", ex);
            }
        })
    );
} catch (_) {
    // ignore if not supported
}


// ==========================================================
//                    REALTIME LOG STREAMING
// ==========================================================
function sendLog(msg) {
    try {
        wsObj && wsObj.send(JSON.stringify({
            type: "script.log",
            deviceId: DEVICE_ID,
            payload: String(msg)
        }));
    } catch (_) {}
}



// ==========================================================
//                    CREATE WEBSOCKET CLIENT
// ==========================================================
var client = new OkHttpClient.Builder()
.retryOnConnectionFailure(true)
.pingInterval(10, java.util.concurrent.TimeUnit.SECONDS)
.build();

var request = new Request.Builder()
.url(SERVER)
.build();

function shutdownClient() {
    try {
        exit();
    } catch (e) {
        print("Client shutdown: " + e);
    }
}

var listener = new WebSocketListener({

    onOpen: function (webSocket, response) {
        wsObj = webSocket;

        // print("WebSocket: Connected");

        // send initial handshake
        webSocket.send(JSON.stringify({
            type: "client_online",
            deviceId: DEVICE_ID,
            info: {
                device: {
                    serial: DEVICE_ID,
                    brand: device.brand,
                    model: device.model,
                    release: device.release
                }
            }
        }));
    },

    onMessage: function (webSocket, msg) {
    print("WS Message:");
    print(msg);

    let data;
    try {
        data = JSON.parse(msg);
    } catch (e) {
        print("JSON parse error: " + e);
        return;
    }

        // Only handle commands
        if (data.type === "script.execute") {
            let result = null;
            let error = null;

            // --- create a sandbox print that ONLY sends logs from eval ---
            const sandboxPrint = (msg) => {
                try {
                    webSocket.send(JSON.stringify({
                        type: "script.log",
                        deviceId: DEVICE_ID,
                        payload: String(msg)
                    }));
                } catch (_) {}
            };

            // sandbox console
            const sandboxConsole = {
                log: sandboxPrint,
                error: sandboxPrint,
                warn: sandboxPrint
            };

            try {
                // build sandbox wrapper
                const wrapped = `
(function(sandboxPrint, sandboxConsole){
// local print override
var print = sandboxPrint;
var console = sandboxConsole;

${data.payload.script}
}) (sandboxPrint, sandboxConsole);
`;

                result = eval(wrapped);

            } catch (e) {
                error = e.toString();
            }

            // return result
            webSocket.send(JSON.stringify({
                type: "script.done",
                deviceId: DEVICE_ID,
                payload: result,
                error
            }));

            return;
        }

    // ignore status requests
    if (data.type === "request_status") return;

    print("Unknown WS message type: " + data.type);
},

    onClosing: function (webSocket, code, reason) {
        print("WebSocket: Closing " + code + " " + reason);
        wsObj = null;
        shutdownClient();
    },

    onClosed: function (webSocket, code, reason) {
        print("WebSocket: Closed " + code + " " + reason);
        wsObj = null;
        shutdownClient();
    },

    onFailure: function (webSocket, t, response) {
        print("WebSocket: Failure");
        print(t);
        reportError("FAILURE", t);
        wsObj = null;
        shutdownClient();
    }
});

// start WebSocket connection
client.newWebSocket(request, listener);


// ==========================================================
//                           HEARTBEAT
// ==========================================================
setInterval(() => {
    try {
        if (wsObj) {
            wsObj.send(JSON.stringify({
                type: "status",
                deviceId: DEVICE_ID,
                battery: device.getBattery()
            }));
        }
    } catch (e) {
        reportError("HEARTBEAT", e);
    }
}, 5000);


// ==========================================================
//                  PREVENT SCRIPT EXIT
// ==========================================================
setInterval(() => {}, 10000);

print("Client Script Loaded");
