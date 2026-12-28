import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import TrendingUp from 'lucide-react/dist/esm/icons/trending-up';
import Layers from 'lucide-react/dist/esm/icons/layers';
import Activity from 'lucide-react/dist/esm/icons/activity';
import Grid3X3 from 'lucide-react/dist/esm/icons/grid-3x3';
import LayoutGrid from 'lucide-react/dist/esm/icons/layout-grid';
import GitCompare from 'lucide-react/dist/esm/icons/git-compare';

const PARTY_DEFS = [
  { id: 'BJP', label: 'BJP / BJS', color: '#F97316', keys: ['BJP', 'BJS'] },
  { id: 'INC', label: 'INC', color: '#0284C7', keys: ['INC', 'INC(I)', 'INC(R)'] },
  { id: 'SP', label: 'SP', color: '#DC2626', keys: ['SP'] },
  { id: 'BSP', label: 'BSP', color: '#7C3AED', keys: ['BSP'] },
  { id: 'TMC', label: 'TMC', color: '#10B981', keys: ['AITC', 'TMC'] },
  { id: 'DMK', label: 'DMK', color: '#B91C1C', keys: ['DMK'] },
  { id: 'AIADMK', label: 'AIADMK', color: '#16A34A', keys: ['AIADMK', 'ADMK'] },
  { id: 'LEFT', label: 'LEFT', color: '#991B1B', keys: ['CPI', 'CPM', 'CPI(M)'] },
  { id: 'Others', label: 'Regional & Others', color: '#64748B', keys: null }
];

const ALL_IDS = PARTY_DEFS.map((d) => d.id);
const TOP5_IDS = ['BJP', 'INC', 'SP', 'TMC', 'DMK'];

const MODES = [
  { id: 'line', label: 'Line Trajectory', Icon: TrendingUp },
  { id: 'stacked', label: 'Stacked Area', Icon: Layers },
  { id: 'bump', label: 'Bump Chart (Rank)', Icon: Activity },
  { id: 'heatmap', label: 'Heatmap Matrix', Icon: Grid3X3 },
  { id: 'multiples', label: 'Small Multiples', Icon: LayoutGrid },
  { id: 'diverging', label: 'Majority Ribbon', Icon: GitCompare }
];

