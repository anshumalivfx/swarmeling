const { app, BrowserWindow, dialog, ipcMain, session } = require("electron");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { homedir } = require("node:os");
const page = pathToFileURL(join(__dirname, "../../dist/index.html")).href;
if (process.platform === "darwin")
  process.env.PATH = [
    process.env.PATH,
    "/opt/homebrew/bin",
    "/usr/local/bin",
    join(homedir(), ".local/bin"),
  ].join(":");
app
  .whenReady()
  .then(async () => {
    const { Engine, validateProject } = await import("../../dist/engine.mjs");
    const engine = new Engine();
    engine.select("");
    const w = new BrowserWindow({
      width: 1480,
      height: 940,
      minWidth: 800,
      minHeight: 600,
      backgroundColor: "#0c0f13",
      webPreferences: {
        preload: join(__dirname, "preload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });
    const wc = w.webContents;
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.on("will-navigate", (e) => e.preventDefault());
    wc.on("will-attach-webview", (e) => e.preventDefault());
    session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) =>
      cb(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
    function verify(e) {
      if (
        e.sender !== wc ||
        e.senderFrame !== wc.mainFrame ||
        e.senderFrame.url !== page
      )
        throw Error("Unexpected renderer");
    }
    ipcMain.handle("state", (e) => {
      verify(e);
      return engine.state();
    });
    let modal = false;
    ipcMain.handle("action", async (e, cmd) => {
      verify(e);
      if (
        cmd?.name === "project" ||
        cmd?.name === "run" ||
        (cmd?.name === "retry" && !engine.current?.demo)
      ) {
        if (modal || engine.active) throw Error("Another operation is active");
        modal = true;
        try {
          if (cmd.name === "project") {
            const { filePaths, canceled } = await dialog.showOpenDialog(w, {
              properties: ["openDirectory"],
            });
            if (!canceled) engine.select(await validateProject(filePaths[0]));
            return;
          }
          const objective =
            cmd.name === "retry" ? engine.current?.objective : cmd.value;
          if (!engine.repo || typeof objective !== "string")
            throw Error("Choose a repository and enter an objective.");
          const result = await dialog.showMessageBox(w, {
            type: "question",
            buttons: ["Cancel", "Run Codex"],
            defaultId: 0,
            cancelId: 0,
            message: "Start independent Codex sessions?",
            detail: [
              engine.repo,
              objective,
              "Only proceed with trusted projects. This may consume allowance, execute tools and make local commits.",
            ].join("\n\n"),
          });
          if (result.response !== 1) return;
          return engine.action(cmd);
        } finally {
          modal = false;
        }
      }
      if (modal && cmd.name !== "stop")
        throw Error("Finish the open dialog first");
      return engine.action(cmd);
    });
    w.on("close", (e) => {
      if (engine.active) {
        e.preventDefault();
        engine
          .action({ name: "stop" })
          .then(() => engine.finished)
          .finally(() => w.close());
      }
    });
    await w.loadURL(page);
  })
  .catch((err) => {
    console.error(err.message);
    app.exit(1);
  });
app.on("window-all-closed", () => app.quit());
