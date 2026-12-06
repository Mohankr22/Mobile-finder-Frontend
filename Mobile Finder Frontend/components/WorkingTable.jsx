import { WORKSTATE } from "@/lib/format";

export default function WorkingTable({ items, running }) {
  return (
    <div className="card">
      <h2>In progress</h2>
      {items.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>College / website</th><th>SPOCs</th><th>Status</th></tr></thead>
            <tbody>
              {items.map((w, i) => (
                <tr key={(w.website || w.institute || "") + i}>
                  <td>{w.institute}<small>{w.website || "website will be looked up"}</small></td>
                  <td>{w.n}</td>
                  <td>{WORKSTATE[w.wstate] || w.wstate || "Working"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="muted">
          {running ? "Waiting for a machine to claim work..." : "Nothing is being processed. Resume the run to continue."}
        </div>
      )}
    </div>
  );
}
