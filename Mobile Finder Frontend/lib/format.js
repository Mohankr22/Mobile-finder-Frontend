export const nf = (n) => Number(n || 0).toLocaleString("en-IN");

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-10-07 -> 07-Oct-2026 */
export const fd = (s) => {
  const p = String(s || "").split("-");
  return p.length === 3 ? p[2] + "-" + MON[+p[1] - 1] + "-" + p[0] : s || "-";
};
/** date range label */
export const fr = (a, b) => (!a ? "-" : a === b || !b ? fd(a) : fd(a) + " to " + fd(b));

export const today = () => {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
};

export const savedAt = (d) => (d && d.saved && d.saved.saved_at ? d.saved.saved_at.replace("T", " ").slice(0, 16) : "-");

export const WORKSTATE = {
  "finding website": "Finding website",
  crawling: "Crawling",
  "matching SPOCs": "Matching",
  stopping: "Stopping",
};

export const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
};
