export default function DateSelector({ from, to, onFrom, onTo }) {
  return (
    <>
      <h2>Call dates</h2>
      <div className="dates">
        <div>
          <label htmlFor="dFrom">From</label>
          <input type="date" id="dFrom" value={from} onChange={(e) => onFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="dTo">To</label>
          <input type="date" id="dTo" value={to} onChange={(e) => onTo(e.target.value)} />
        </div>
      </div>
    </>
  );
}
