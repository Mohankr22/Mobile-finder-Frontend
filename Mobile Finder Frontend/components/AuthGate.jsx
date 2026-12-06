"use client";
import { useEffect, useState } from "react";
import AdminDashboard from "./AdminDashboard";
import Login from "./Login";
import SalesPortal from "./SalesPortal";

const KEY = "spf_auth";
// the login lives only as long as the browser tab: opening the website anew shows the login page first, a refresh keeps you in
const LS = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } },
};

/** Login page first; then the admin dashboard, or the sales person's own record. */
export default function AuthGate() {
  const [user, setUser] = useState(undefined);   // undefined = still reading the saved login

  useEffect(() => {
    try { localStorage.removeItem(KEY); } catch (e) { /* an older version kept the login here */ }
    try { setUser(JSON.parse(LS.get(KEY)) || null); } catch (e) { setUser(null); }
  }, []);

  useEffect(() => {   // the backend said "sign in again" (login expired)
    const out = () => { LS.set(KEY, ""); setUser(null); };
    window.addEventListener("spf-signed-out", out);
    return () => window.removeEventListener("spf-signed-out", out);
  }, []);

  const signIn = (u) => { LS.set(KEY, JSON.stringify(u)); setUser(u); };
  const signOut = () => { LS.set(KEY, ""); setUser(null); };

  if (user === undefined) return null;
  if (!user) return <Login onLogin={signIn} />;
  const admin = user.role === "admin";
  return (
    <>
      <div className="topbar">
        <span className="who">{admin && <i className="av">A</i>}{admin ? "Admin" : "ID " + user.id}</span>
        <button className="btn" onClick={signOut}>Log out</button>
      </div>
      {/* key: a different login starts fresh */}
      {admin ? <AdminDashboard key="admin" /> : <SalesPortal key={user.id} sales={user.id} />}
    </>
  );
}
