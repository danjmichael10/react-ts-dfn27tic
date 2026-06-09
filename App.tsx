import React from "react";
import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://mhyjzfjkxgbsdznmaong.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1oeWp6ZmpreGdic2R6bm1hb25nIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5NDM2NDUsImV4cCI6MjA5NjUxOTY0NX0.HzIBirXwNM0VeZsV2_X3pt-GwSlYbXnQWL9v2z9yKd8"
);

const getMonday = (date: Date) => {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  d.setHours(0, 0, 0, 0);
  return d;
};

const fmt = (d: Date) => d.toISOString().split("T")[0];
const dayName = (s: string) => ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][new Date(s).getDay()];
const dispDate = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short" });
const weekDays = (mon: Date) => Array.from({ length: 5 }, (_, i) => { const d = new Date(mon); d.setDate(d.getDate() + i); return fmt(d); });

interface Person { id: string; name: string; department: string; role_level: string; tif_requirement: number; roster_hours: number; }
interface Entry { id: string; person_id: string; entry_date: string; week_commencing: string; hours_in_field: number; }

export default function App() {
  const [view, setView] = useState("entry");
  const [people, setPeople] = useState<Person[]>([]);
  const [person, setPerson] = useState<Person | null>(null);
  const [hours, setHours] = useState<Record<string, string>>({});
  const [dbEntries, setDbEntries] = useState<Entry[]>([]);
  const [allEntries, setAllEntries] = useState<(Entry & { people: Person })[]>([]);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [dashWeek, setDashWeek] = useState(fmt(getMonday(new Date())));

  const today = fmt(new Date());
  const mon = getMonday(new Date());
  const days = weekDays(mon);
  const wc = fmt(mon);

  useEffect(() => {
    supabase.from("people").select("*").order("name").then(({ data }) => { if (data) setPeople(data); });
  }, []);

  useEffect(() => {
    if (!person) return;
    setLoading(true);
    supabase.from("tif_entries").select("*").eq("person_id", person.id).eq("week_commencing", wc).then(({ data }) => {
      if (data) {
        const map: Record<string, string> = {};
        data.forEach((e: Entry) => { map[e.entry_date] = String(e.hours_in_field); });
        setHours(map);
        setDbEntries(data);
      }
      setLoading(false);
    });
  }, [person, wc]);

  useEffect(() => {
    if (view !== "dashboard") return;
    supabase.from("tif_entries").select("*, people(*)").eq("week_commencing", dashWeek).then(({ data }) => { if (data) setAllEntries(data as any); });
  }, [view, dashWeek]);

  const save = async (date: string, val: string) => {
    if (!person) return;
    setError("");
    const existing = dbEntries.find(e => e.entry_date === date);
    const h = parseFloat(val) || 0;
    const res = existing
      ? await supabase.from("tif_entries").update({ hours_in_field: h }).eq("id", existing.id)
      : await supabase.from("tif_entries").insert({ person_id: person.id, entry_date: date, week_commencing: wc, hours_in_field: h });
    if (res.error) { setError("Failed to save."); return; }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    supabase.from("tif_entries").select("*").eq("person_id", person.id).eq("week_commencing", wc).then(({ data }) => { if (data) setDbEntries(data); });
  };

  const total = days.reduce((s, d) => s + (parseFloat(hours[d]) || 0), 0);
  const target = person ? 5 * person.roster_hours * person.tif_requirement : 0;
  const pct = target > 0 ? Math.round((total / target) * 100) : 0;
  const hit = total >= target && total > 0;

  const depts = ["all", ...Array.from(new Set(people.map(p => p.department).filter(Boolean))).sort()];

  const dashDays = weekDays(new Date(dashWeek + "T00:00:00"));

  const dashData = people.filter(p => filter === "all" || p.department === filter).map(p => {
    const pe = allEntries.filter(e => e.person_id === p.id);
    const t = pe.reduce((s, e) => s + (parseFloat(String(e.hours_in_field)) || 0), 0);
    const tgt = 5 * p.roster_hours * p.tif_requirement;
    const workedDays = dashDays.filter(d => new Date(d + "T00:00:00") <= new Date()).length;
    const worked = workedDays * p.roster_hours;
    const p2 = worked > 0 ? Math.round((t / worked) * 100) : 0;
    return { ...p, total: t, target: tgt, pct: p2, hit: pe.length > 0 ? t >= tgt : null };
  });

  const changeWeek = (dir: number) => {
    const d = new Date(dashWeek + "T00:00:00");
    d.setDate(d.getDate() + dir * 7);
    setDashWeek(fmt(d));
  };

  const s = {
    wrap: { maxWidth: 480, margin: "0 auto", padding: "1rem", fontFamily: "system-ui,sans-serif" } as React.CSSProperties,
    hdr: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" } as React.CSSProperties,
    h1: { fontSize: 20, fontWeight: 500, margin: 0 } as React.CSSProperties,
    muted: { fontSize: 13, color: "#666", margin: "2px 0 0" } as React.CSSProperties,
    btn: { fontSize: 13, padding: "6px 14px", border: "1px solid #ddd", borderRadius: 8, background: "transparent", cursor: "pointer" } as React.CSSProperties,
    sel: { width: "100%", fontSize: 15, padding: "8px 10px", border: "1px solid #ddd", borderRadius: 8, marginBottom: "1.5rem" } as React.CSSProperties,
    box: { background: "#f5f5f5", borderRadius: 12, padding: "1rem 1.25rem", marginBottom: "1.5rem" } as React.CSSProperties,
    grid3: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 } as React.CSSProperties,
    slabel: { fontSize: 12, color: "#666", margin: "0 0 2px" } as React.CSSProperties,
    sval: { fontSize: 22, fontWeight: 500, margin: 0 } as React.CSSProperties,
    row: { display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid #f0f0f0" } as React.CSSProperties,
    inp: { width: 80, fontSize: 15, textAlign: "center" as const, padding: "7px", border: "1px solid #ddd", borderRadius: 8 },
    badge: (ok: boolean) => ({ marginLeft: "auto", fontSize: 12, padding: "2px 8px", borderRadius: 8, background: ok ? "#e6f4ea" : "#fdecea", color: ok ? "#2e7d32" : "#c62828" }) as React.CSSProperties,
  };

  if (view === "dashboard") {
    const hits = dashData.filter(p => p.hit === true).length;
    const misses = dashData.filter(p => p.hit === false).length;
    const none = dashData.filter(p => p.hit === null).length;
    return (
      <div style={s.wrap}>
        <div style={s.hdr}>
          <div><h1 style={s.h1}>Dashboard</h1></div>
          <button style={s.btn} onClick={() => setView("entry")}>← Log time</button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: "1.5rem" }}>
          <button style={s.btn} onClick={() => changeWeek(-1)}>←</button>
          <p style={{ flex: 1, textAlign: "center", margin: 0, fontSize: 14, fontWeight: 500 }}>Week of {dispDate(dashWeek)}</p>
          <button style={{ ...s.btn, opacity: dashWeek >= wc ? 0.4 : 1 }} onClick={() => changeWeek(1)} disabled={dashWeek >= wc}>→</button>
        </div>
        <div style={{ ...s.grid3, marginBottom: "1.5rem" }}>
          {[{ label: "Hit target", val: hits, color: "#2e7d32" }, { label: "Missed", val: misses, color: "#c62828" }, { label: "Not logged", val: none, color: "#999" }].map(x => (
            <div key={x.label} style={s.box}>
              <p style={s.slabel}>{x.label}</p>
              <p style={{ ...s.sval, color: x.color }}>{x.val}</p>
            </div>
          ))}
        </div>
        <select style={s.sel} value={filter} onChange={e => setFilter(e.target.value)}>
          {depts.map(d => <option key={d} value={d}>{d === "all" ? "All departments" : d}</option>)}
        </select>
        {dashData.map(p => (
          <div key={p.id} style={s.row}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 14, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</p>
              <p style={{ fontSize: 12, color: "#666", margin: "1px 0 0" }}>{p.role_level}</p>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              {p.hit !== null ? (
                <>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0 }}>{p.total.toFixed(1)}h</p>
                  <p style={{ fontSize: 12, margin: "1px 0 0", color: p.hit ? "#2e7d32" : "#c62828" }}>{p.hit ? "HIT" : "MISS"} · {p.pct}%</p>
                </>
              ) : <p style={{ fontSize: 12, color: "#999", margin: 0 }}>not logged</p>}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={s.wrap}>
      <div style={s.hdr}>
        <div><h1 style={s.h1}>Time in Field</h1><p style={s.muted}>Week of {dispDate(wc)}</p></div>
        <button style={s.btn} onClick={() => setView("dashboard")}>Dashboard ↗</button>
      </div>
      <div>
        <label style={{ ...s.muted, display: "block", marginBottom: 6 }}>Who are you?</label>
        <select style={s.sel} value={person?.id || ""} onChange={e => setPerson(people.find(p => p.id === e.target.value) || null)}>
          <option value="">Select your name...</option>
          {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      {person && (
        <>
          <div style={s.box}>
            <div style={s.grid3}>
              <div><p style={s.slabel}>This week</p><p style={s.sval}>{total.toFixed(1)}h</p></div>
              <div><p style={s.slabel}>Target</p><p style={s.sval}>{target.toFixed(1)}h</p></div>
              <div><p style={s.slabel}>Status</p><p style={{ ...s.sval, fontSize: 16, color: total === 0 ? "#999" : hit ? "#2e7d32" : "#c62828" }}>{total === 0 ? "—" : hit ? "HIT ✓" : "MISS"}</p></div>
            </div>
            <div style={{ height: 6, background: "#e0e0e0", borderRadius: 3, overflow: "hidden", marginTop: "1rem" }}>
              <div style={{ height: "100%", width: `${Math.min(100, pct)}%`, background: hit ? "#2e7d32" : "#1976d2", borderRadius: 3, transition: "width 0.3s" }} />
            </div>
            <p style={{ ...s.muted, textAlign: "right", margin: "4px 0 0" }}>{pct}% of weekly target</p>
          </div>
          <p style={{ ...s.muted, marginBottom: 8 }}>Hours in field each day — tap a field to update</p>
          {loading ? <p style={{ color: "#666" }}>Loading...</p> : days.map(date => {
            const past = new Date(date + "T00:00:00") <= new Date();
            return (
              <div key={date} style={{ ...s.row, opacity: past ? 1 : 0.4 }}>
                <div style={{ width: 80, flexShrink: 0 }}>
                  <p style={{ fontSize: 14, fontWeight: date === today ? 500 : 400, margin: 0 }}>{dayName(date)}</p>
                  <p style={{ fontSize: 12, color: "#666", margin: 0 }}>{dispDate(date)}</p>
                </div>
                <input type="number" min="0" max="24" step="0.5" placeholder="0" disabled={!past}
                  value={hours[date] ?? ""} onChange={e => setHours(h => ({ ...h, [date]: e.target.value }))}
                  onBlur={e => save(date, e.target.value)} style={s.inp} />
                <p style={{ fontSize: 13, color: "#666", margin: 0 }}>hrs</p>
                {parseFloat(hours[date]) > 0 && <span style={s.badge(true)}>saved</span>}
              </div>
            );
          })}
          {saved && <div style={{ marginTop: "1rem", padding: "10px 14px", background: "#e6f4ea", borderRadius: 8, fontSize: 14, color: "#2e7d32" }}>✓ Saved</div>}
          {error && <div style={{ marginTop: "1rem", padding: "10px 14px", background: "#fdecea", borderRadius: 8, fontSize: 14, color: "#c62828" }}>{error}</div>}
          <div style={{ ...s.box, marginTop: "1.5rem" }}>
            <p style={s.muted}>{person.department} · {person.role_level} · {Math.round(person.tif_requirement * 100)}% TIF target</p>
          </div>
        </>
      )}
    </div>
  );
}

