// Exercise the bundled renderer and isolated preload without launching Codex.
import { _electron as electron } from "playwright-core";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const home = await mkdtemp(join(tmpdir(), "swarmeling-smoke-"));
await mkdir("artifacts", { recursive: true });
const errors = [];
let app;
try {
  app = await electron.launch({
    executablePath: process.env.SWARMELING_TEST_APP,
    args: [
      ...(process.env.SWARMELING_TEST_APP ? [] : ["."]),
      "--user-data-dir=" + join(home, "profile"),
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
    env: { ...process.env, SWARMELING_HOME: home },
  });
  const page = await app.firstWindow();
  if (process.platform === "darwin") {
    await app.evaluate(({ app, BrowserWindow }) => {
      app.focus({ steal: true });
      const win = BrowserWindow.getAllWindows()[0];
      win.webContents.setBackgroundThrottling(false);
      win.show();
      win.focus();
    });
    await page.bringToFront();
  }
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const nav = (name) =>
    page.locator("nav").getByRole("button", { name, exact: true }).click();
  const screenshot = (name) =>
    page.screenshot({ path: "artifacts/" + name + ".png" });
  await button("Run demo").waitFor();
  assert.equal(await page.evaluate(() => typeof window.require), "undefined");
  assert.equal(
    await page.evaluate(async () => {
      try {
        await window.swarm.action("unknown-action");
        return false;
      } catch {
        return true;
      }
    }),
    true,
  );
  await screenshot("startup");
  console.log("Startup", await page.evaluate(() => document.visibilityState));
  await button("Run demo").press("Enter");
  await page.getByText("Simulated demo", { exact: true }).waitFor();
  const scene = page.locator(".world canvas[data-fps]");
  await scene.waitFor({ timeout: 30000 });
  await page.waitForFunction(
    () => Number(document.querySelector(".world canvas")?.dataset.sample) >= 2,
    null,
    { timeout: 45000 },
  );
  const fps = Number(await scene.getAttribute("data-fps"));
  assert(fps > 0);
  const metrics = {
    fps,
    lighting: await scene.getAttribute("data-lighting"),
    backend: "SwiftShader",
    preset: "Medium",
    platform: process.platform,
    viewport: await scene.boundingBox(),
  };
  console.log("Rendering sample", metrics);
  await writeFile("artifacts/metrics.json", JSON.stringify(metrics, null, 2));
  await screenshot("headquarters");
  await page.screenshot({
    path: "artifacts/demo.jpg",
    type: "jpeg",
    quality: 78,
  });
  await page.locator(".roster button").first().click();
  await button("Follow").click();
  await button("Close inspector").click();
  await nav("Task Graph");
  assert.equal(await page.locator(".node").count(), 7);
  await screenshot("graph");
  await nav("Terminal");
  await page.locator(".xterm").waitFor();
  await page.getByPlaceholder("Search output").fill("task.created");
  await nav("Usage");
  await page.getByText("Weekly window", { exact: true }).waitFor();
  await nav("Settings");
  await page.getByText("Use 2D dashboard").click();
  await nav("Headquarters");
  await button("Show 3D").waitFor();
  await button("Run demo").waitFor({ timeout: 30000 });
  await nav("Changes");
  await page.locator("pre").first().waitFor();
  await nav("Sessions");
  await nav("Swarms");
  await nav("Agents");
  await nav("Projects");
  await nav("Headquarters");
  await button("Run demo").click();
  await button("Pause scheduling").click();
  await button("Resume").click();
  await button("Stop swarm").click();
  await button("Run demo").waitFor();
  assert.equal(
    await page.evaluate(
      async () => (await window.swarm.state()).session.status,
    ),
    "cancelled",
  );
  assert.deepEqual(errors, []);
} finally {
  if (app) await app.close();
  await rm(home, { recursive: true, force: true });
}
