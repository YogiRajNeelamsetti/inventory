import {Link,useSearchParams} from "react-router-dom";
// src/pages/Analytics.jsx
import { useRef, useState, useEffect, useCallback } from "react";
import { TrendingUp, ShoppingCart, BarChart2, RefreshCw, Clock } from "lucide-react";
import { getForecast, getRecommendations, getCategoryTrends } from "../services/mlApi";
import { api } from "../services/api";
import { LoadingState, ErrorState, EmptyState, TimestampBadge } from "../components/FeedbackState";
import "./Analytics.css";

// ─── Action config ────────────────────────────────────────────────────────────
const ACTION = {
  ZERO: { tone: "warning", label: "Zero demand" },
  NO_DATA: { tone: "warning", label: "Insufficient history" },
  BUY:    { tone: "success", label: "Buy"    },
  WATCH:  { tone: "warning", label: "Watch"  },
  REDUCE: { tone: "danger",  label: "Reduce" },
  OK:     { tone: "success", label: "OK ✓"   },
  HOLD:   { tone: "warning", label: "Hold"   },
};
const ac = (a) => ACTION[a?.toUpperCase()] || ACTION.WATCH;

const TREND = {
  RISING:  { tone: "success", label: "Rising"  },
  FALLING: { tone: "danger",  label: "Falling" },
  STABLE:  { tone: "warning", label: "Stable"   },
};
const tc = (t) => TREND[t?.toUpperCase()] || TREND.STABLE;

const toFriendlyMessage = (raw, fallback) => {
  const value = raw?.toLowerCase?.() || "";

  if (value.includes("not enough") || value.includes("sales data")) {
    return "Not enough sales history for this item yet. Add more sales and try again.";
  }

  if (value.includes("unavailable") || value.includes("service")) {
    return "ML service is temporarily unavailable. Please retry in a moment.";
  }

  if (value.includes("unauthorized") || value.includes("session expired")) {
    return "Session expired. Please log in again.";
  }

  if (value.includes("not found") || value.includes("access denied")) {
    return "This item is unavailable or no longer accessible.";
  }

  return fallback;
};

const getErrorMessage = (err, fallback = "Something went wrong. Please try again.") => {
  const detail = err?.message ?? err?.error?.message ?? String(err ?? "");
  return detail || fallback;
};

// ─── Forecast decision card ───────────────────────────────────────────────────
function SalesChart({d}) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const values = [...d.history,...d.predictions];
    const peak = Math.max(...values, 1);
    const x = index => 8 + index * 784 / Math.max(1, values.length - 1);
    const boundary = d.history.length - 1;
    ctx.clearRect(0,0,800,180);
    ctx.strokeStyle = getComputedStyle(canvas.current).color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x(boundary),0);
    ctx.lineTo(x(boundary),180);
    ctx.stroke();
    ctx.lineWidth = 4;
    for (const [first,last,dash] of [[0,boundary,[]],[boundary,values.length-1,[10,7]]]) {
      ctx.beginPath();
      ctx.setLineDash(dash);
      for(let i=first;i<=last;i++) ctx.lineTo(x(i),170-160*values[i]/peak);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  },[d]);
  return <figure><canvas ref={canvas} width="800" height="180" style={{width:"100%"}} aria-label="Recorded and predicted sales" role="img"/>
    <figcaption>Solid · recorded through {d.data_through}　 Dashed · next {d.horizon} days ({d.unit || "units"})</figcaption></figure>;
}

