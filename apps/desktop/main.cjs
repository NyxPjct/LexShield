const { app, BrowserWindow, dialog, session, shell, utilityProcess } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { mkdir, mkdtemp, rm, writeFile } = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const smoke = process.argv.includes("--smoke-test");
const isWindows = process.platform === "win32";
let backend;
let web;
let bridge;
let smokeStorage;
let quitting = false;

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function startupPort(child, expression) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error("Tempo de inicialização excedido.")), 45_000);
    const stop = () => clearTimeout(timeout);
    child.once("exit", code => { stop(); reject(new Error(`Serviço encerrado (${code}).`)); });
    child.once("error", error => { stop(); reject(error); });
    child.stderr?.resume();
    child.stdout.on("data", chunk => {
      output = (output + chunk.toString()).slice(-4096);
      const match = output.match(expression);
      if (match) { stop(); resolve(Number(match[1])); }
    });
  });
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) {
        await response.body?.cancel();
        return;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error("O serviço local não respondeu.");
}

async function startServices() {
  const root = app.isPackaged ? path.join(process.resourcesPath, "lexshield") : path.join(__dirname, "stage");
  const storage = smoke ? await mkdtemp(path.join(os.tmpdir(), "lexshield-smoke-")) : app.getPath("userData");
  if (smoke) smokeStorage = storage;
  await mkdir(storage, { recursive: true });
  const token = randomBytes(32).toString("hex");
  const fromEnvironment = name => process.env[name] || "";
  const backendEnv = {
    ...process.env,
    LEXSHIELD_LOCAL_DB: path.join(storage, "lexshield.db"),
    LEXSHIELD_DESKTOP_TOKEN: token,
    LEXSHIELD_TESSERACT: path.join(root, "ocr", isWindows ? "tesseract.exe" : "tesseract"),
    TESSDATA_PREFIX: path.join(root, "ocr", "tessdata"),
    COOKIE_SECURE: "false",
    AI_ENABLED: String(!smoke && Boolean(fromEnvironment("OPENAI_API_KEY"))),
    OPENAI_API_KEY: smoke ? "" : fromEnvironment("OPENAI_API_KEY"),
    REVIEWED_SOURCE_CATALOG: smoke ? "" : fromEnvironment("REVIEWED_SOURCE_CATALOG"),
    OCR_LANG: "por",
    PYTHONUTF8: "1",
    LEXSHIELD_OCR_DIAGNOSTICS: smoke ? fromEnvironment("LEXSHIELD_OCR_DIAGNOSTICS") : "",
  };
  backend = spawn(path.join(root, "backend", isWindows ? "lexshield-engine.exe" : "lexshield-engine"), [], {
    cwd: storage,
    env: backendEnv,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const apiPort = startupPort(backend, /LEXSHIELD_API_PORT=(\d+)\r?\n/);

  const reservation = http.createServer();
  const webPort = await listen(reservation);
  await new Promise(resolve => reservation.close(resolve));
  const webEnv = { ...process.env };
  for (const name of ["OPENAI_API_KEY", "REVIEWED_SOURCE_CATALOG", "NODE_OPTIONS", "NODE_PATH"]) {
    delete webEnv[name];
  }
  web = utilityProcess.fork(path.join(root, "web", "server.js"), [], {
    serviceName: "LexShield interface",
    stdio: "pipe",
    env: {
      ...webEnv,
      PORT: String(webPort),
      HOSTNAME: "127.0.0.1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  web.stderr?.resume();
  web.stdout?.resume();
  const backendPort = await apiPort;
  let origin;
  bridge = http.createServer((request, response) => {
    if (!origin || !request.url?.startsWith("/") || request.url.startsWith("//") ||
        request.headers.host !== new URL(origin).host ||
        (request.headers.origin && request.headers.origin !== origin)) {
      response.writeHead(403).end();
      return;
    }
    const isApi = request.url.startsWith("/api/v1/");
    const headers = { ...request.headers };
    delete headers.connection;
    delete headers["x-lexshield-desktop"];
    if (isApi) headers["x-lexshield-desktop"] = token;
    const upstream = http.request({
      hostname: "127.0.0.1",
      port: isApi ? backendPort : webPort,
      method: request.method,
      path: request.url,
      headers,
      timeout: 30_000,
    }, incoming => {
      response.writeHead(incoming.statusCode, incoming.headers);
      incoming.pipe(response);
    });
    upstream.on("error", () => {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    upstream.on("timeout", () => upstream.destroy());
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  });
  origin = `http://127.0.0.1:${await listen(bridge)}`;
  await Promise.all([waitFor(origin), waitFor(`${origin}/api/v1/health`)]);
  return origin;
}

async function show(origin) {
  const browserSession = session.fromPartition("persist:lexshield-desktop");
  browserSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  browserSession.setPermissionCheckHandler(() => false);
  browserSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: /^https?:/.test(details.url) && new URL(details.url).origin !== origin });
  });
  const window = new BrowserWindow({
    width: 1240,
    height: 900,
    minWidth: 640,
    minHeight: 560,
    title: "LexShield AI",
    backgroundColor: "#100d17",
    autoHideMenuBar: true,
    webPreferences: { session: browserSession, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === "https:") void shell.openExternal(url);
    return { action: "deny" };
  });
  await window.loadURL(origin);
  return window;
}

function shutdown() {
  if (quitting) return;
  quitting = true;
  bridge?.closeAllConnections();
  bridge?.close();
  web?.kill();
  if (backend?.pid && backend.exitCode === null) {
    if (isWindows) {
      spawnSync(path.join(process.env.SystemRoot, "System32", "taskkill.exe"),
        ["/PID", String(backend.pid), "/T", "/F"], { windowsHide: true, timeout: 5_000 });
    } else {
      backend.kill();
    }
  }
}

if (!smoke && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const window = BrowserWindow.getAllWindows().at(0);
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("before-quit", shutdown);
  app.on("window-all-closed", () => app.quit());

  app.whenReady().then(async () => {
    let status = 0;
    try {
      const origin = await startServices();
      if (smoke) {
        await require("./smoke.cjs").run(origin);
        await writeFile(process.env.LEXSHIELD_SMOKE_RESULT, "PASS\n");
      } else {
        await show(origin);
        return;
      }
    } catch (error) {
      status = 1;
      if (smoke) {
        if (process.env.LEXSHIELD_SMOKE_RESULT) {
          await writeFile(process.env.LEXSHIELD_SMOKE_RESULT, `FAIL: ${error.message}\n`);
        }
      } else {
        dialog.showErrorBox("LexShield AI", `O aplicativo não conseguiu iniciar. ${error.message}`);
      }
    }
    shutdown();
    if (smokeStorage) {
      await rm(smokeStorage, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    }
    app.exit(status);
  });
}
