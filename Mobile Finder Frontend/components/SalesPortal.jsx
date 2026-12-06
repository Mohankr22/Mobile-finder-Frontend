"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { nf, fd, LS } from "@/lib/format";
import { PageSize, Pager } from "./Pager";

// the page remembers what you were looking at (tab, filters, page) so a refresh shows the same screen
const memKey = (sales) => "spf_ui_" + sales;
const recall = (sales) => { try { return JSON.parse(LS.get(memKey(sales))) || {}; } catch (e) { return {}; } };

const NONE = { from: "", to: "", show: "called", statuses: [], mobile: "", email: "", q: "", found: "" };
// the Call status list offers only these six; "Switched Off" also stands for the other spellings of it in the data
const STATUS_CHOICES = ["Switched Off", "Number Not Available", "Connected - Not Relevant", "Data Correction Required", "Wrong Number", "No"];
const STATUS_SPELLINGS = { "Switched Off": ["Switched Off", "Switch Off", "Switched Off Number"] };
const spell = (list) => list.flatMap((v) => STATUS_SPELLINGS[v] || [v]);
const FOUND_TEXT = { mobile: "mobile found", email: "email found", landline: "landline found", uploaded: "uploaded to CASPA" };

function foundText(f) {
  if (!f) return null;
  if (f.status === "pending") return "Waiting";
  if (f.status === "working") return "Being checked";
  if (f.status === "error") return "Error";
  if (f.status === "cancelled") return "Cancelled";
  return f.verification || "Done";
}

const Kpi = ({ n, label, onClick, hint, active }) => {
  const body = <><b>{n === null || n === undefined ? "-" : nf(n)}</b><span>{label}</span>{hint && <small className="muted">{hint}</small>}</>;
  return onClick ? <button type="button" className={"pkpi click" + (active ? " active" : "")} onClick={onClick} aria-pressed={!!active}>{body}</button> : <div className="pkpi">{body}</div>;
};

