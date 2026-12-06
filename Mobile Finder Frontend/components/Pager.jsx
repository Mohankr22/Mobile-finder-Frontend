"use client";
import { nf } from "@/lib/format";

export const PAGE_SIZES = [5, 10, 20, 50, 100];

// page numbers to show: 1, 2, the current page and the last page - "..." for the pages in between
function pageList(cur, pages) {
  const keep = new Set([0, 1, cur, pages - 1]);
  const out = [];
  let last = -1;
  [...keep].filter((n) => n >= 0 && n < pages).sort((a, b) => a - b).forEach((n) => {
    if (last >= 0 && n - last > 1) out.push("gap" + n);
    out.push(n);
    last = n;
  });
  return out;
}

/** "Show [10] entries" selector - put above the table. */
export function PageSize({ value, onChange }) {
  return (
    <label className="pgsize">
      Show
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      entries
    </label>
  );
}

/** "Showing 1 to 10 of 2,192 entries" + Previous / 1 2 3 ... 88 / Next - put below the table. */
export function Pager({ page, size, total, onPage, simple = false }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total ? page * size + 1 : 0;
  const to = Math.min(total, (page + 1) * size);
  return (
    <div className="pager">
      <span className="muted">Showing {nf(from)} to {nf(to)} of {nf(total)} entries</span>
      <div className="pagebtns">
        <button disabled={page <= 0} onClick={() => onPage(page - 1)}>{simple ? "‹" : "Previous"}</button>
        {pageList(page, pages).map((n) =>
          typeof n === "number"
            ? <button key={n} className={n === page ? "on" : ""} onClick={() => onPage(n)}>{n + 1}</button>
            : <span key={n} className="gap">&hellip;</span>)}
        <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>{simple ? "›" : "Next"}</button>
      </div>
    </div>
  );
}
