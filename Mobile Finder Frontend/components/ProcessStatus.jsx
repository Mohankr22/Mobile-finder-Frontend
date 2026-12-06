import { useEffect, useState } from "react";
import { nf, fr } from "@/lib/format";
import { downloadUrl } from "@/lib/api";

function Kpi({ n, label, filter, onKpi }) {
  if (!filter) return <div className="kpi"><b>{nf(n)}</b><span>{label}</span></div>;
  return (
    <button type="button" className="kpi link" onClick={() => onKpi(filter)} title={`Show ${label.toLowerCase()}`}>
      <b>{nf(n)}</b><span>{label}</span>
    </button>
  );
}

export default function ProcessStatus({ data, chip, saved, onShowRun, onPause, onResume, onRunAct, onKpi, sales = "" }) {
  const r = data.run, c = data.counts, st = r.status;
  const mine = !!sales;   // a sales person only looks at their own SPOCs - the run buttons are for the admin
  const background = data.runs.filter((x) => x.status === "running" && !r.ids.includes(x.id) && x.date_from);
  const anyRunning = data.runs.some((x) => x.status === "running");
  const fin = c.done + c.error;
  const pct = c.total ? Math.floor((fin / c.total) * 100) : 0;

  // The crawler restarts itself within seconds after a crash, so only warn once no machine has been online for a while.
  const noWorker = st === "running" && !data.workers_online;
  const [offlineLong, setOfflineLong] = useState(false);
  useEffect(() => {
    if (!noWorker) { setOfflineLong(false); return; }
    const t = setTimeout(() => setOfflineLong(true), 45000);
    return () => clearTimeout(t);
  }, [noWorker]);

  return (
    <div className="card">
      <div className="runhead">
        <div>
          <h2>Current run</h2>
          <span className={"chip " + (chip.cls || "")}>{chip.text}</span>
          <span className="muted saved">{fr(r.date_from, r.date_to)} &middot; saved {saved}</span>
        </div>
        <div className="acts">
          {!mine && st === "running" && <button className="btn pause" onClick={onPause}>Pause</button>}
          {!mine && (st === "stopped" || data.paused_ids.length > 0) && (
            <button className="btn resume" onClick={onResume}>Resume run</button>
          )}
          {!mine && c.error > 0 && <button className="btn" onClick={() => onRunAct("retry_errors")}>Retry errors</button>}
          <a className="btn" href={downloadUrl("/api/export.csv?runs=" + r.ids.join(",") + "&sales=" + encodeURIComponent(sales))}>Download CSV</a>
          {!mine && st !== "closed" && <button className="btn" onClick={() => onRunAct("close")}>Close run</button>}
        </div>
      </div>

      {background.length > 0 && (
        <div className="bgrow">
          <span className="muted">Also running in the background:</span>
          {background.map((x) => (
            <button key={x.id} className="bgb" onClick={() => onShowRun(x.id)}>
              {x.date_from ? fr(x.date_from, x.date_to) : x.title} &middot; {nf(x.finished)} / {nf(x.total)}
            </button>
          ))}
        </div>
      )}

      {st === "stopped" ? (
        <div className="runnote">Paused by {r.changed_by}. Resume to continue from where it stopped.</div>
      ) : noWorker ? (
        <div className="runnote warn">
          {offlineLong
            ? <>No machine is online, so nothing is being processed. Run <code>start_all.bat</code> (or <code>python spoc_finder.py</code>) on a machine - it continues from the queue.</>
            : <>Starting the worker... processing resumes automatically in a few seconds.</>}
        </div>
      ) : null}

      {data.not_queued > 0 && (
        <div className="runnote warn">
          {nf(data.not_queued)} SPOCs in {fr(r.date_from, r.date_to)} are not in this run yet ({nf(c.total)} queued of {nf(c.total + data.not_queued)}).
          Click <b>Start new run</b> to add them - then both counts match.
        </div>
      )}

      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: pct + "%" }} />
      </div>
      <div className="barlbl"><span>{nf(fin)} of {nf(c.total)} finished</span><span>{pct}%</span></div>

      <div className="kpis">
        <Kpi n={c.total} label="SPOCs in run" />
        <Kpi n={c.working} label="Processing" />
        <Kpi n={c.done} label="Completed" />
        <Kpi n={c.error} label="Errors" />
        <Kpi n={c.verified} label="Verified" />
        <Kpi n={c.mobiles} label="Mobiles found" filter="mobile" onKpi={onKpi} />
        <Kpi n={c.emails} label="Emails found" filter="email" onKpi={onKpi} />
        <Kpi n={c.landlines} label="Landlines found" filter="landline" onKpi={onKpi} />
        <Kpi n={c.uploaded} label="Uploaded" filter="up" onKpi={onKpi} />
      </div>
    </div>
  );
}