function DecisionCard({ d }) {
  const hasRunway = d.action !== "NO_DATA" && d.action !== "ZERO";
  const cfg = ac(d.action);
  const days = Math.round(d.days_left ?? 0);
  const runwayTone = days > 7 ? "success" : days >= 3 ? "warning" : "danger";
  const barPct = Math.min(100, Math.max(0, Math.round((days / 30) * 100)));

  return (
    <div className={`an-decision an-tone-${cfg.tone}`}>
      <div className="an-decision-row">
        <div>
          <div className="an-decision-name">{d.item_name}</div>
          <div className="an-decision-msg">{d.message}</div>
        </div>
        <span className={`an-action-pill an-tone-${cfg.tone}`}>
          {cfg.label}
        </span>
      </div>

      <div className="an-stat-row">
        <div className="an-stat-box">
          <div className="an-stat-box-label">Per day</div>
          <div className="an-stat-box-val">{d.action === "NO_DATA" ? "—" : d.daily_sale}</div>
        </div>
        <div className="an-stat-box">
          <div className="an-stat-box-label">On hand</div>
          <div className="an-stat-box-val">{d.stock ?? 0}</div>
        </div>
        <div className="an-stat-box">
          <div className="an-stat-box-label">Days left</div>
          <div className={`an-stat-box-val an-days-value an-tone-${runwayTone}`}>{hasRunway ? days : "—"}</div>
        </div>
      </div>

      {d.available && d.history?.length > 0 && d.predictions?.length > 0 && <SalesChart d={d}/>}
      {hasRunway && <div className="an-days-bar-wrap">
        <div className="an-days-bar-labels">
          <span>Stock runway</span>
          <span className={`an-days-remaining an-tone-${runwayTone}`}>{days} days remaining</span>
        </div>
        <div className="an-days-bar">
          <div className={`an-days-fill an-tone-${runwayTone}`} style={{ "--an-fill-width": `${barPct}%` }}/>
        </div>
      </div>}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
export default function Analytics() {
  const [params,setParams] = useSearchParams();
  const tab = ["recs","trends"].includes(params.get("tab")) ? params.get("tab") : "forecast";
  const setTab = tab => setParams({tab});

  const [items, setItems]       = useState([]);
  const [itemLoad, setItemLoad] = useState(false);
  const [itemErr, setItemErr]   = useState(null);

  const [selId,  setSelId]      = useState("");
  const [decision, setDecision] = useState(null);
  const [fcLoad,   setFcLoad]   = useState(false);
  const [fcErr,    setFcErr]    = useState(null);

  const [recs,    setRecs]      = useState(null);
  const [filter,  setFilter]    = useState("ALL");
  const [recLoad, setRecLoad]   = useState(false);
  const [recErr,  setRecErr]    = useState(null);

  const [trends,  setTrends]    = useState(null);
  const [trLoad,  setTrLoad]    = useState(false);
  const [trErr,   setTrErr]     = useState(null);

  const [updatedAt, setUpdatedAt] = useState({
    forecast: null,
    recs: null,
    trends: null,
  });

  const markUpdated = useCallback((section) => {
    setUpdatedAt(prev => ({ ...prev, [section]: new Date().toISOString() }));
  }, []);

  const loadItems = useCallback(async () => {
    setItemLoad(true);
    setItemErr(null);
    try {
      const res = await api.getItems();
      const list =
        res?.data?.items ??
        res?.data?.content ??
        res?.data ??
        res?.items ??
        res?.content ??
        (Array.isArray(res) ? res : []);

      const normalized = (Array.isArray(list) ? list : []).map(i => ({
        id: i.id,
        name: i.name ?? i.itemName ?? "Unknown",
      }));

      setItems(normalized);
      if (normalized.length > 0) {
        setSelId(String(normalized[0].id));
      } else {
        setSelId("");
      }
    } catch (err) {
      setItems([]);
      setSelId("");
      setItemErr(getErrorMessage(err, "Unable to load inventory items."));
    } finally {
      setItemLoad(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const fetchForecast = useCallback(async (id) => {
    if (!id) return;
    setFcLoad(true);
    setFcErr(null);
    setDecision(null);
    try {
      const data = await getForecast(id);
      setDecision(data);
      markUpdated("forecast");
    } catch (e) {
      setFcErr(getErrorMessage(e, "Unable to generate a forecast right now."));
    }
    finally { setFcLoad(false); }
  }, [markUpdated]);

  const fetchRecs = useCallback(async () => {
    setRecLoad(true);
    setRecErr(null);
    try {
      const data = await getRecommendations();
      setRecs(data);
      markUpdated("recs");
    }
    catch (e) {
      setRecErr(getErrorMessage(e, "Unable to load recommendations."));
    }
    finally {
      setRecLoad(false);
    }
  }, [markUpdated]);

  const fetchTrends = useCallback(async () => {
    setTrLoad(true);
    setTrErr(null);
    try {
      const data = await getCategoryTrends();
      setTrends(data);
      markUpdated("trends");
    }
    catch (e) {
      setTrErr(getErrorMessage(e, "Unable to load category trends."));
    }
    finally {
      setTrLoad(false);
    }
  }, [markUpdated]);

  useEffect(() => {
    if (selId) {
      fetchForecast(selId);
    }
  }, [selId, fetchForecast]);

  useEffect(() => {
    fetchRecs();
    fetchTrends();
  }, [fetchRecs, fetchTrends]);

  const refresh = () => {
    if (tab === "forecast" && selId) fetchForecast(selId);
    if (tab === "recs") fetchRecs();
    if (tab === "trends") fetchTrends();
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const buyCount    = recs?.filter(r => r.action === "BUY").length    ?? "—";
  const watchCount  = recs?.filter(r => r.action === "WATCH").length  ?? "—";
  const reduceCount = recs?.filter(r => r.action === "REDUCE").length ?? "—";
  const recList     = !recs ? [] : filter === "ALL" ? recs : recs.filter(r => r.action === filter);
  const maxTrendMagnitude = trends?.length
    ? Math.max(...trends.map(t => Math.abs(Number(t.growth_rate) || 0)), 1)
    : 1;
  const activeUpdatedAt = updatedAt[tab];

  const recommendationSummary = [
    { label: "Buy", count: buyCount, tone: "success" },
    { label: "Watch", count: watchCount, tone: "warning" },
    { label: "Reduce", count: reduceCount, tone: "danger" },
  ];

  return (
    <div className="an-root page-shell">

      <div className="page-header"><h1 className="page-title">Demand forecast</h1>
        <div className="day-actions"><Link to="/inventory">Check stock</Link><Link className="btn btn-primary" to="/purchases">Restock</Link></div>
      </div>
      {/* Main card */}
      <div className="an-card">
        <div className="an-card-header">
          <div className="an-card-title">
            <BarChart2 size={18}/> Sales outlook
          </div>
          <div className="an-header-actions">
            {activeUpdatedAt && <TimestampBadge timestamp={activeUpdatedAt} />}
            <button className="an-btn" onClick={refresh}>
              <RefreshCw size={13}/> Refresh
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="an-tabs">
          {[
            { id: "forecast", label: "Forecast",        Icon: Clock        },
            { id: "recs",     label: "Recommendations", Icon: ShoppingCart },
            { id: "trends",   label: "Trends",          Icon: TrendingUp   },
          ].map(t => (
            <button key={t.id} className={`an-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}>
              <t.Icon size={14}/> {t.label}
            </button>
          ))}
        </div>

        {/* ── FORECAST ──────────────────────────────────────────────────── */}
        {tab === "forecast" && (
          <>
            <div className="an-select-row">
              <span className="an-select-label">Select Item</span>
              <select
                className="an-select"
                value={selId}
                disabled={itemLoad || !!itemErr || items.length === 0}
                onChange={e => setSelId(e.target.value)}>
                <option value="">— Choose an item —</option>
                {items.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
              </select>
              {selId && (
                <button className="an-btn primary" disabled={fcLoad}
                  onClick={() => fetchForecast(selId)}>
                  <RefreshCw size={13}/> Re-run
                </button>
              )}
            </div>

            {itemLoad && <LoadingState message="Loading inventory items..." compact />}
            {itemErr && (
              <ErrorState
                title="Items unavailable"
                message="Unable to fetch inventory items for forecasting."
                details={itemErr}
                onRetry={loadItems}
              />
            )}
            {!itemLoad && !itemErr && items.length === 0 && (
              <EmptyState
                title="No inventory items yet"
                description="Add inventory items first, then return here to see AI forecasts."
                compact
              />
            )}
            {!itemLoad && !itemErr && items.length > 0 && !selId && (
              <EmptyState
                title="Select an item"
                description="Choose an item above to calculate stock runway and forecast action."
                compact
              />
            )}
            {selId && fcLoad && <LoadingState message="Running forecast..." compact />}
            {selId && fcErr && (
              <ErrorState
                title="Forecast unavailable"
                message={toFriendlyMessage(fcErr, "Unable to generate a forecast right now.")}
                details={fcErr}
                onRetry={() => fetchForecast(selId)}
              />
            )}
            {decision && !fcLoad && <DecisionCard d={decision}/>}
          </>
        )}

        {/* ── RECOMMENDATIONS ───────────────────────────────────────────── */}
        {tab === "recs" && (
          <>
            {recLoad && <LoadingState message="Loading recommendations..." compact />}
            {recErr  && (
              <ErrorState
                title="Recommendations unavailable"
                message="Could not load recommendations right now."
                details={recErr}
                onRetry={fetchRecs}
              />
            )}
            {recs && !recLoad && (
              <>
                <div className="an-rec-kpi-grid">
                  {recommendationSummary.map((s) => (
                    <div key={s.label} className={`an-rec-kpi-card an-tone-${s.tone}`}>
                      <div className="an-rec-kpi-label">{s.label}</div>
                      <div className="an-rec-kpi-value">{s.count}</div>
                    </div>
                  ))}
                </div>

                <div className="an-filter-row">
                  {[
                    { key: "ALL",    label: "All"     },
                    { key: "BUY",    label: "Buy"   },
                    { key: "WATCH",  label: "Watch" },
                    { key: "REDUCE", label: "Reduce" },
                  ].map(f => (
                    <button key={f.key} className={`an-pill ${filter === f.key ? "active" : ""}`}
                      onClick={() => setFilter(f.key)}>
                      {f.label}
                    </button>
                  ))}
                </div>

                {recList.length === 0
                  ? (
                    <EmptyState
                      title="No matching recommendations"
                      description="Try another filter to view recommendation opportunities."
                      compact
                    />
                  )
                  : (
                    <div className="an-rec-grid">
                      {recList.map(r => {
                        const cfg = ac(r.action);
                        return (
                          <div className={`an-rec-card an-tone-${cfg.tone}`} key={r.item_id}>
                            <div className="an-rec-head">
                              <div>
                                <div className="an-rec-name">{r.item_name}</div>
                                <div className="an-rec-cat">{r.category}</div>
                              </div>
                              <span className={`an-action-pill an-tone-${cfg.tone}`}>
                                {r.action}
                              </span>
                            </div>
                            <div className="an-rec-msg">💬 {r.message}</div>
                            <div className="an-rec-foot">
                              <span>Current stock</span>
                              <strong>{r.stock} units</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </>
            )}
          </>
        )}

        {/* ── TRENDS ────────────────────────────────────────────────────── */}
        {tab === "trends" && (
          <>
            {trLoad && <LoadingState message="Loading category trends..." compact />}
            {trErr  && (
              <ErrorState
                title="Trends unavailable"
                message="Could not load category trends right now."
                details={trErr}
                onRetry={fetchTrends}
              />
            )}
            {trends && !trLoad && (
              trends.length === 0
                ? (
                  <EmptyState
                    title="No trend data available"
                    description="Complete more transactions to generate category trend insights."
                    compact
                  />
                )
                : (
                  <div className="an-trend-list">
                    {trends.map(t => {
                      const cfg = tc(t.trend);
                      const growth = Number(t.growth_rate) || 0;
                      const magnitude = Math.abs(growth);
                      const rawBarW = Math.round((magnitude / maxTrendMagnitude) * 100);
                      const barW = magnitude === 0 ? 0 : Math.max(6, rawBarW);
                      const normalizedPct = Number.isInteger(magnitude) ? magnitude.toString() : magnitude.toFixed(1);
                      const sign = growth > 0 ? "+" : growth < 0 ? "-" : "";
                      return (
                        <div className={`an-trend-row an-tone-${cfg.tone}`} key={t.category}>
                          <div className="an-trend-top">
                            <div className="an-trend-cat">{t.category}</div>
                            <span className="an-trend-badge">
                              {cfg.label}
                            </span>
                            <div className="an-trend-pct">
                              {`${sign}${normalizedPct}%`}
                            </div>
                          </div>
                          <div className="an-bar-wrap">
                            <div className="an-bar-fill" style={{ "--an-fill-width": `${barW}%` }}/>
                          </div>
                          {t.message && <div className="an-trend-msg">💬 {t.message}</div>}
                        </div>
                      );
                    })}
                  </div>
                )
            )}
          </>
        )}

      </div>
    </div>
  );
}
