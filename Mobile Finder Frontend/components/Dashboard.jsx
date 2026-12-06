"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { nf, fr, today, savedAt, LS } from "@/lib/format";
import Header from "./Header";
import DateSelector from "./DateSelector";
import { usePreview, PreviewSummary, PreviewRows } from "./PreviewCard";
import ProcessStatus from "./ProcessStatus";
import DataModal from "./DataModal";
import DateStatus from "./DateStatus";
import WorkingTable from "./WorkingTable";
import ResultsCard from "./ResultsCard";
import LogBox from "./LogBox";

const POLL_MS = 2500;

export default function Dashboard({ sales = "" }) {   // sales = the signed-in sales person ("" = admin, sees everything)
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState(null);   // last /api/process/state answer
  const [conn, setConn] = useState("ok");   // ok | offline | db
  const [log, setLog] = useState([]);
  const [message, setMessage] = useState({ text: "", bad: false });
  const [busy, setBusy] = useState(false);
  const preview = usePreview(from, to || from, sales);
  const [modal, setModal] = useState("");   // which count tile's data is open in the popup
  const closeModal = useCallback(() => setModal(""), []);

  // Values the polling loop needs without re-rendering (same role as the old global ST object)
  const dates = useRef({ from: "", to: "" });
  const salesRef = useRef(sales);             // signed-in sales id, read by the polling loop
  const st = useRef({ init: false, since: 0, logRun: null, ids: [], run: null, log: [], data: null });

  const msg = (text, bad = false) => setMessage({ text, bad });
  const setDates = (f, t) => {
    dates.current = { from: f, to: t };
    setFrom(f);
    setTo(t);
  };

  const refresh = useCallback(async function refreshState() {
    const S = st.current;
    let d;
    try {
      if (!S.init) {
        const first = await api("/api/process/state?run=0&since=0");
        if (!S.init) {
          S.init = true;
          const f = LS.get("spf_from") || first.saved.date_from || today();
          const t = LS.get("spf_to") || first.saved.date_to || first.saved.date_from || today();
          dates.current = { from: f, to: t };
          setFrom(f);
          setTo(t);
        }
      }
      const f = dates.current.from, t = dates.current.to || f;
      d = await api(`/api/process/state?run=0&since=${S.since}&date_from=${f}&date_to=${t}&sales=${encodeURIComponent(salesRef.current)}`);
    } catch (e) {
      setConn(e.offline ? "offline" : "db");
      return;
    }
    setConn("ok");
    S.data = d;
    if (!d.run) {
      S.run = null; S.ids = []; S.logRun = null;
      setData(d);
      return;
    }
    S.run = d.run.id; S.ids = d.run.ids;
    const key = d.run.ids.join(",");
    if (key !== S.logRun) {          // other dates: read the log again from the start
      S.logRun = key; S.since = 0; S.log = [];
      setLog([]);
      return refreshState();
    }
    if (d.log.length) {
      d.log.forEach((l) => { S.since = Math.max(S.since, l.id); });
      // two refreshes can overlap (poll + date change) and return the same lines - keep each log id once
      const have = new Set(S.log.map((l) => l.id));
      const fresh = d.log.filter((l) => !have.has(l.id));
      if (fresh.length) {
        S.log = S.log.concat(fresh);
        setLog(S.log);
      }
    }
    setData(d);
  }, []);

  // poll the backend every 2.5 s
  useEffect(() => {
    let alive = true, timer = null;
    const loop = async () => {
      try { await refresh(); } catch (e) { /* next tick retries */ }
      if (alive) timer = setTimeout(loop, POLL_MS);
    };
    loop();
    return () => { alive = false; clearTimeout(timer); };
  }, [refresh]);

  // show a scrollbar only while its area is being scrolled
  useEffect(() => {
    const timers = new WeakMap();
    const onScroll = (e) => {
      const el = e.target === document ? document.documentElement : e.target;
      if (!el || !el.setAttribute) return;
      el.setAttribute("data-scrolling", "");
      clearTimeout(timers.get(el));
      timers.set(el, setTimeout(() => el.removeAttribute("data-scrolling"), 800));
    };
    document.addEventListener("scroll", onScroll, true);
    return () => document.removeEventListener("scroll", onScroll, true);
  }, []);

  /* Selecting a date ONLY changes the form. Nothing is processed until START is clicked. */
  const onDateChange = async (f, t) => {
    t = t || f;
    setDates(f, t);
    LS.set("spf_from", f);
    LS.set("spf_to", t);
    // Only the Pause button pauses a run - picking another date must leave running dates alone
    refresh();
  };

  const onFrom = (f) => onDateChange(f, !to || to < f ? f : to);
  const onTo = (t) => onDateChange(from, t);

  const showRun = (id) => {
    const x = data && data.runs.find((r) => r.id === id);
    if (x && x.date_from) onDateChange(x.date_from, x.date_to);
  };

  const start = async () => {
    if (busy) return;
    const f = from, t = to || from;
    if (!f) return msg("Select a date first.", true);
    if (t < f) return msg("Date To is before Date From.", true);
    setBusy(true);
    try {
      const r = await api("/api/process/save", { date_from: f, date_to: t, sales });
      const lb = fr(r.date_from, r.date_to);
      let text = r.created
        ? `Process started for ${lb}: ${nf(r.total)} SPOCs in the queue.`
        : r.resumed
          ? `Process for ${lb} started again - finding starts now (${nf(r.total)} SPOCs).`
          : `Process already running for ${lb} - showing it.` +
            (r.added ? ` ${nf(r.added)} new SPOCs added to its queue (now ${nf(r.total)}).` : "");
      if (r.paused_others) text += " Other dates were paused - only the selected date(s) are processed.";
      msg(text);
      await refresh();
    } catch (e) {
      msg(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const pauseAll = async () => {
    try {
      const r = await api("/api/pause_all", { run: st.current.run || 0, runs: st.current.ids });
      msg(r.paused
        ? `Paused ${r.paused} process${r.paused === 1 ? "" : "es"} on every machine. Other dates keep running. Press RESUME to continue.`
        : "Nothing was running.");
      await refresh();
    } catch (e) { msg(e.message, true); }
  };

  const resumeAll = async () => {
    try {
      const r = await api("/api/resume_all", { run: st.current.run || 0, runs: st.current.ids });
      msg(r.resumed
        ? `Resumed ${r.resumed} process${r.resumed === 1 ? "" : "es"} - finding starts now.` +
          (r.worker_restarted ? " (The worker had frozen and was restarted.)" : "")
        : "Nothing to resume.");
      await refresh();
    } catch (e) { msg(e.message, true); }
  };

  const runAct = async (a) => {
    const ids = st.current.ids;
    if (!ids.length) return;
    if (a === "stop" && !window.confirm("Stop this process on every machine? Unfinished SPOCs go back to the queue.")) return;
    const upN = data && data.counts ? data.counts.uploaded : 0;
    if (a === "delete" && !window.confirm(
      "Delete this process permanently?" + (ids.length > 1 ? ` (${ids.length} jobs, one per date)` : "") +
      "\n\nIts SPOC list, results and log are removed." +
      (upN
        ? `\n\n${upN} SPOC(s) that this process uploaded to CASPA are put back to the values they had before (a value somebody changed in CASPA after the upload is left alone).`
        : "\n\nNothing was uploaded to CASPA by this process.") +
      "\n\nClick START afterwards to process the date again from the beginning.")) return;
    try {
      let back = 0, kept = 0;
      for (const id of ids) {
        const r = await api(`/api/run/${id}/${a}`, {});
        back += r.restored || 0;
        kept += r.kept || 0;
      }
      if (a === "delete") {
        Object.assign(st.current, { run: null, ids: [], logRun: null });
        msg("Deleted." +
          (back ? ` ${back} uploaded value${back === 1 ? "" : "s"} put back in CASPA.` : "") +
          (kept ? ` ${kept} left as they were (changed in CASPA after the upload).` : "") +
          " Click START to process the date again.");
      }
      await refresh();
    } catch (e) { msg(e.message, true); }
  };

  // ---------- header chip ----------
  const run = data && data.run;
  let chip;
  if (conn === "offline") chip = { text: "APP STOPPED", cls: "error" };
  else if (conn === "db") chip = { text: "DATABASE UNREACHABLE", cls: "error" };
  else if (!run) chip = { text: "NO PROCESS", cls: "" };
  else {
    const s = run.status, errs = data.counts.error;
    chip = {
      text: s === "running" ? "RUNNING" : s === "stopped" ? "PAUSED" : s === "finished" ? (errs ? "COMPLETED WITH ERRORS" : "COMPLETED") : "CLOSED",
      cls: s === "running" ? "running" : s === "stopped" ? "stopped" : s === "finished" ? "done" : "",
    };
  }
  const isRunning = !!(run && run.status === "running");   // Start new run stays disabled while a run is processing
  const c = data && data.counts;
  const reloadKey = run ? [run.ids.join(","), c.done, c.error, c.uploaded, c.working, c.total].join("|") : "";

  return (
    <main className={"app" + (conn === "offline" ? " off" : "")}>
      <aside className="side">
        <Header />
        <div className="card">
          <DateSelector from={from} to={to} onFrom={onFrom} onTo={onTo} />
          <PreviewSummary from={from} state={preview} />
          <button className="btn start" onClick={start} disabled={busy || isRunning}
                  title={isRunning ? "A run is in progress - pause it to start a new run." : undefined}>
            {busy ? "Starting..." : "Start new run"}
          </button>
        </div>
        <DateStatus runs={data && data.runs} from={from} to={to || from} onShowRun={showRun} />
      </aside>

      <section className="content">
        {conn === "offline" && (
          <div className="offline">
            <b>The backend is stopped.</b> The numbers below are old and nothing is being processed on this machine.
            Start it again with <code>python spoc_finder.py</code> in the <code>backend</code> folder - this page reconnects by itself.
          </div>
        )}
        {conn === "db" && <div className="offline"><b>The database is unreachable.</b> Numbers may be out of date.</div>}
        {data && data.problems.length > 0 && (
          <div className="problems">
            {data.problems.map((p, i) => <div key={i}>{p}</div>)}
          </div>
        )}
        {message.text && (
          <div className={"msg " + (message.bad ? "err" : "ok")} role="status">{message.text}</div>
        )}

        {run ? (
          <>
            <ProcessStatus data={data} chip={chip} saved={savedAt(data)} onShowRun={showRun}
                           onPause={pauseAll} onResume={resumeAll} onRunAct={runAct} onKpi={setModal} sales={sales} />
            <WorkingTable items={data.working_on} running={run.status === "running"} />
            <PreviewRows state={preview} title="SPOCs in this run" />
            <ResultsCard ids={run.ids} reloadKey={reloadKey} sales={sales} />
            {!sales && <LogBox lines={log} />}   {/* the log names every sales person's institutes */}
            {modal && <DataModal kind={modal} ids={run.ids} sales={sales} onClose={closeModal} />}
          </>
        ) : (
          <>
            <div className="card muted empty">
              {!data ? (
                <>Select a date and click <b>Start new run</b>. It starts the process on every connected machine.</>
              ) : from ? (
                <>Nothing is processed for <b>{fr(from, to || from)}</b> yet. Click <b>Start new run</b> to begin - the data of this date will appear here.</>
              ) : (
                <>Select a date and click <b>Start new run</b>.</>
              )}
            </div>
            <PreviewRows state={preview} title="SPOCs for the selected dates" />
          </>
        )}
      </section>
    </main>
  );
}
