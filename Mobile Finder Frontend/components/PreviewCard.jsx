"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { nf, fr } from "@/lib/format";
import { PageSize, Pager } from "./Pager";

// Colours of the status breakdown (bar segments and dots), darkest first
const PALETTE = ["#0B6B57", "#5BA595", "#C3D5CF", "#6B7573", "#9AA8A4", "#2F8F7A"];
const sentence = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : s);
const href = (w) => (/^https?:\/\//i.test(w) ? w : "https://" + w);

/** SPOCs in the database for the chosen dates (read only). */
export function usePreview(from, to, sales = "") {
  const [state, setState] = useState({ loading: false, error: "", d: null });
  const [tick, setTick] = useState(0);   // refresh every 5 s so "Done" follows a running job
  const busy = useRef(false);        // a slow answer must not pile up more requests behind it
  useEffect(() => { const i = setInterval(() => { if (!busy.current) setTick((n) => n + 1); }, 5000); return () => clearInterval(i); }, []);

  useEffect(() => {
    if (!from) return;
    const t = to || from;
    let cancelled = false;
    const timer = setTimeout(async () => {
      busy.current = true;
      setState((s) => ({ ...s, loading: true, error: "" }));
      try {
        const d = await api(`/api/process/preview?date_from=${from}&date_to=${t}&sales=${encodeURIComponent(sales)}`);
        if (!cancelled) setState({ loading: false, error: "", d });
      } catch (e) {
        if (!cancelled) setState({ loading: false, error: e.message, d: null });
      } finally {
        busy.current = false;
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [from, to, sales, tick]);

  return state;
}

/** Big count, status bar and breakdown list (sidebar). */
export function PreviewSummary({ from, state }) {
  const { loading, error, d } = state;
  if (!from) return <div className="muted">Select a date to see the matching SPOCs.</div>;
  if (error) return <div className="muted">{error}</div>;
  if (!d) return <div className="muted">{loading ? "Counting..." : ""}</div>;

  return (
    <div className="psum">
      <div className="bignum">{nf(d.total)}</div>
      <div className="biglbl">SPOCs to enrich, {fr(d.date_from, d.date_to)}</div>
      <div className="seg" aria-hidden="true">
        {d.by_status.map((x, i) => (
          <i key={x.v} style={{ flex: x.n, background: PALETTE[i % PALETTE.length] }} />
        ))}
      </div>
      <ul className="stats">
        {d.by_status.map((x, i) => (
          <li key={x.v}>
            <span><i className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />{sentence(x.v)}</span>
            <b>{nf(x.n)}</b>
          </li>
        ))}
        <li><span>With ICP website</span><b>{nf(d.with_website)}</b></li>
        <li><span>Without website</span><b>{nf(d.without_website)}</b></li>
        <li><span>All call statuses that day</span><b>{nf(d.all_total)}</b></li>
        <li className="doneRow"><span>Done {d.in_run ? `(of ${nf(d.in_run)} in run)` : "(not started yet)"}</span><b>{nf(d.done)}</b></li>
        <li><span>Still to do</span><b>{nf(Math.max(d.in_run - d.done, 0))}</b></li>
      </ul>
      {d.total > d.max && (
        <div className="over">More than {nf(d.max)} - choose a shorter range.</div>
      )}
    </div>
  );
}

/** Table of the SPOCs found for the chosen dates (main column). */
export function PreviewRows({ state, title }) {
  const { error, d } = state;
  const all = d && !error ? d.rows : [];
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);
  const cur = Math.min(page, Math.max(0, Math.ceil(all.length / size) - 1));   // the list can get shorter while a page is open
  const rows = all.slice(cur * size, (cur + 1) * size);
  return (
    <div className="card">
      <h2>{title}</h2>
      {all.length > 5 && <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />}
      <div className="tw">
        <table>
          <thead>
            <tr><th>SPOC</th><th>Institute</th><th>Call status</th><th>Mobile in CASPA</th><th>Website</th></tr>
          </thead>
          <tbody>
            {d && !error && !rows.length && (
              <tr><td colSpan={5} className="muted">No SPOCs for this date.</td></tr>
            )}
            {rows.map((r, i) => (
              <tr key={`${r.spoc_id}-${i}`}>
                <td><b>{r.spoc_name}</b><small>{r.designation} &middot; #{r.spoc_id}</small></td>
                <td><b>{r.institute}</b><small>{[r.district, r.state].filter(Boolean).join(", ")}</small></td>
                <td><span className="pill">{r.call_status}</span></td>
                <td className="num">{r.mobile || <span className="muted">&ndash;</span>}</td>
                <td>
                  {r.website
                    ? <a href={href(r.website)} target="_blank" rel="noopener noreferrer">{String(r.website).replace(/^https?:\/\//i, "")}</a>
                    : <span className="muted">none</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {all.length > 0 && <Pager page={cur} size={size} total={all.length} onPage={setPage} />}
      {d && !error && d.total > d.rows.length && (
        <div className="muted foot">Showing the first {nf(d.rows.length)} of {nf(d.total)}.</div>
      )}
    </div>
  );
}
