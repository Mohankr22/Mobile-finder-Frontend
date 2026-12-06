"use client";
import { useState } from "react";
import { api } from "@/lib/api";

/** Fallback when the finder is opened without a CASPA sign-in link: a sales person types their sales ID, the admin a password. */
export default function Login({ onLogin }) {
  const [role, setRole] = useState("sales");
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      onLogin(await api("/api/login", { role, id, password: pw }));
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="loginpage">
      <div className="loginart">
        <div className="logo">B2I</div>
        <h1>SPOC Mobile Finder</h1>
        <p>Verified mobile numbers, landlines and emails for your SPOCs - found from college websites and ready to call.</p>
        <ul>
          <li>See only your own SPOCs</li>
          <li>Search, filter and page through results</li>
          <li>Updated live while the finder runs</li>
        </ul>
      </div>
      <form className="logincard" onSubmit={submit}>
        <h2>Welcome back</h2>
        <p className="muted">Sign in to continue</p>
        <div className="seg2" role="tablist">
          <button type="button" className={role === "sales" ? "on" : ""} onClick={() => { setRole("sales"); setErr(""); }}>Sales person</button>
          <button type="button" className={role === "admin" ? "on" : ""} onClick={() => { setRole("admin"); setErr(""); }}>Admin</button>
        </div>
        {role === "sales" ? (
          <>
            <label htmlFor="lid">Sales ID</label>
            <input id="lid" className="lin" value={id} onChange={(e) => setId(e.target.value)}
                   placeholder="e.g. 4266" autoFocus autoComplete="off" />
          </>
        ) : (
          <>
            <label htmlFor="lpw">Admin password</label>
            <input id="lpw" className="lin" type="password" value={pw} onChange={(e) => setPw(e.target.value)}
                   placeholder="Enter password" autoFocus />
          </>
        )}
        {err && <div className="msg err" role="alert">{err}</div>}
        <button className="btn start" disabled={busy || (role === "sales" ? !id.trim() : !pw)}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