/** The signed-in sales person's own dashboard. Everything here is asked from the backend with their sales ID and is checked there. */
export default function SalesPortal({ sales }) {
  const [mem] = useState(() => recall(sales));
  const [tab, setTab] = useState(mem.tab === "reports" ? "reports" : "spocs");
  const clean = (o) => ({ ...NONE, ...(o || {}), statuses: ((o && o.statuses) || []).filter((v) => STATUS_CHOICES.includes(v)) });
  const [f, setF] = useState(() => clean(mem.f));        // what is typed / selected in the filter boxes
  const [ap, setAp] = useState(() => clean(mem.ap));      // the filters that were applied (Apply button) - the table, Run and the download use these
  const [page, setPage] = useState(Number(mem.page) || 0);
  const [per, setPer] = useState([5, 10, 20, 50, 100].includes(mem.per) ? mem.per : 10);
  const [d, setD] = useState(null);
  const [rep, setRep] = useState(null);
  const [popup, setPopup] = useState("");   // which card is open in the pop-up: mobile | email | landline | uploaded
  const [statOpts, setStatOpts] = useState(STATUS_CHOICES.map((v) => ({ v, n: 0 })));   // call statuses with their SPOC count inside the chosen dates
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", bad: false });
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);   // true from Apply / page change until the new data arrives (not on the 6 s refresh)
  const lastKey = useRef("");
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));

  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } setPage(0); }, [ap, per]);   // not on the first render: keep the remembered page
  useEffect(() => { LS.set(memKey(sales), JSON.stringify({ tab, f, ap, page, per })); }, [sales, tab, f, ap, page, per]);
  useEffect(() => {   // follows the finder; a hidden tab does not ask
    const i = setInterval(() => { if (!document.hidden) setTick((n) => n + 1); }, 10000);
    return () => clearInterval(i);
  }, []);

  const body = () => ({ sales, q: ap.q, date_from: ap.from, date_to: ap.from ? (ap.to || ap.from) : ap.to,
                        statuses: spell(ap.statuses), mobile: ap.mobile, email: ap.email, called: ap.show === "called", found: ap.found });

  useEffect(() => {
    let off = false;
    const key = JSON.stringify([sales, ap, page, per]);
    if (key !== lastKey.current) { lastKey.current = key; setLoading(true); }
    api(`/api/mine?page=${page}&per=${per}`, body())
      .then((r) => { if (!off) { setD(r); setErr(""); setLoading(false); } })
      .catch((e) => { if (!off) { setErr(e.message); setLoading(false); } });
    return () => { off = true; };
  }, [sales, ap, page, per, tick]);

  useEffect(() => {   // the status list and its numbers follow the From / To dates (and Show) in the filter boxes
    let off = false;
    const t = setTimeout(() => {
      api("/api/mine/statuses", { sales, date_from: f.from, date_to: f.from ? (f.to || f.from) : f.to, called: f.show === "called" })
        .then((r) => { if (!off) setStatOpts(r.statuses); }).catch(() => {});
    }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [sales, f.from, f.to, f.show]);

  const repKey = useRef("");
  useEffect(() => {
    let off = false;
    const key = JSON.stringify([sales, ap]);
    if (key !== repKey.current) { repKey.current = key; setRep(null); }   // numbers show "-" until the filtered ones arrive
    api("/api/mine/reports", body()).then((r) => { if (!off) setRep(r); }).catch(() => {});
    return () => { off = true; };
  }, [sales, ap, tick]);

  const run = async () => {
    if (busy) return;   // one click = one run, a second click while it starts does nothing
    setBusy(true); setMsg({ text: "", bad: false });
    try {
      const r = await api("/api/mine/run", body());
      setMsg({ text: `Started: exactly your ${nf(r.count)} filtered SPOCs are being executed.` +
        (r.taken_over ? ` ${nf(r.taken_over)} of them were waiting in another job and were moved here.` : "") +
        (r.skipped_busy ? ` ${nf(r.skipped_busy)} are being checked right now and finish where they are.` : ""), bad: false });
      setTick((n) => n + 1);
    } catch (e) {
      setMsg({ text: e.message, bad: true });
    } finally {
      setBusy(false);
    }
  };
  const control = async (action) => {
    if (busy) return;
    setBusy(true); setMsg({ text: "", bad: false });
    try {
      await api("/api/mine/control", { sales, action });
      setMsg({ text: action === "pause" ? "Paused: your run stops now; the SPOCs not yet checked wait until you press Resume." : "Resumed: your run carries on.", bad: false });
      setTick((n) => n + 1);
    } catch (e) {
      setMsg({ text: e.message, bad: true });
    } finally {
      setBusy(false);
    }
  };
  const apply = (e) => { e.preventDefault(); setAp(f); };
  const clear = () => { setF(NONE); setAp(NONE); };
  const jump = (patch) => { const n = { ...NONE, ...patch }; setF(n); setAp(n); setTab("spocs"); };   // a report number -> the matching SPOCs
  const filtered = JSON.stringify(ap) !== JSON.stringify(NONE);
  const changed = JSON.stringify(f) !== JSON.stringify(ap);   // boxes edited but not applied yet
  const act = d ? d.active.waiting + d.active.working : 0;
  // is my work running, stopped (paused) or is there nothing waiting? - shown as a light that blinks while it runs
  const live = !d || !rep ? null
    : rep.pending === 0 && rep.completed > 0 ? "completed"
    : act > 0 ? "running" : d.active.paused > 0 ? "stopped" : "idle";
  const runnable = d ? Math.max(d.total - d.busy - d.done, 0) : 0;   // SPOCs that are neither being checked right now nor completed
  const allDone = !!d && d.total > 0 && d.done >= d.total;
  const running = !!d && d.mine_running > 0;   // my run of these SPOCs is going - Run stays locked until it ends

  const queued = rep ? rep.completed + rep.pending : 0;
  const pct = queued ? Math.floor((rep.completed / queued) * 100) : 0;
  const max = rep ? Math.max(1, ...rep.call_status.map((s) => s.n)) : 1;
  const assigned = rep ? rep.assigned : 0;

  return (
    <main className="portal">
      <h1>B2I SPOC Mobile Finder</h1>
      <p className="muted">Sales ID {sales} &middot; only your own SPOCs are shown here.</p>

    <div className="card">
      <form className="pfilters" onSubmit={apply}>
        <div><label htmlFor="pf">From</label><input type="date" id="pf" value={f.from} onChange={set("from")} /></div>
        <div><label htmlFor="pt">To</label><input type="date" id="pt" value={f.to} onChange={set("to")} /></div>
        <div>
          <label htmlFor="psh">Show</label>
          <select id="psh" value={f.show} onChange={set("show")}>
            <option value="called">Called SPOCs</option>
            <option value="all">All assigned SPOCs</option>
          </select>
        </div>
        <div>
          <label>Call status</label>
          <StatusPicker options={statOpts} value={f.statuses} onChange={(v) => setF((o) => ({ ...o, statuses: v }))} />
        </div>
        <button className="btn apply" type="submit" disabled={!changed || loading}>{loading ? "Loading..." : "Apply"}</button>
        {(filtered || changed) && <button className="btn" type="button" onClick={clear}>Clear</button>}
      </form>
      <div className="runbar">
        <span className="runcounts">
          {d && !loading ? (
            <>
              <span><b>{nf(d.total)}</b> SPOCs {filtered ? "match your filters" : "shown"}</span>
              <span className="sep">&rarr;</span>
              <span><b>{nf(runnable)}</b> will be executed</span>
              {d.done > 0 && <span className="muted"> &middot; {nf(d.done)} already completed</span>}
              {d.busy > 0 && <span className="muted"> &middot; {nf(d.busy)} being checked right now (finish where they are)</span>}
              {changed && <span className="muted"> &middot; click Apply to use the changed filters</span>}
            </>
          ) : "Loading..."}
        </span>
        <span className="runbtns">
          <button className="btn" onClick={() => control("pause")} disabled={busy || !d || !d.runs_going}
                  title={d && d.runs_going ? "Stop your run for now" : "Nothing is running"}>Pause</button>
          <button className="btn" onClick={() => control("resume")} disabled={busy || !d || !d.runs_paused}
                  title={d && d.runs_paused ? "Carry on with your paused run" : "Nothing is paused"}>Resume</button>
          <button className="btn start" onClick={run} disabled={busy || running || changed || loading || !d || !runnable || d.total > d.max}
                  title={running ? "These SPOCs are running now - Run unlocks when they finish." : d && d.total > d.max ? "Too many SPOCs - narrow the filters." : allDone ? "All of these SPOCs are completed - nothing to run." : d && d.total && !runnable ? "All of these SPOCs are already being checked." : undefined}>
            {busy ? "Starting..." : running ? "Running..." : allDone ? "Completed" : d && d.total && !runnable ? "Already being checked" : "Run"}
          </button>
        </span>
      </div>
      {d && !loading && !changed && d.total > 0 && (
        <p className="runnote2">
          {allDone ? <>All {nf(d.total)} SPOCs of your filters are <b>completed</b> - there is nothing left to run</> : <>Run executes <b>exactly these {nf(runnable)} SPOCs</b> and nothing else</>}
          {d.all > d.total ? ` - your other ${nf(d.all - d.total)} called SPOCs are not touched` : ""}.
          {allDone ? "" : " SPOCs of these that are waiting in another job are moved into your run."}
        </p>
      )}
      {msg.text && <div className={"msg " + (msg.bad ? "err" : "ok")} role="status">{msg.text}</div>}
      {err && <div className="msg err">{err}</div>}
    </div>

      <div className="pkpis">
        <Kpi n={rep && rep.assigned_all} label="TOTAL SPOCs assigned" />
        <Kpi n={rep && rep.called} label={filtered ? "Called (your filters)" : "Called"} />
        <Kpi n={rep && rep.completed} label="Completed" hint="checked for contact details" />
        <Kpi n={rep && rep.pending} label="Pending" hint="waiting to be checked" />
        <Kpi n={rep && rep.found.mobiles} label="Mobiles found" hint="click to see them" onClick={rep ? () => setPopup("mobile") : undefined} />
        <Kpi n={rep && rep.found.emails} label="Emails found" hint="click to see them" onClick={rep ? () => setPopup("email") : undefined} />
        <Kpi n={rep && rep.found.landlines} label="Landlines found" hint="click to see them" onClick={rep ? () => setPopup("landline") : undefined} />
        <Kpi n={rep && rep.found.uploaded} label="Uploaded to CASPA" hint="click to see them" onClick={rep ? () => setPopup("uploaded") : undefined} />
      </div>

      <div className="card">
        <div className="progtop">
          <h2>My processing progress{filtered ? " - your filters" : ""} <span className="muted">&middot; {nf(rep ? rep.working : 0)} being checked right now</span></h2>
          {live && (
            <span className={"live " + live} role="status" aria-live="polite">
              <i className="light" aria-hidden="true" />
              {live === "running" ? "Running" : live === "stopped" ? "Stopped" : live === "completed" ? "Completed" : "Idle"}
            </span>
          )}
        </div>
        <div className="bar" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>
        <div className="barlbl">
          <span>{rep ? (queued ? `${nf(rep.completed)} of ${nf(queued)} SPOCs checked (${nf(rep.pending)} still waiting)` : "Nothing has been sent for checking yet - use Run below.") : "Loading..."}</span>
          <span>{queued ? pct + "%" : ""}</span>
        </div>
      </div>

      <nav className="subtabs" aria-label="My dashboard">
        <button className={tab === "spocs" ? "on" : ""} onClick={() => setTab("spocs")}>My SPOCs</button>
        <button className={tab === "reports" ? "on" : ""} onClick={() => setTab("reports")}>My reports</button>
      </nav>

      {tab === "reports" ? (
        <>
          <div className="card">
            <h2>My call status report <span className="muted">&middot; {nf(assigned)} assigned SPOCs</span></h2>
            <div className="tw">
              <table>
                <thead><tr><th>Call status</th><th className="num">SPOCs</th><th className="num">Share</th><th style={{ width: "40%" }}></th></tr></thead>
                <tbody>
                  {!rep ? <tr><td colSpan={4} className="muted">Loading...</td></tr> : rep.call_status.map((s) => (
                    <tr key={s.v}>
                      <td><b>{s.v}</b></td>
                      <td className="num">{nf(s.n)}</td>
                      <td className="num">{assigned ? ((s.n / assigned) * 100).toFixed(1) : 0}%</td>
                      <td><div className="bar"><i style={{ width: (s.n / max) * 100 + "%" }} /></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DayTable days={rep ? rep.days : null} onPick={(date) => jump({ from: date, to: date })} />
        </>
      ) : (
        <>
          <div className="card">
            <PageSize value={per} onChange={setPer} />
            <div className="tw">
              <table>
                <thead><tr><th>SPOC</th><th>Institute</th><th>Call date</th><th>Call status</th><th>Mobile in CASPA</th><th>Email in CASPA</th><th>Found</th><th>Result</th></tr></thead>
                <tbody>
                  {loading ? <tr><td colSpan={8} className="muted loadrow"><i className="spin" />Loading...</td></tr> : d && d.rows.length ? d.rows.map((x) => {
                    const fx = x.found;
                    const found = fx ? [["Mobile", fx.found_mobile], ["Landline", fx.found_landline], ["Email", fx.found_email]].filter((v) => v[1]) : [];
                    return (
                      <tr key={x.spoc_id}>
                        <td><b>{x.spoc_name}</b><small>{x.designation} &middot; #{x.spoc_id}</small></td>
                        <td><b>{x.institute}</b><small>{[x.district, x.state].filter(Boolean).join(", ")}</small></td>
                        <td>{x.call_date ? fd(x.call_date) : <span className="muted">-</span>}</td>
                        <td>{x.call_status ? <span className="pill">{x.call_status}</span> : <span className="muted">Not called</span>}</td>
                        <td className="num">{x.mobile || <span className="miss">Missing</span>}</td>
                        <td>{x.email || <span className="miss">Missing</span>}</td>
                        <td>{found.length ? found.map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)
                          : <span className="muted">{fx ? "Nothing found" : "Not checked yet"}</span>}</td>
                        <td>{fx ? <>{foundText(fx)}{fx.source_url && <small><a href={fx.source_url} target="_blank" rel="noopener noreferrer">{String(fx.source_url).replace(/^https?:\/\//, "").slice(0, 36)}</a></small>}</> : <span className="muted">-</span>}</td>
                      </tr>
                    );
                  }) : <tr><td colSpan={8} className="muted">{d ? "No SPOCs match." : "Loading..."}</td></tr>}
                </tbody>
              </table>
            </div>
            {!loading && d && d.total > 0 && <Pager page={d.page} size={per} total={d.total} onPage={setPage} />}
          </div>
        </>
      )}
      {popup && <FoundModal sales={sales} kind={popup} filters={{ ...body(), found: popup }} onClose={() => setPopup("")} />}
    </main>
  );
}

const FOUND_TITLE = { mobile: "Mobiles found", email: "Emails found", landline: "Landlines found", uploaded: "Uploaded to CASPA" };

/** Pop-up with the SPOCs behind one card (for the filters now applied). Nothing on the page behind it changes. */
function FoundModal({ kind, filters, onClose }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [page, setPage] = useState(0);
  const [per, setPer] = useState(10);
  const key = JSON.stringify(filters);

  useEffect(() => { setPage(0); }, [per]);
  useEffect(() => {
    let off = false;
    setD(null); setErr("");
    api(`/api/mine?page=${page}&per=${per}`, filters)
      .then((r) => { if (!off) setD(r); })
      .catch((e) => { if (!off) setErr(e.message); });
    return () => { off = true; };
  }, [key, page, per]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={FOUND_TITLE[kind]} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{FOUND_TITLE[kind]}{d ? ` (${nf(d.total)})` : ""}</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="tw modal-body">
          <PageSize value={per} onChange={setPer} />
          <table>
            <thead><tr><th>SPOC</th><th>Institute</th><th>Found</th><th>Source</th></tr></thead>
            <tbody>
              {err ? <tr><td colSpan={4} className="muted">{err}</td></tr>
                : !d ? <tr><td colSpan={4} className="muted loadrow"><i className="spin" />Loading...</td></tr>
                : !d.rows.length ? <tr><td colSpan={4} className="muted">Nothing here.</td></tr>
                : d.rows.map((x) => {
                  const f = x.found || {};
                  const vals = [["Mobile", f.found_mobile], ["Landline", f.found_landline], ["Email", f.found_email]].filter((v) => v[1]);
                  return (
                    <tr key={x.spoc_id}>
                      <td><b>{x.spoc_name}</b><small>{x.designation} &middot; #{x.spoc_id}</small></td>
                      <td><b>{x.institute}</b><small>{[x.district, x.state].filter(Boolean).join(", ")}</small></td>
                      <td>{vals.map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}</td>
                      <td>{f.source_url ? <a href={f.source_url} target="_blank" rel="noopener noreferrer">{String(f.source_url).replace(/^https?:\/\//, "").slice(0, 44)}</a> : <span className="muted">-</span>}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {d && d.total > 0 && <Pager page={d.page} size={per} total={d.total} onPage={setPage} />}
        </div>
      </div>
    </div>
  );
}

/** Call status filter: a drop-down with a search box, "Select all" / "Clear" and a checkbox per status. Nothing ticked = all statuses. */
function StatusPicker({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const shown = options.filter((o) => o.v.toLowerCase().includes(q.trim().toLowerCase()));
  const has = (v) => value.includes(v);
  const toggle = (v) => onChange(has(v) ? value.filter((x) => x !== v) : [...value, v]);
  const label = !value.length ? "All statuses" : value.length === 1 ? value[0] : `${value.length} selected`;

  return (
    <div className="spick" ref={box}>
      <button type="button" className="spickbtn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <span>{label}</span><i aria-hidden="true">&#9662;</i>
      </button>
      {open && (
        <div className="spickmenu">
          <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search status" aria-label="Search status" />
          <div className="spickacts">
            <button type="button" onClick={() => onChange([...new Set([...value, ...shown.map((o) => o.v)])])}>Select all</button>
            <button type="button" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="spicklist" role="listbox" aria-multiselectable="true">
            {shown.length ? shown.map((o) => (
              <label key={o.v} className="spickrow">
                <input type="checkbox" checked={has(o.v)} onChange={() => toggle(o.v)} />
                <span>{o.v}</span><em>{nf(o.n)}</em>
              </label>
            )) : <div className="muted spickempty">No status found</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** My date-wise call details. Click a date to see that day's SPOCs. */
function DayTable({ days, onPick }) {
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);
  const cur = days ? Math.min(page, Math.max(0, Math.ceil(days.length / size) - 1)) : 0;
  const shown = days ? days.slice(cur * size, (cur + 1) * size) : [];
  return (
    <div className="card">
      <h2>My date-wise call details <span className="muted">&middot; click a date to open its SPOCs</span></h2>
      <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />
      <div className="tw">
        <table>
          <thead><tr><th>Call date</th><th className="num">Calls done</th><th className="num">Completed</th><th className="num">Pending</th></tr></thead>
          <tbody>
            {!days ? <tr><td colSpan={4} className="muted">Loading...</td></tr>
              : !shown.length ? <tr><td colSpan={4} className="muted">You have no calls yet.</td></tr>
              : shown.map((x) => (
                <tr key={x.date} className="clickrow" onClick={() => onPick(x.date)}>
                  <td><b>{fd(x.date)}</b></td>
                  <td className="num">{nf(x.calls)}</td>
                  <td className="num">{nf(x.completed)}</td>
                  <td className="num">{nf(x.pending)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {days && days.length > 0 && <Pager page={cur} size={size} total={days.length} onPage={setPage} />}
    </div>
  );
}
