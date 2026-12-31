import test from "node:test";
import assert from "node:assert/strict";
import { approach, layout, pose } from "../apps/desktop/motion.ts";

test("Unspecified work stays generic and inactive agents cannot act on stale activity", () => {
  const generic = pose({ status: "running", activity: "unknown" }, 0);
  assert.ok(
    generic.working && !generic.typing && !generic.look && !generic.talk,
  );
  for (const status of [
    "failed",
    "cancelled",
    "waiting",
    "idle",
    "completed",
    "interrupted",
  ]) {
    assert.equal(pose({ status, activity: "typing" }, 0).typing, false);
  }
  for (const activity of ["typing", "testing", "debugging"]) {
    assert.equal(pose({ status: "running", activity }, 0).typing, true);
  }
  assert.equal(
    pose({ status: "running", activity: "communicating" }, 0).talk,
    true,
  );
  assert.equal(
    pose({ status: "running", activity: "reviewing" }, 0).look,
    true,
  );
  assert.equal(pose({ status: "waiting" }, 0).waiting, true);
  assert.equal(pose({ status: "failed" }, 0).error, true);
  assert.equal(pose({ status: "completed" }, 0).done, true);
  assert.equal(pose({ status: "completed" }, 1.5).done, false);
});

test("Every pair of assigned desks has nonintersecting approach lanes for up to 12 agents", () => {
  const { stations } = layout(12);
  assert.equal(stations.length, 12);
  for (const [i, a] of stations.entries()) {
    assert.deepEqual(approach(a, 0), { x: a.x, z: a.z, yaw: a.angle });
    for (const b of stations.slice(i + 1)) {
      for (let u = 0; u <= 1; u += 0.125)
        for (let v = 0; v <= 1; v += 0.125) {
          const p = approach(a, u),
            q = approach(b, v);
          assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1.8);
        }
    }
  }
});
