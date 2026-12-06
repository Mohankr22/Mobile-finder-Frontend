"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageSize, Pager } from "./Pager";

const LBL = { mobile: "Mobile", landline: "Landline", email: "Email" };

function params(v) {
  const p = { status: "", has: "", up: "" };
  if (v === "up") p.up = "yes";
  else if (v === "wait") p.status = "Waiting";
  else p.has = v;
  return p;
}

function statusText(x) {
  if (x.status === "done") return x.verification || "Done";
  if (x.status === "working") return "Being checked";
  if (x.status === "error") return "Error";
  if (x.status === "cancelled") return "Cancelled";
  return "Waiting";
}

/** Fetched data of the shown run. `reloadKey` changes whenever the run's counts change. */
export default function ResultsCard({ ids, reloadKey, sales = "" }) {
  const idsKey = ids.join(",");
  const [sel, setSel] = useState("");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [page, setPage] = useState(0);
  const [per, setPer] = useState(10);
  const [d, setD] = useState(null);

  useEffect(() => { const t = setTimeout(() => setQDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(0); }, [idsKey, sel, qDebounced, per, sales]);

  useEffect(() => {
    if (!idsKey) return;
    let cancelled = false;
    const p = params(sel);
    api(`/api/results?runs=${idsKey}&status=${encodeURIComponent(p.status)}&q_=${encodeURIComponent(qDebounced)}` +
        `&has=${p.has}&up=${p.up}&page=${page}&per=${per}&sales=${encodeURIComponent(sales)}`)
      .then((res) => { if (!cancelled) setD(res); })
      .catch(() => { /* keep showing the last result */ });
    return () => { cancelled = true; };
  }, [idsKey, reloadKey, sel, qDebounced, page, per, sales]);

  return (
    <div className="card" id="fetched-data">
      <h2>Fetched data</h2>
      <div className="acts">
        <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Filter results">
          <option value="">All SPOCs</option>
          <option value="any">Something found</option>
          <option value="mobile">Mobile found</option>
          <option value="email">Email found</option>
          <option value="landline">Landline found</option>
          <option value="none">Nothing found</option>
          <option value="up">Uploaded to database</option>
          <option value="wait">Still waiting</option>
        </select>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
               placeholder="Search SPOC or institute" style={{ minWidth: 240 }} aria-label="Search SPOC or institute" />
      </div>
      <PageSize value={per} onChange={setPer} />

      <div className="tw">
        <table>
          <thead><tr><th>SPOC</th><th>Institute / website</th><th>Found</th><th>Result</th><th>Source</th></tr></thead>
          <tbody>
            {d && d.rows.length ? d.rows.map((x) => {
              const found = ["mobile", "landline", "email"].filter((k) => x["found_" + k]);
              return (
                <tr key={x.id ?? `${x.run_id}-${x.spoc_id}`}>
                  <td>
                    <b>{x.spoc_name}</b>
                    <small>{x.designation} &middot; #{x.spoc_id}{x.mobile ? <> &middot; CASPA {x.mobile}</> : null}</small>
                  </td>
                  <td>{x.institute}{x.official_site && <small>{x.official_site}</small>}</td>
                  <td>
                    {found.length ? found.map((k) => (
                      <div key={k}>
                        {LBL[k]}: <b>{x["found_" + k]}</b>
                        {x.ups && x.ups[k] && <> <span className="upd">uploaded</span></>}
                      </div>
                    )) : <span className="muted">Nothing found</span>}
                  </td>
                  <td>
                    {statusText(x)}
                    {x.error && <small>{String(x.error).slice(0, 120)}</small>}
                  </td>
                  <td>
                    {x.source_url ? (
                      <a href={x.source_url} target="_blank" rel="noopener noreferrer">
                        {String(x.source_url).replace(/^https?:\/\//, "").slice(0, 60)}
                      </a>
                    ) : <span className="muted">-</span>}
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan={5} className="muted">Nothing here yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {d && d.total > 0 && <Pager page={d.page} size={per} total={d.total} onPage={setPage} />}
    </div>
  );
}
