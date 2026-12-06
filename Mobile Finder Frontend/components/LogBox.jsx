"use client";
import { useLayoutEffect, useRef, useState } from "react";

/** Live process log, hidden until the heading is clicked. Sticks to the bottom unless the user has scrolled up. */
export default function LogBox({ lines }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const atEnd = useRef(true);

  const onScroll = () => {
    const b = box.current;
    atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40;
  };
  useLayoutEffect(() => {
    if (open && atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines, open]);

  return (
    <div className="card">
      <h2 style={{ margin: 0 }}>
        <button type="button" className="logtoggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          Process log <span className={"chev" + (open ? " up" : "")} aria-hidden="true">&#9662;</span>
        </button>
      </h2>
      {open && (
        <div className="log" ref={box} onScroll={onScroll} style={{ marginTop: 12 }}>
          {lines.map((l) => (
            <div key={l.id}>
              <span className="t">{String(l.at || "").slice(11, 19)}</span> &mdash;{" "}
              <span className={l.level === "warn" ? "w" : ""}>{(l.host ? l.host + ": " : "") + l.msg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
