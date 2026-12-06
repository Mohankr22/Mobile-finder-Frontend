"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { nf, fd, LS } from "@/lib/format";
import { PageSize, Pager } from "./Pager";
import Dashboard from "./Dashboard";
import SalesPortal from "./SalesPortal";

const TABS = [["overview", "Overview"], ["users", "Sales users"], ["reports", "Reports"], ["runs", "Process runs"]];

/** Small hook: load an admin endpoint now and again every `ms` milliseconds. */
function useLoad(path, ms) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [n, setN] = useState(0);
  useEffect(() => {
    let off = false;
    const load = () => api(path).then((r) => { if (!off) { setD(r); setErr(""); } }).catch((e) => { if (!off) setErr(e.message); });
    load();
    const i = ms ? setInterval(load, ms) : null;
    return () => { off = true; if (i) clearInterval(i); };
  }, [path, ms, n]);
  return [d, err, () => setN((x) => x + 1)];
}

const Kpi = ({ n, label, hint }) => (
  <div className="pkpi"><b>{n === null || n === undefined ? "-" : nf(n)}</b><span>{label}</span>{hint && <small className="muted">{hint}</small>}</div>
);

/* ---------------------------------------------------------------- overview: totals + processing status + controls */
function Overview() {
  const [o, oerr, reload] = useLoad("/api/admin/overview", 5000);
  const [u] = useLoad("/api/admin/sales", 30000);
  const [msg, setMsg] = useState({ text: "", bad: false });
  const [busy, setBusy] = useState("");

  const act = async (key, path, body, ok) => {
    setBusy(key); setMsg({ text: "", bad: false });
    try {
      const r = await api(path, body);
      setMsg({ text: ok(r), bad: false });
      reload();
    } catch (e) {
      setMsg({ text: e.message, bad: true });
    } finally {
      setBusy("");
    }
  };
  const users = u ? u.rows : null;
  const sum = (k) => (users ? users.reduce((a, r) => a + r[k], 0) : null);
  const t = o && o.tasks;
  const pct = t && t.total ? Math.floor(((t.done + t.error) / t.total) * 100) : 0;
  const running = o ? o.runs.running || 0 : 0;
  const hasPaused = o ? (o.runs.stopped || 0) > 0 : false;

  return (
    <>
      <div className="pkpis">
        <Kpi n={users ? users.length : null} label="Sales users" />
        <Kpi n={sum("assigned")} label="SPOCs assigned" />
        <Kpi n={sum("calls")} label="Calls done" />
        <Kpi n={t ? t.done + t.error : null} label="Completed by the finder" />
        <Kpi n={t ? t.pending + t.working : null} label="Pending" />
        <Kpi n={o ? o.found.mobiles : null} label="Mobiles found" />
        <Kpi n={o ? o.found.emails : null} label="Emails found" />
        <Kpi n={o ? o.found.landlines : null} label="Landlines found" />
      </div>

      <div className="card">
        <div className="runhead">
          <div>
            <h2>Processing status <span className="muted">&middot; all sales users</span></h2>
            {o && <span className="muted">
              {nf(running)} running &middot; {nf(o.runs.stopped || 0)} paused &middot; {nf(o.runs.finished || 0)} completed
              &middot; {nf(o.workers.filter((w) => w.online).length)} machine(s) online
            </span>}
          </div>
          <div className="acts">
            <button className="btn pause" disabled={!!busy || !running}
                    onClick={() => act("pause", "/api/pause_all", {}, (r) => `Paused ${nf(r.paused)} run(s).`)}>
              {busy === "pause" ? "Pausing..." : "Pause all"}
            </button>
            <button className="btn resume" disabled={!!busy || !hasPaused}
                    onClick={() => act("resume", "/api/resume_all", {}, (r) => `Resumed ${nf(r.resumed)} run(s).`)}>
              {busy === "resume" ? "Resuming..." : "Resume paused"}
            </button>
            <button className="btn danger" disabled={!!busy || !running}
                    onClick={() => { if (window.confirm("Stop every running run on every machine?")) act("stop", "/api/stop_all", {}, (r) => `Stopped ${nf(r.stopped)} run(s).`); }}>
              Stop all
            </button>
          </div>
        </div>
        {msg.text && <div className={"msg " + (msg.bad ? "err" : "ok")} role="status">{msg.text}</div>}
        {oerr && <div className="msg err">{oerr}</div>}
        <div className="bar" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>
        <div className="barlbl"><span>{t ? `${nf(t.done + t.error)} of ${nf(t.total)} SPOCs finished` : "Loading..."}</span><span>{pct}%</span></div>
        {t && (
          <div className="pkpis tight">
            <Kpi n={t.pending} label="Waiting" />
            <Kpi n={t.working} label="Being checked" />
            <Kpi n={t.done} label="Done" />
            <Kpi n={t.error} label="Errors" />
          </div>
        )}
      </div>

      <div className="card">
        <h2>Machines</h2>
        <div className="tw">
          <table>
            <thead><tr><th>Machine</th><th>State</th><th>Working on</th><th className="num">Done</th><th></th></tr></thead>
            <tbody>
              {!o ? <tr><td colSpan={5} className="muted">Loading...</td></tr>
                : !o.workers.length ? <tr><td colSpan={5} className="muted">No machine has reported in the last day.</td></tr>
                : o.workers.map((w) => (
                  <tr key={w.worker_id}>
                    <td><b>{w.host}</b></td>
                    <td><span className={"chip " + (w.online ? "running" : "")}>{!w.online ? "Offline" : w.command === "pause" ? "Paused" : w.state}</span></td>
                    <td>{w.institute || <span className="muted">-</span>}</td>
                    <td className="num">{nf(w.done)}</td>
                    <td className="num">
                      {w.online && (w.command === "pause"
                        ? <button className="btn" onClick={() => act("w" + w.worker_id, `/api/worker/${w.worker_id}/resume`, {}, () => `${w.host} resumed.`)}>Resume</button>
                        : <button className="btn" onClick={() => act("w" + w.worker_id, `/api/worker/${w.worker_id}/pause`, {}, () => `${w.host} paused.`)}>Pause</button>)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- sales users: table + open one user's data */
function Users() {
  const [d, err] = useLoad("/api/admin/sales", 15000);
  const [open, setOpenRaw] = useState("");
  useEffect(() => { setOpenRaw(LS.get("spf_admin_open") || ""); }, []);        // a refresh keeps the user you were viewing
  const setOpen = (v) => { setOpenRaw(v); LS.set("spf_admin_open", v); };
  const [q, setQ] = useState("");
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);

  if (open) {
    return (
      <>
        <div className="viewas">
          <button className="btn" onClick={() => setOpen("")}>&larr; Back to sales users</button>
          <span className="muted">Viewing the data of sales ID <b>{open}</b> (admin view)</span>
        </div>
        <SalesPortal key={open} sales={open} />
      </>
    );
  }
  const rows = d ? d.rows : null;
  const all = (rows || []).filter((r) => !q.trim() || r.sales.includes(q.trim()));
  const cur = Math.min(page, Math.max(0, Math.ceil(all.length / size) - 1));
  const shown = all.slice(cur * size, (cur + 1) * size);
  const sum = (k) => (rows || []).reduce((a, r) => a + r[k], 0);

  return (
    <div className="card">
      <h2>Sales users <span className="muted">&middot; assigned, calls done, completed and pending per user</span></h2>
      <div className="acts">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search sales ID"
               style={{ minWidth: 200 }} aria-label="Search sales ID" />
      </div>
      <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />
      {err && <div className="msg err">{err}</div>}
      <div className="tw">
        <table>
          <thead>
            <tr><th></th><th className="num">SPOCs assigned</th><th className="num">Calls done</th><th className="num">Completed</th>
              <th className="num">Pending</th><th className="num">Mobiles</th><th className="num">Emails</th><th className="num">Landlines</th>
              <th className="num">Runs started</th><th>Last run</th><th></th></tr>
          </thead>
          <tbody>
            {!rows ? <tr><td colSpan={11} className="muted">Loading...</td></tr>
              : !shown.length ? <tr><td colSpan={11} className="muted">No sales users found.</td></tr>
              : shown.map((r) => (
                <tr key={r.sales}>
                  <td><b>{r.sales}</b></td>
                  <td className="num">{nf(r.assigned)}</td>
                  <td className="num">{nf(r.calls)}</td>
                  <td className="num">{nf(r.completed)}</td>
                  <td className="num">{nf(r.pending)}</td>
                  <td className="num">{nf(r.mobiles)}</td>
                  <td className="num">{nf(r.emails)}</td>
                  <td className="num">{nf(r.landlines)}</td>
                  <td className="num">{nf(r.runs)}</td>
                  <td>{r.last_run || <span className="muted">-</span>}</td>
                  <td className="num"><button className="btn" onClick={() => setOpen(r.sales)}>View data</button></td>
                </tr>
              ))}
          </tbody>
          {rows && rows.length > 0 && (
            <tfoot>
              <tr><td><b>Total</b></td>
                {["assigned", "calls", "completed", "pending", "mobiles", "emails", "landlines", "runs"].map((k) => <td key={k} className="num"><b>{nf(sum(k))}</b></td>)}
                <td /><td /></tr>
            </tfoot>
          )}
        </table>
      </div>
      {all.length > 0 && <Pager page={cur} size={size} total={all.length} onPage={setPage} />}
    </div>
  );
}

/* ---------------------------------------------------------------- reports: call status + date-wise */
function Reports() {
  const [d, err] = useLoad("/api/admin/reports", 60000);
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);
  const status = d ? d.call_status : null;
  const days = d ? d.days : null;
  const max = status ? Math.max(1, ...status.map((s) => s.n)) : 1;
  const total = status ? status.reduce((a, s) => a + s.n, 0) : 0;
  const cur = days ? Math.min(page, Math.max(0, Math.ceil(days.length / size) - 1)) : 0;
  const shown = days ? days.slice(cur * size, (cur + 1) * size) : [];

  return (
    <>
      {err && <div className="msg err">{err}</div>}
      <div className="card">
        <h2>Call status report <span className="muted">&middot; all SPOCs{status ? ` (${nf(total)})` : ""}</span></h2>
        <div className="tw">
          <table>
            <thead><tr><th>Call status</th><th className="num">SPOCs</th><th className="num">Share</th><th style={{ width: "40%" }}></th></tr></thead>
            <tbody>
              {!status ? <tr><td colSpan={4} className="muted">Loading...</td></tr>
                : status.map((s) => (
                  <tr key={s.v}>
                    <td><b>{s.v}</b></td>
                    <td className="num">{nf(s.n)}</td>
                    <td className="num">{total ? ((s.n / total) * 100).toFixed(1) : 0}%</td>
                    <td><div className="bar"><i style={{ width: (s.n / max) * 100 + "%" }} /></div></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Date-wise report <span className="muted">&middot; calls per day and how far the finder is (last 120 days)</span></h2>
        <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />
        <div className="tw">
          <table>
            <thead><tr><th>Call date</th><th className="num">Calls done</th><th className="num">In finder</th><th className="num">Completed</th><th className="num">Pending</th><th>Status</th></tr></thead>
            <tbody>
              {!days ? <tr><td colSpan={6} className="muted">Loading...</td></tr>
                : !shown.length ? <tr><td colSpan={6} className="muted">No calls in this period.</td></tr>
                : shown.map((x) => (
                  <tr key={x.date}>
                    <td><b>{fd(x.date)}</b></td>
                    <td className="num">{nf(x.calls)}</td>
                    <td className="num">{x.total ? nf(x.total) : <span className="muted">-</span>}</td>
                    <td className="num">{x.total ? nf(x.completed) : <span className="muted">-</span>}</td>
                    <td className="num">{x.total ? nf(x.pending) : <span className="muted">-</span>}</td>
                    <td>{x.status ? <span className={"chip " + ({ Running: "running", Paused: "stopped", Completed: "done" }[x.status] || "")}>{x.status}</span>
                      : <span className="muted">Not started</span>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {days && days.length > 0 && <Pager page={cur} size={size} total={days.length} onPage={setPage} />}
      </div>
    </>
  );
}

/** Admin only. Overview, sales users, reports - and the process-run console (start / pause / resume a date) for admin operations. */
export default function AdminDashboard() {
  const [tab, setTab] = useState("overview");
  useEffect(() => { const t = LS.get("spf_admin_tab"); if (TABS.some((x) => x[0] === t)) setTab(t); }, []);
  const go = (t) => { setTab(t); LS.set("spf_admin_tab", t); };

  return (
    <>
      <nav className="admintabs" aria-label="Admin sections">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)}>{l}</button>)}
      </nav>
      {tab === "runs" ? <Dashboard key="runs" /> : (
        <main className="portal">
          <h1>{TABS.find((x) => x[0] === tab)[1]}</h1>
          <p className="muted">Admin dashboard - only you can see this.</p>
          {tab === "overview" && <Overview />}
          {tab === "users" && <Users />}
          {tab === "reports" && <Reports />}
        </main>
      )}
    </>
  );
}
