"use client";
import { useState } from "react";
import { nf, fr } from "@/lib/format";
import { PageSize, Pager } from "./Pager";

const LABEL = { finished: "Completed", running: "Running", stopped: "Paused", closed: "Closed" };
const CLS = { finished: "done", running: "running", stopped: "stopped", closed: "" };

/** One row per call date: the newest job of that day (an open job wins over a closed one). */
function perDate(runs) {
  const by = {};
  for (const r of runs || []) {
    if (!r.date_from || r.date_from !== r.date_to) continue;       // only single-day jobs
    const cur = by[r.date_from];
    const better = !cur || (cur.status === "closed" && r.status !== "closed") ||
      ((cur.status === "closed") === (r.status === "closed") && r.id > cur.id);
    if (better) by[r.date_from] = r;
  }
  return Object.values(by).sort((a, b) => (a.date_from < b.date_from ? 1 : -1));
}

/** Which dates are completed, running or paused (sidebar). Click a date to open it. */
export default function DateStatus({ runs, from, to, onShowRun }) {
  const all = perDate(runs);
  const [size, setSize] = useState(5);
  const [page, setPage] = useState(0);
  if (!all.length) return null;
  const cur = Math.min(page, Math.max(0, Math.ceil(all.length / size) - 1));   // the list can get shorter
  const rows = all.slice(cur * size, (cur + 1) * size);
  const done = all.filter((r) => r.status === "finished").length;

  return (
    <div className="card dstat">
      <h2>Processed dates <span className="muted">&middot; {done} of {all.length} completed</span></h2>
      {all.length > 5 && <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />}
      <ul>
        {rows.map((r) => {
          const active = from && r.date_from >= from && r.date_from <= (to || from);
          return (
            <li key={r.id}>
              <button type="button" className={active ? "on" : ""} onClick={() => onShowRun(r.id)}
                      title={`Open ${fr(r.date_from, r.date_to)}`}>
                <span className="dd">{fr(r.date_from, r.date_to)}</span>
                <span className="ds">{nf(r.finished)} / {nf(r.total)}</span>
                <span className={"chip " + (CLS[r.status] || "")}>{LABEL[r.status] || r.status}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <Pager page={cur} size={size} total={all.length} onPage={setPage} simple />
    </div>
  );
}
