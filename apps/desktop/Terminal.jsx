import React, { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

export default function Output({ lines }) {
  const host = useRef(null),
    term = useRef(null),
    previous = useRef([]);
  useEffect(() => {
    const t = new Terminal({
      theme: {
        background: "#090c10",
        foreground: "#d8e7ea",
        cursor: "#090c10",
      },
      fontFamily: "Menlo, Consolas, monospace",
      fontSize: 13,
      lineHeight: 1.45,
      disableStdin: true,
      convertEol: true,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.open(host.current);
    term.current = t;
    previous.current = [];
    const observer = new ResizeObserver(() => fit.fit());
    observer.observe(host.current);
    requestAnimationFrame(() => {
      if (term.current === t) fit.fit();
    });
    return () => {
      observer.disconnect();
      term.current = null;
      t.dispose();
    };
  }, []);
  useEffect(() => {
    const t = term.current;
    if (!t) return;
    const append = previous.current.every((row, i) => row === lines[i]);
    if (!append) t.reset();
    const rows = append ? lines.slice(previous.current.length) : lines;
    if (rows.length)
      t.writeln(rows.join("\n").replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ""));
    previous.current = lines;
  }, [lines]);
  return <div className="console" ref={host} />;
}
