export const colors = [
  0xffb44c, 0x57dcff, 0xb491ff, 0x68efac, 0xff7969, 0xfd8dcc,
];
export function layout(count: number) {
  const rows = Math.ceil(count / 3),
    depth = rows * 3.5 + 2.65;
  const stations = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 3),
      col = [0, -1, 1][i % 3];
    return {
      x: col * 4.29,
      y: 0.21 * (rows - row) + 0.046,
      z: -depth / 2 + 1.49 + 3.5 * row,
      angle: col ? -col * 0.16 : 0,
      color: colors[i % 6],
    };
  });
  return { rows, stations };
}

// A station owns its approach lane. No two routes share a waypoint.
// Stride is derived from movement, never a random walk during a provider turn.
export function approach(
  station: { x: number; z: number; angle: number },
  distance: number,
) {
  const side = station.x < 0 ? 1 : -1;
  const u = Math.max(0, Math.min(distance, 1));
  const lateral = Math.max(0, (u - 0.2) / 0.8);
  return {
    x: station.x + side * 0.86 * lateral,
    z: station.z - Math.min(1, u * 5) * 0.12,
    yaw: station.angle - side * Math.sin(u * Math.PI) * 0.84,
  };
}

export function pose(
  agent: { status?: string; activity?: string } | undefined,
  age: number,
) {
  const status = agent?.status;
  const activity = agent?.activity ?? "";
  const working = status === "running";
  return {
    working,
    waiting: status === "waiting",
    done: status === "completed" && age < 1.4,
    error: status === "failed",
    talk: working && ["presenting", "communicating"].includes(activity),
    typing: working && ["typing", "testing", "debugging"].includes(activity),
    look: working && ["reviewing", "thinking", "reading"].includes(activity),
  };
}
