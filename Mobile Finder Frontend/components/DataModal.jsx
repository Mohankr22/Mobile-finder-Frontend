"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { nf } from "@/lib/format";
import { PageSize, Pager } from "./Pager";

const KINDS = {
  mobile: { title: "Mobiles found", has: "mobile", up: "", col: "Mobile", val: (x) => x.found_mobile },
  email: { title: "Emails found", has: "email", up: "", col: "Email", val: (x) => x.found_email },
  landline: { title: "Landlines found", has: "landline", up: "", col: "Landline", val: (x) => x.found_landline },
  up: {
    title: "Uploaded", has: "", up: "yes", col: "Uploaded values",
    val: (x) => Object.entries(x.ups || {}).map(([k, u]) => `${k}: ${u.new_value}`).join("  |  "),
  },
};

/** Popup with only the records behind one count (mobiles, emails, landlines or uploaded). */
export default function DataModal({ kind, ids, sales = "", onClose }) {
  const k = KINDS[kind];
  const idsKey = ids.join(",");
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setD(null); setErr(""); setPage(0);
    api(`/api/results?runs=${idsKey}&status=&q_=&has=${k.has}&up=${k.up}&page=0&per=2000&sales=${encodeURIComponent(sales)}`)
      .then((r) => { if (!cancelled) setD(r); })
      .catch((e) => { if (!cancelled) setErr(e.message); });
    return () => { cancelled = true; };
  }, [idsKey, k.has, k.up, sales]);

  // only records that really have the value (also guards against a backend that ignores the filter)
  const all = d ? d.rows.filter((x) => k.val(x)) : null;
  const cur = all ? Math.min(page, Math.max(0, Math.ceil(all.length / size) - 1)) : 0;
  const rows = all ? all.slice(cur * size, (cur + 1) * size) : null;

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={k.title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{k.title}{all ? ` (${nf(all.length)})` : ""}</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="tw modal-body">
          {all && all.length > 5 && <PageSize value={size} onChange={(n) => { setSize(n); setPage(0); }} />}
          <table>
            <thead><tr><th>SPOC</th><th>Institute</th><th>{k.col}</th><th>Source</th></tr></thead>
            <tbody>
              {err ? (
                <tr><td colSpan={4} className="muted">{err}</td></tr>
              ) : !rows ? (
                <tr><td colSpan={4} className="muted">Loading...</td></tr>
              ) : !rows.length ? (
                <tr><td colSpan={4} className="muted">Nothing here yet.</td></tr>
              ) : rows.map((x) => (
                <tr key={x.id ?? `${x.run_id}-${x.spoc_id}`}>
                  <td><b>{x.spoc_name}</b><small>{x.designation} &middot; #{x.spoc_id}</small></td>
                  <td>{x.institute}{x.official_site && <small>{x.official_site}</small>}</td>
                  <td className="num"><b>{k.val(x)}</b></td>
                  <td>
                    {x.source_url ? (
                      <a href={x.source_url} target="_blank" rel="noopener noreferrer">
                        {String(x.source_url).replace(/^https?:\/\//, "").slice(0, 50)}
                      </a>
                    ) : <span className="muted">-</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {all && all.length > 0 && <Pager page={cur} size={size} total={all.length} onPage={setPage} />}
        </div>
      </div>
    </div>
  );
}
