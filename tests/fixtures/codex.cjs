#!/usr/bin/env node
// Offline protocol fixture. Copied into a temporary PATH by engine-runtime.test.ts.
const fs = require("node:fs");
const readline = require("node:readline");
const send = (object) => console.log(JSON.stringify(object));
const args = process.argv.slice(2);

if (args[0] === "app-server") {
  readline.createInterface({ input: process.stdin }).on("line", (line) => {
    const { id, method } = JSON.parse(line);
    if (method === "initialize") send({ id, result: {} });
    if (method === "account/rateLimits/read") {
      const primary = { usedPercent: 20, windowDurationMins: 300 };
      send({ id, result: { rateLimits: { primary } } });
    }
  });
} else {
  const schema = JSON.parse(
    fs.readFileSync(args[args.indexOf("--output-schema") + 1], "utf8"),
  );
  const job = JSON.parse(fs.readFileSync(0, "utf8").split("\n")[1]);
  let result = { success: true, summary: "Fixture task completed" };
  if (schema.properties.tasks) {
    result = {
      summary: "Two independent files",
      tasks: ["ui", "api"].map((title, index) => ({
        title,
        role: index ? "Backend Engineer" : "Frontend Engineer",
        priority: 2,
        dependencies: [],
      })),
    };
  } else if (args.includes("workspace-write")) {
    if (!["ui", "api"].includes(job.assignment))
      throw Error("Unexpected assignment");
    fs.writeFileSync(job.assignment + ".txt", job.assignment);
  } else {
    for (const name of ["ui", "api"]) {
      if (fs.readFileSync(name + ".txt", "utf8") !== name)
        throw Error("Unintegrated work");
    }
  }
  send({ type: "thread.started", thread_id: crypto.randomUUID() });
  send({
    type: "item.completed",
    item: {
      type: "command_execution",
      aggregated_output: "token=fixture-secret",
    },
  });
  send({
    type: "item.completed",
    item: { type: "agent_message", text: JSON.stringify(result) },
  });
  send({
    type: "turn.completed",
    usage: { input_tokens: 11, cached_input_tokens: 2, output_tokens: 7 },
  });
}
