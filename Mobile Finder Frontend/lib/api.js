// Talks to the Python (FastAPI) backend. By default requests go to /api/* on the Next.js server,
// which forwards them to Python (see next.config.mjs).......
const BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

export const apiUrl = (path) => BASE + path;

/** Signed token of the signed-in user (saved by the login page). The backend checks it on every call. */
export const authToken = () => {
  try { return (JSON.parse(sessionStorage.getItem("spf_auth")) || {}).token || ""; } catch (e) { return ""; }
};

/** Link for a browser download (cannot send a header): the token goes in the address. */
export const downloadUrl = (path) => apiUrl(path) + (path.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(authToken());

export class ApiError extends Error {
  constructor(message, offline = false) {
    super(message);
    this.offline = offline; // true = the Python backend could not be reached at all
  }
}

export async function api(path, body) {
  const headers = { Authorization: "Bearer " + authToken() };
  const opts = body !== undefined
    ? { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : { cache: "no-store", headers };
  let r;
  try {
    r = await fetch(apiUrl(path), opts);
  } catch (e) {
    throw new ApiError("The backend is not reachable.", true);
  }
  let j = null;
  try { j = await r.json(); } catch (e) { /* not JSON */ }
  // 401 = the login ran out (or the backend was restarted with another secret): back to the login page
  if (r.status === 401 && path !== "/api/login") window.dispatchEvent(new Event("spf-signed-out"));
  // FastAPI always answers with JSON; a non-JSON 5xx comes from the Next.js proxy = Python is down
  if (!r.ok) throw new ApiError((j && j.detail) || r.statusText, j === null && r.status >= 500);
  return j;
}