const hexToRgb = (hex) => {
  const clean = String(hex || '#64748B').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

export default function LokSabhaMultiCycleChart({ data = [] }) {
  const [mode, setMode] = useState('line'); // line | stacked | bump | heatmap | multiples | diverging
  const [visibleIds, setVisibleIds] = useState(['BJP', 'INC', 'Others']);

  const sortedCycles = useMemo(() => {
    return [...(data || [])]
      .filter((d) => d && d.year)
      .sort((a, b) => Number(a.year) - Number(b.year));
  }, [data]);

  const seriesRows = useMemo(() => {
    return sortedCycles.map((d) => {
      const pw = d.party_wins || {};
      const total = Number(d.total_seats || d.totalSeats || 0);
      const sumKeys = (keys) => keys.reduce((s, k) => s + (Number(pw[k]) || 0), 0);

      const vals = {};
      let namedSum = 0;
      for (const def of PARTY_DEFS) {
        if (!def.keys) continue;
        const v = sumKeys(def.keys);
        vals[def.id] = v;
        namedSum += v;
      }
      vals.Others = Math.max(0, total - namedSum);

      // Compute rank per named party (0 seats = null so Bump chart breaks line cleanly)
      const ranked = PARTY_DEFS
        .filter((def) => def.keys && vals[def.id] > 0)
        .sort((a, b) => vals[b.id] - vals[a.id]);
      const ranks = {};
      ranked.forEach((def, idx) => {
        ranks[def.id] = idx + 1;
      });
      ranks.Others = vals.Others > 0 ? ranked.length + 1 : null;

      return {
        year: d.year,
        total,
        ...vals,
        _ranks: ranks
      };
    });
  }, [sortedCycles]);

  const bumpRows = useMemo(() => {
    return seriesRows.map((row) => {
      const out = { year: row.year };
      for (const def of PARTY_DEFS) {
        out[def.id] = row._ranks[def.id] ?? null;
      }
      return out;
    });
  }, [seriesRows]);

  const activeDefs = useMemo(
    () => PARTY_DEFS.filter((d) => visibleIds.includes(d.id)),
    [visibleIds]
  );

  const maxRank = useMemo(() => {
    let m = 1;
    for (const r of bumpRows) {
      for (const def of activeDefs) {
        if (typeof r[def.id] === 'number' && r[def.id] > m) m = r[def.id];
      }
    }
    return Math.max(3, m);
  }, [bumpRows, activeDefs]);

  const toggleParty = (id) => {
    setVisibleIds((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      return [...prev, id];
    });
  };

  // Auto-sizing height based on active mode & visible party count
  const bumpHeight = Math.max(260, activeDefs.length * 42);
  const years = sortedCycles.map((d) => d.year);

  const tooltipProps = {
    wrapperStyle: { pointerEvents: 'none', zIndex: 30 },
    contentStyle: {
      backgroundColor: '#FFFFFF',
      border: '1px solid #111111',
      borderRadius: '0px',
      fontFamily: 'IBM Plex Mono, monospace',
      fontSize: '11.5px',
      boxShadow: '3px 3px 0 rgba(10,10,10,0.12)'
    },
    itemStyle: { fontWeight: 700, color: '#111111' }
  };

  return (
    <div
      className="gazette-card"
      style={{ padding: '22px 24px', marginBottom: '26px', borderTop: '2px solid var(--ink-black)' }}
    >
      {/* TITLE ONLY + MINIMIZED 5-ICON SWITCHER (NO KICKER / NO SUBTITLE) */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        paddingBottom: '12px',
        marginBottom: '16px',
        borderBottom: '1px solid var(--rule-hairline)'
      }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '21px', fontWeight: 800, margin: 0, color: 'var(--ink-black)' }}>
          All-Time Lok Sabha Seat Trajectory (1952–2024)
        </h2>

        <div role="tablist" aria-label="Multi-cycle visualization mode" style={{ display: 'inline-flex', border: '1px solid #111111', backgroundColor: '#FFFFFF' }}>
          {MODES.map(({ id, label, Icon }, idx) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                title={label}
                aria-label={label}
                onClick={() => setMode(id)}
                style={{
                  width: '32px',
                  height: '30px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  borderRight: idx < MODES.length - 1 ? '1px solid #E5E5E5' : 'none',
                  backgroundColor: active ? '#111111' : 'transparent',
                  color: active ? '#FFFFFF' : '#525252',
                  cursor: 'pointer'
                }}
              >
                <Icon size={14} />
              </button>
            );
          })}
        </div>
      </div>

      {/* AUTO-SIZING VISUALIZATION STAGE */}
      <div style={{ transition: 'min-height 240ms ease, height 240ms ease', width: '100%' }}>
        {/* 0. CLASSIC LINE TRAJECTORY (RESTORED DEFAULT) */}
        {mode === 'line' && (
          <div style={{ width: '100%', height: 'clamp(300px, 34vw, 360px)', transition: 'height 240ms ease' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={seriesRows} margin={{ top: 14, right: 20, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="year" stroke="#525252" tickLine={false} axisLine={{ stroke: '#111111' }} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#111111' }} />
                <YAxis stroke="#525252" tickLine={false} axisLine={false} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#525252' }} />
                <Tooltip {...tooltipProps} cursor={{ stroke: '#111111', strokeDasharray: '3 3', strokeWidth: 1 }} />
                <ReferenceLine y={272} stroke="#111111" strokeDasharray="4 4" strokeWidth={1.1} label={{ value: '272', position: 'insideTopRight', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, fill: '#111111', fontWeight: 700 }} />
                {activeDefs.map((def) => (
                  <Line
                    key={def.id}
                    type="monotone"
                    dataKey={def.id}
                    name={def.label}
                    stroke={def.color}
                    strokeWidth={def.id === 'BJP' ? 2.6 : def.id === 'INC' ? 2.2 : 1.9}
                    strokeDasharray={def.id === 'INC' ? '7 3' : def.id === 'Others' ? '2 3' : undefined}
                    dot={{ r: 3, fill: def.color }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* 1. STACKED AREA / STREAMGRAPH */}
        {mode === 'stacked' && (
          <div style={{ width: '100%', height: 'clamp(300px, 34vw, 400px)', transition: 'height 240ms ease' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesRows} margin={{ top: 14, right: 18, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="year" stroke="#525252" tickLine={false} axisLine={{ stroke: '#111111' }} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#111111' }} />
                <YAxis stroke="#525252" tickLine={false} axisLine={false} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#525252' }} />
                <Tooltip {...tooltipProps} cursor={{ stroke: '#111111', strokeDasharray: '3 3', strokeWidth: 1 }} />
                <ReferenceLine y={272} stroke="#111111" strokeDasharray="4 4" strokeWidth={1.2} label={{ value: '272', position: 'insideTopRight', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, fill: '#111111', fontWeight: 700 }} />
                {[...activeDefs].reverse().map((def) => (
                  <Area
                    key={def.id}
                    type="monotone"
                    dataKey={def.id}
                    name={def.label}
                    stackId="ls"
                    stroke={def.color}
                    strokeWidth={1.2}
                    fill={def.color}
                    fillOpacity={0.78}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* 2. BUMP CHART (RANK TRAJECTORY) */}
        {mode === 'bump' && (
          <div style={{ width: '100%', height: `${bumpHeight}px`, transition: 'height 240ms ease' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={bumpRows} margin={{ top: 14, right: 20, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="year" stroke="#525252" tickLine={false} axisLine={{ stroke: '#111111' }} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#111111' }} />
                <YAxis
                  reversed
                  domain={[1, maxRank]}
                  allowDecimals={false}
                  stroke="#525252"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `#${v}`}
                  tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#111111' }}
                />
                <Tooltip
                  {...tooltipProps}
                  cursor={{ stroke: '#111111', strokeDasharray: '3 3', strokeWidth: 1 }}
                  formatter={(val) => [`#${val}`, 'Rank']}
                />
                {activeDefs.map((def) => (
                  <Line
                    key={def.id}
                    type="monotone"
                    dataKey={def.id}
                    name={def.label}
                    stroke={def.color}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: def.color }}
                    activeDot={{ r: 5.5 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* 3. HEATMAP / SEAT INTENSITY MATRIX */}
        {mode === 'heatmap' && (
          <div style={{ width: '100%', overflowX: 'auto', transition: 'all 220ms ease' }}>
            <table style={{ width: '100%', minWidth: `${140 + years.length * 46}px`, borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '10.5px' }}>
              <thead>
                <tr>
                  <th style={{
                    position: 'sticky',
                    left: 0,
                    zIndex: 2,
                    backgroundColor: '#111111',
                    color: '#FFFFFF',
                    textAlign: 'left',
                    padding: '8px 10px',
                    fontSize: '10px',
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    minWidth: '132px'
                  }}>
                    Party
                  </th>
                  {years.map((yr) => (
                    <th key={yr} style={{ backgroundColor: '#111111', color: '#FFFFFF', padding: '8px 4px', textAlign: 'center', fontSize: '9.5px', fontWeight: 700 }}>
                      {String(yr).slice(-2) === '52' || String(yr).slice(-2) === '24' ? yr : `'${String(yr).slice(-2)}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeDefs.map((def) => {
                  const rowMax = Math.max(1, ...seriesRows.map((r) => Number(r[def.id] || 0)));
                  const { r, g, b } = hexToRgb(def.color);
                  return (
                    <tr key={def.id} style={{ height: '38px', borderBottom: '1px solid #EDEDEB' }}>
                      <td style={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 1,
                        backgroundColor: '#FFFFFF',
                        padding: '0 10px',
                        fontWeight: 700,
                        color: '#111111',
                        borderRight: '1px solid #E5E5E5',
                        borderLeft: `3px solid ${def.color}`,
                        whiteSpace: 'nowrap'
                      }}>
                        {def.label}
                      </td>
                      {seriesRows.map((row) => {
                        const val = Number(row[def.id] || 0);
                        const ratio = val > 0 ? val / rowMax : 0;
                        const alpha = val > 0 ? Number((0.14 + ratio * 0.78).toFixed(2)) : 0;
                        const isDark = alpha >= 0.56;
                        return (
                          <td
                            key={`${def.id}-${row.year}`}
                            title={`${def.label} · ${row.year}: ${val} seats`}
                            style={{
                              textAlign: 'center',
                              padding: '0 2px',
                              backgroundColor: val > 0 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : '#FAFAF6',
                              color: val === 0 ? '#C4C2BA' : (isDark ? '#FFFFFF' : '#111111'),
                              fontWeight: val > 0 ? 700 : 400,
                              borderRight: '1px solid #FFFFFF'
                            }}
                          >
                            {val > 0 ? val : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. SMALL MULTIPLES (SPARKLINE GRID) */}
        {mode === 'multiples' && (
          <div className="ls-multiples-grid" style={{ transition: 'all 220ms ease' }}>
            {activeDefs.map((def) => {
              let peakVal = 0;
              let peakYear = '';
              for (const row of seriesRows) {
                const v = Number(row[def.id] || 0);
                if (v > peakVal) {
                  peakVal = v;
                  peakYear = row.year;
                }
              }
              return (
                <div
                  key={def.id}
                  style={{
                    backgroundColor: '#FAFAF6',
                    border: '1px solid #E5E5E5',
                    borderTop: `3px solid ${def.color}`,
                    padding: '10px 12px 8px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '6px', marginBottom: '6px' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 800, color: '#111111' }}>
                      {def.label}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-pewter)', fontWeight: 600 }}>
                      {peakVal > 0 ? `Peak: ${peakVal} (${peakYear})` : '—'}
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '86px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={seriesRows} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                        <XAxis dataKey="year" hide />
                        <YAxis domain={[0, Math.max(10, Math.ceil(peakVal * 1.15))]} hide />
                        <Tooltip
                          {...tooltipProps}
                          formatter={(val) => [`${val} seats`, def.label]}
                        />
                        <Area
                          type="monotone"
                          dataKey={def.id}
                          stroke={def.color}
                          strokeWidth={2}
                          fill={def.color}
                          fillOpacity={0.22}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--ink-pewter)', marginTop: '3px' }}>
                    <span>{years[0]}</span>
                    <span>{years[years.length - 1]}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 5. DIVERGING MAJORITY BALANCE RIBBON */}
        {mode === 'diverging' && (
          <div style={{ width: '100%', height: 'clamp(300px, 34vw, 400px)', transition: 'height 240ms ease' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesRows} margin={{ top: 14, right: 18, left: 0, bottom: 4 }}>
                <defs>
                  {activeDefs.map((def) => (
                    <linearGradient key={`grad-${def.id}`} id={`ls-div-${def.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={def.color} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={def.color} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="2 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="year" stroke="#525252" tickLine={false} axisLine={{ stroke: '#111111' }} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#111111' }} />
                <YAxis stroke="#525252" tickLine={false} axisLine={false} tick={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5, fill: '#525252' }} />
                <Tooltip {...tooltipProps} cursor={{ stroke: '#111111', strokeDasharray: '3 3', strokeWidth: 1 }} />
                <ReferenceLine
                  y={272}
                  stroke="#111111"
                  strokeWidth={1.8}
                  strokeDasharray="6 4"
                  label={{ value: '272 MAJORITY', position: 'insideTopRight', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, fill: '#111111', fontWeight: 700 }}
                />
                {activeDefs.map((def) => (
                  <Area
                    key={def.id}
                    type="monotone"
                    dataKey={def.id}
                    name={def.label}
                    stroke={def.color}
                    strokeWidth={2.2}
                    fill={`url(#ls-div-${def.id})`}
                    baseValue={272}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* SHARED PARTY FILTER STRIP */}
      <div
        className="hide-scroll"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid var(--rule-light)',
          overflowX: 'auto',
          whiteSpace: 'nowrap'
        }}
      >
        <button
          type="button"
          onClick={() => setVisibleIds(TOP5_IDS)}
          style={{ padding: '3px 8px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, border: '1px solid #111111', backgroundColor: 'var(--paper-tint)', color: '#111111', cursor: 'pointer', flexShrink: 0 }}
        >
          TOP 5
        </button>
        <button
          type="button"
          onClick={() => setVisibleIds(ALL_IDS)}
          style={{ padding: '3px 8px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, border: '1px solid #111111', backgroundColor: 'var(--paper-tint)', color: '#111111', cursor: 'pointer', flexShrink: 0 }}
        >
          ALL MAJOR
        </button>
        <button
          type="button"
          onClick={() => setVisibleIds(['BJP', 'INC', 'Others'])}
          style={{ padding: '3px 8px', fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, border: '1px solid #D4D4D4', backgroundColor: '#FFFFFF', color: '#525252', cursor: 'pointer', flexShrink: 0 }}
        >
          RESET
        </button>
        <span style={{ width: '1px', height: '16px', backgroundColor: '#E5E5E5', margin: '0 2px', flexShrink: 0 }} />
        {PARTY_DEFS.map((def) => {
          const active = visibleIds.includes(def.id);
          return (
            <button
              key={def.id}
              type="button"
              onClick={() => toggleParty(def.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 9px',
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                fontWeight: 700,
                border: `1px solid ${active ? def.color : '#D4D4D4'}`,
                backgroundColor: '#FFFFFF',
                color: '#111111',
                opacity: active ? 1 : 0.4,
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: def.color, display: 'inline-block' }} />
              {def.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
