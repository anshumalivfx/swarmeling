import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { studio } from "./graphics.js";

import { layout, pose, approach } from "./motion.ts";

export default function Scene(props) {
  const host = useRef(null),
    current = useRef(props);
  const [failed, setFailed] = useState(false);
  current.current = props;
  const n = Math.max(6, props.agents.length);
  useEffect(() => {
    if (failed) return;
    const element = host.current;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({
        alpha: true,
        antialias: props.preset !== "Low",
      });
    } catch {
      setFailed(true);
      return;
    }
    const gl = renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const software =
      debug &&
      /swiftshader|llvmpipe|software rasterizer/i.test(
        gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      );
    const light = !!software || props.battery || props.preset === "Low";
    const canvas = renderer.domElement;
    canvas.dataset.lighting = light ? "light" : "standard";

    canvas.style.cssText =
      "display:block;width:100%;height:100%;touch-action:none";
    canvas.setAttribute(
      "aria-label",
      "Headquarters. Drag to orbit, right drag to pan, scroll to zoom and select robots to inspect.",
    );
    element.appendChild(canvas);
    const lost = () => setFailed(true);
    canvas.addEventListener("webglcontextlost", lost);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.23;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 150);
    const controls = new OrbitControls(camera, canvas);
    const { rows, stations } = layout(n);
    controls.target.set(0, 1.97, 0);
    camera.position.set(7, 16, 24);
    controls.enableDamping = true;
    controls.minZoom = 0.65;
    controls.maxZoom = 4.8;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.1;
    controls.update();
    const key = new T.DirectionalLight(0xffdfac, 2.65);
    key.position.set(5, 10, 4);
    const rim = new T.DirectionalLight(0x86bcff, 2.8);
    rim.position.set(-5, 6, -4);
    scene.add(key, rim, new T.HemisphereLight(0xffeedb, 0x847693, 0.75));
    const quality = ["Low", "Medium", "High", "Cinematic"].indexOf(
      props.preset,
    );
    if (quality >= 1 && !light) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      key.castShadow = true;
      key.shadow.mapSize.setScalar([512, 1024, 1536, 2048][quality]);
      Object.assign(key.shadow.camera, {
        left: -10,
        right: 10,
        top: 10,
        bottom: -10,
        near: 0.2,
        far: 35,
      });
      key.shadow.normalBias = 0.025;
      key.shadow.bias = -0.0004;
    }
    const art = studio(renderer, scene, light);
    const core = art.build(stations, rows);
    const bots = stations.map((s, i) => art.bot(i, s));
    scene.traverse((o) => {
      if (o.isMesh && o.material.isMeshStandardMaterial) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    let dpr = Math.min(
      devicePixelRatio,
      software ? 0.85 : props.battery ? 1 : [1, 1.5, 2, 2.5][quality] || 1.5,
    );
    function resize() {
      const { clientWidth: w, clientHeight: h } = element;
      if (!(w * h)) return;
      const a = w / h,
        b = Math.max(8.9 / a, 6.38 + 1.14 * (rows - 2));
      Object.assign(camera, { left: -a * b, right: a * b, top: b, bottom: -b });
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    let start;
    const down = (e) => {
      start = [e.clientX, e.clientY];
    };
    function click(e) {
      if (!start || Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 5)
        return;
      const rect = canvas.getBoundingClientRect(),
        ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          (2 * (e.clientX - rect.left)) / rect.width - 1,
          1 - (2 * (e.clientY - rect.top)) / rect.height,
        ),
        camera,
      );
      const hit = ray
        .intersectObjects(
          bots.filter((b) => b.root.visible).map((b) => b.root),
          true,
        )
        .find((v) => v.object.isMesh && !v.object.material.transparent);
      if (hit) {
        let o = hit.object;
        while (o.parent !== scene) o = o.parent;
        const a = current.current.agents[bots.findIndex((b) => b.root === o)];
        if (a) current.current.onSelect(a.id);
      }
    }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("click", click);
    let frame,
      last = 0,
      check = 0,
      frames = 0,
      following = false;
    const damp = T.MathUtils.damp;
    function tick(now) {
      frame = requestAnimationFrame(tick);
      const { agents, selected, reduced, battery, follow } = current.current;
      if (
        document.hidden ||
        now - last < 1000 / (battery ? 24 : reduced ? 30 : 60) - 1
      )
        return;
      const dt = Math.min(0.1, (now - last) * 0.001),
        t = now * 0.001;
      last = now;
      if (!reduced) core.rotation.set(0.24, t * 0.51, 0.22);
      if (!check) check = now;
      else frames++;
      if (now - check > 2000) {
        const fps = (frames * 1000) / (now - check);
        canvas.dataset.fps = fps.toFixed(1);
        canvas.dataset.sample = String(1 + Number(canvas.dataset.sample || 0));
        if (!battery && !reduced && fps < 34 && dpr > 0.8) {
          dpr = Math.max(0.8, dpr - 0.2);
          resize();
        }
        frames = 0;
        check = now;
      }
      let target;
      bots.forEach((b, i) => {
        const a = agents[i],
          s = stations[i];
        b.root.visible = !!a;
        const focus = a && a.id === selected;
        b.halo.visible = !!focus;
        if (focus && follow) target = b.root.position;
        const status = a?.status ?? "idle";
        if (b.status !== status || b.id !== a?.id) {
          b.id = a?.id;
          b.status = status;
          b.since = t;
        }
        const age = t - b.since;
        const { working, done, error, talk, typing, look, waiting } = pose(
          a,
          age,
        );
        const destination = status === "idle" || status === "pending" ? 1 : 0;
        const previous = b.distance ?? (working ? 1 : destination);
        const distance = reduced
          ? destination
          : previous +
            Math.sign(destination - previous) *
              Math.min(dt * 0.95, Math.abs(destination - previous));
        b.distance = distance;
        const waypoint = approach(s, distance);
        b.root.position.set(waypoint.x, s.y, waypoint.z);
        b.root.rotation.y = waypoint.yaw;
        const stride = reduced ? 0 : Math.sin(distance * Math.PI * 4);
        const wave = reduced ? 0 : Math.sin(t * 2.2 + i * 4);
        b.body.position.y = reduced
          ? 0
          : 0.019 * wave +
            Math.abs(stride) * 0.084 +
            (done ? 0.14 * Math.abs(Math.sin(age * 7)) : 0);
        b.head.rotation.x = damp(
          b.head.rotation.x,
          error ? 0.51 : working ? 0.19 + wave * 0.07 : -0.08 + wave * 0.039,
          7,
          dt,
        );
        b.head.rotation.y = damp(
          b.head.rotation.y,
          talk ? 0.62 : look ? -0.25 + wave * 0.17 : wave * 0.081,
          6,
          dt,
        );
        b.head.rotation.z = damp(
          b.head.rotation.z,
          waiting || error ? 0.22 : 0,
          7,
          dt,
        );
        for (let j = 0; j < 2; j++) {
          const sign = j ? 1 : -1;
          b.eyes[j].scale.y = error ? 0.23 : 1;
          b.legs[j].rotation.x = stride * sign * 0.66;
          const arm = b.arms[j];
          const pitch = typing
            ? -0.48 + (reduced ? 0 : 0.19 * Math.sin(t * 14) * sign)
            : look && !j
              ? -1.71
              : working
                ? -0.37
                : -0.12;
          arm.rotation.x = damp(
            arm.rotation.x,
            pitch + stride * sign * 0.3,
            12,
            dt,
          );
          arm.rotation.z = damp(
            arm.rotation.z,
            sign *
              (done
                ? 2.48
                : waiting && j
                  ? 2.13
                  : talk && j
                    ? 1.94 + 0.37 * wave
                    : 0.035),
            7,
            dt,
          );
        }
      });
      if (target || following) {
        const delta = (
          target
            ? target.clone().add(new T.Vector3(0, 1.27, 0))
            : new T.Vector3(0, 1.97, 0)
        ).sub(controls.target);
        delta.multiplyScalar(reduced ? 1 : 1 - Math.exp(-dt * 5));
        camera.position.add(delta);
        controls.target.add(delta);
        camera.zoom = reduced
          ? target
            ? 2.34
            : 1
          : damp(camera.zoom, target ? 2.34 : 1, 5, dt);
        camera.updateProjectionMatrix();
        following = !!target || delta.length() > 0.001;
      }
      controls.update();
      renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("click", click);
      art.dispose();
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [n, props.preset, props.battery, failed]);
  if (failed)
    return (
      <div style={{ padding: 24, paddingTop: 80 }}>
        WebGL unavailable
        {props.agents.map((a) => (
          <button key={a.id} onClick={() => props.onSelect(a.id)}>
            {a.name} · {a.status}
          </button>
        ))}
      </div>
    );
  return (
    <div
      ref={host}
      style={{
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background:
          "radial-gradient(ellipse at 50% 46%,#30303c 0%,#171821 54%,#0b0c12 88%)",
      }}
    />
  );
}
