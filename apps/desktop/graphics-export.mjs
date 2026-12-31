// Export the procedural mesh rigs for offline art and animation. Runtime canvas
// textures and additive light sprites are screen-space effects and are omitted.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { writeFile } from "node:fs/promises";
import { studio } from "./graphics.js";
import { layout } from "./motion.ts";
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const scene = new T.Scene();
const art = studio(null, scene);
const { stations, rows } = layout(6);
art.build(stations, rows);
stations.forEach((s, i) => {
  const b = art.bot(i, s);
  b.halo.visible = false;
  b.root.name = "Swarmeling-" + (i + 1);
  b.head.name = "Head";
  b.body.name = "Torso";
  for (let j = 0; j < 2; j++) {
    b.arms[j].name = j ? "Arm.L" : "Arm.R";
    b.arms[j].rotation.x = -0.36;
    b.legs[j].name = j ? "Leg.L" : "Leg.R";
  }
});
scene.traverse((o) => {
  if (o.material?.transparent || o.material?.wireframe) o.visible = false;
});
scene.updateMatrixWorld();
const data = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(process.argv[2] || "headquarters.glb", new Uint8Array(data));
art.dispose();
