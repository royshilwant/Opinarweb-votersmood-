import React from 'react';
import { getVibrantPartyColor } from '../utils/party_utils';
import PartyBadge from './PartyBadge';

/**
 * Reusable parliamentary seat hemicycle dot-arc.
 * - exactDots: renders 1 exact dot per seat (e.g., 543 for 2024 LS, 489 for 1952 LS) across concentric arcs,
 *   sorted contiguously left-to-right by polar angle so each party forms a crisp parliamentary wedge.
 * - showAllParties: displays every seat-winning party (>= 1 seat) in a scrollable ledger summing to total.
 */
export default function ChamberHemicycle({
  items = [],
  total = 0,
  centerValue = '',
  centerLabel = '',
  maxDots = 122,
  exactDots = false,
  showAllParties = false,
  majorityMark = null,
  showStackedBar = true,
  showLegend = true
}) {
  const cleanItems = (items || []).filter((it) => (Number(it.value) || 0) > 0);
  if (cleanItems.length === 0) return null;

  const computedSum = cleanItems.reduce((s, it) => s + (Number(it.value) || 0), 0);
  const sumVal = total > 0 ? total : computedSum;

  const dotsData = [];
  if (exactDots) {
    cleanItems.forEach((it) => {
      const count = Math.round(Number(it.value) || 0);
      const color = it.color || getVibrantPartyColor(it.party);
      const tip = `${it.party}: ${count} seat${count === 1 ? '' : 's'}`;
      for (let k = 0; k < count; k += 1) {
        dotsData.push({ label: tip, color });
      }
    });
  } else {
    const dotTarget = Math.min(maxDots, Math.max(40, Math.round(sumVal <= maxDots ? sumVal : 100)));
    cleanItems.forEach((it) => {
      const color = it.color || getVibrantPartyColor(it.party);
      const n = sumVal > 0 ? Math.round((Number(it.value) / sumVal) * dotTarget) : 0;
      const tip = `${it.party}: ${it.display || it.value}`;
      for (let k = 0; k < n && dotsData.length < dotTarget; k += 1) {
        dotsData.push({ label: tip, color });
      }
    });
    while (dotsData.length < dotTarget && cleanItems.length > 0) {
      const last = cleanItems[cleanItems.length - 1];
      dotsData.push({
        label: `${last.party}: ${last.display || last.value}`,
        color: last.color || getVibrantPartyColor(last.party)
      });
    }
  }

  const totalDots = dotsData.length;
  const isLargeChamber = exactDots && totalDots > 180;
  const vbW = isLargeChamber ? 420 : 300;
  const vbH = isLargeChamber ? 236 : 162;
  const cx = vbW / 2;
  const cy = isLargeChamber ? 214 : 146;

  const numRows = isLargeChamber ? 11 : (totalDots > 120 ? 7 : 5);
  const innerR = isLargeChamber ? 74 : 58;
  const outerR = isLargeChamber ? 186 : 114;
  const rowGap = numRows > 1 ? (outerR - innerR) / (numRows - 1) : 0;
  const dotRadius = isLargeChamber ? 3.25 : (totalDots > 120 ? 3.8 : 4.5);

  // Allocate seats across rings proportionally to circumference (radius)
  const radii = Array.from({ length: numRows }, (_, i) => innerR + i * rowGap);
  const radiusSum = radii.reduce((a, b) => a + b, 0);
  const rowCounts = radii.map((r) => Math.max(1, Math.floor((r / radiusSum) * totalDots)));
  let remaining = totalDots - rowCounts.reduce((a, b) => a + b, 0);
  // Distribute remainder starting from outer rings inward for uniform density
  for (let i = numRows - 1; remaining > 0; i = i <= 0 ? numRows - 1 : i - 1) {
    rowCounts[i] += 1;
    remaining -= 1;
  }

  // Generate all seat coordinates, then sort by angle left-to-right (PI → 0) so parties form real wedges
  const positions = [];
  rowCounts.forEach((count, rowIdx) => {
    const r = radii[rowIdx];
    const safeCount = Math.max(1, count);
    for (let i = 0; i < safeCount; i += 1) {
      const angle = safeCount === 1
        ? Math.PI / 2
        : Math.PI - (i / (safeCount - 1)) * Math.PI;
      positions.push({
        angle,
        r,
        x: Number((cx + r * Math.cos(angle)).toFixed(1)),
        y: Number((cy - r * Math.sin(angle)).toFixed(1))
      });
    }
  });

  if (exactDots) {
    positions.sort((a, b) => (b.angle - a.angle) || (a.r - b.r));
  }

  const arcDots = positions.slice(0, totalDots).map((pos, idx) => ({
    x: pos.x,
    y: pos.y,
    color: dotsData[idx].color,
    label: dotsData[idx].label
  }));

  const legendItems = showAllParties ? cleanItems : cleanItems.slice(0, 8);
  const majorityLineX = cx; // 50% vertical center tick marker for majority

  return (
    <div>
      {showStackedBar && (
        <div style={{ display: 'flex', height: '12px', width: '100%', overflow: 'hidden', border: '1px solid #0F172A', marginBottom: '14px' }}>
          {cleanItems.map((it, idx) => {
            const pct = sumVal > 0 ? (Number(it.value) / sumVal) * 100 : 0;
            return (
              <div
                key={`${it.party}-${idx}`}
                title={`${it.party}: ${it.display || it.value} (${pct.toFixed(1)}%)`}
                style={{ width: `${pct}%`, backgroundColor: it.color || getVibrantPartyColor(it.party) }}
              />
            );
          })}
        </div>
      )}

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isLargeChamber ? '28px' : '24px',
        padding: isLargeChamber ? '16px 18px' : '14px 12px',
        backgroundColor: '#F8FAFC',
        border: '1px solid #E2E8F0'
      }}>
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          style={{ width: '100%', maxWidth: isLargeChamber ? '470px' : '330px', height: 'auto', display: 'block' }}
          aria-label={centerLabel || 'Chamber Distribution'}
        >
          {/* Majority center dashed guide */}
          {majorityMark && (
            <line
              x1={majorityLineX}
              y1={cy - outerR - 8}
              x2={majorityLineX}
              y2={cy - innerR + 10}
              stroke="#111111"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.45"
            />
          )}

          {arcDots.map((d, idx) => (
            <circle key={idx} cx={d.x} cy={d.y} r={dotRadius} fill={d.color}>
              <title>{d.label}</title>
            </circle>
          ))}

          {majorityMark && (
            <text
              x={majorityLineX}
              y={cy - outerR - 11}
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize={isLargeChamber ? '8.5' : '7.5'}
              fontWeight="700"
              fill="#475569"
              letterSpacing="0.5"
            >
              {`MAJ ${majorityMark}`}
            </text>
          )}

          <text
            x={cx}
            y={isLargeChamber ? cy - 26 : cy - 18}
            textAnchor="middle"
            fontFamily="var(--font-serif)"
            fontSize={isLargeChamber ? '36' : '26'}
            fontWeight="900"
            fill="#0F172A"
          >
            {centerValue || sumVal}
          </text>
          <text
            x={cx}
            y={isLargeChamber ? cy - 6 : cy - 2}
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize={isLargeChamber ? '11' : '9.5'}
            fontWeight="700"
            fill="#475569"
            letterSpacing="1"
          >
            {centerLabel}
          </text>
        </svg>

        {showLegend && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: '235px',
            maxWidth: '330px',
            flex: '0 1 290px',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px'
          }}>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              maxHeight: showAllParties ? (isLargeChamber ? '248px' : '190px') : 'none',
              overflowY: showAllParties ? 'auto' : 'visible',
              paddingRight: showAllParties ? '6px' : 0
            }}>
              {legendItems.map((it, idx) => {
                const color = it.color || getVibrantPartyColor(it.party);
                const valNum = Number(it.value) || 0;
                return (
                  <div
                    key={`${it.party}-lg-${idx}`}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '1px dashed #CBD5E1', paddingBottom: '3px' }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <i style={{ display: 'inline-block', width: 8, height: 8, backgroundColor: color, flexShrink: 0 }} />
                      <PartyBadge party={it.party} size={15} compact />
                    </span>
                    <strong style={{ color: '#0F172A', whiteSpace: 'nowrap' }}>
                      {it.display ?? `${valNum} ${valNum === 1 ? 'seat' : 'seats'}`}
                    </strong>
                  </div>
                );
              })}
            </div>

            {showAllParties && (
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '8px',
                paddingTop: '6px',
                borderTop: '1.5px solid #0F172A',
                fontSize: '10.5px',
                fontWeight: 700,
                color: '#0F172A'
              }}>
                <span>{`TOTAL (${cleanItems.length} ${cleanItems.length === 1 ? 'PARTY' : 'PARTIES'})`}</span>
                <span>{`${computedSum} seats`}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
