import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatCurrency as money } from "../utils/helpers";
import "./Dashboard.css";

export default function Dashboard() {
  const { dashboardData, refreshDashboard } = useApp();
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      await refreshDashboard();
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  if (busy && !dashboardData) return <p role="status">Loading shop totals…</p>;
  if (!dashboardData)
    return (
      <div role="alert">
        Shop totals unavailable.{" "}
        <button className="btn btn-secondary" disabled={busy} onClick={refresh}>
          Retry
        </button>
      </div>
    );
  const { today, this_month: month, inventory: stock, payments } = dashboardData;
  const healthy = Math.max(0, stock.total_items - stock.low_stock_items - stock.out_of_stock_items);
  const groups = [
    ["In stock", healthy, "/inventory?filter=available"],
    ["Low stock", stock.low_stock_items, "/inventory?filter=low-stock"],
    ["Out of stock", stock.out_of_stock_items, "/inventory?filter=out-of-stock"],
  ];
  const date = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return (
    <div className="daybook">
      <div className="page-header">
        <h1 className="page-title">{date}</h1>
        <div className="day-actions">
          <button
            disabled={busy}
            className="btn btn-secondary"
            aria-label="Refresh totals"
            onClick={refresh}
          >
            <RefreshCw size={17} />
          </button>
          <Link className="btn btn-primary" to="/billing">
            <Plus size={18} />
            New bill
          </Link>
        </div>
      </div>
      <div className="ledger">
        <section className="takings">
          <h2>Sales today</h2>
          <strong>{money(today.sales)}</strong>
          <Link to="/transactions?tab=sales&date=today">
            {today.bills} {today.bills === 1 ? "bill" : "bills"} <ArrowUpRight size={16} />
          </Link>
          <dl>
            {[
              ["Cash", today.cash_sales],
              ["Digital", today.digital_sales],
              ["Profit", today.profit],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{money(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="receipt">
          <h2>This month</h2>
          <dl>
            {[
              ["Sales", month.sales],
              ["Purchases", month.purchases],
              ["Profit", month.profit],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{money(value)}</dd>
              </div>
            ))}
          </dl>
          <Link to="/transactions">
            View transactions <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>
      <div className="day-columns">
        <section>
          <h2>Stock on hand</h2>
          <p>
            {stock.total_items} items · {money(stock.stock_value ?? stock.total_stock_value)} in stock
          </p>
          {stock.total_items > 0 ? (
            <>
              <div className="stock-strip" aria-hidden="true">
                {groups.map(([label, count]) => (
                  <i key={label} style={{ flex: count }} />
                ))}
              </div>
              {groups.map(([label, count, path]) => (
                <Link className="ledger-line" key={label} to={path}>
                  {label}
                  <b>{count}</b>
                  <ArrowUpRight size={16} />
                </Link>
              ))}
            </>
          ) : (
            <Link className="ledger-line" to="/inventory">
              Add your first item <ArrowUpRight size={16} />
            </Link>
          )}
        </section>
        <section>
          <h2>Outstanding balances</h2>
          <Link className="ledger-line" to="/transactions?tab=sales">
            Customer credit<b>{money(payments.pending_customer_payments)}</b>
            <ArrowUpRight size={16} />
          </Link>
          <Link className="ledger-line" to="/transactions?tab=purchases">
            Supplier dues<b>{money(payments.pending_supplier_payments)}</b>
            <ArrowUpRight size={16} />
          </Link>
          <div className="day-actions">
            <Link to="/purchases">Record a purchase</Link>
            <Link to="/analytics">Check demand</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
