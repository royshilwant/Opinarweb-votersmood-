import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Helmet } from 'react-helmet-async';
import Search from 'lucide-react/dist/esm/icons/search';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import X from 'lucide-react/dist/esm/icons/x';
import { getStateZpHierarchy, getZpStatesList } from '../data/zillaParishadData';

export default function PanchayatView() {
  const statesList = useMemo(() => getZpStatesList(), []);
  const [selectedState, setSelectedState] = useState('Maharashtra');
  const [activeZpCode, setActiveZpCode] = useState('466'); // Ahmednagar default
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [highlightedBlockCode, setHighlightedBlockCode] = useState(null);
  const [drawerBlock, setDrawerBlock] = useState(null);

  // Mobile 3-step drill-down state
  const [mobileStep, setMobileStep] = useState('zp'); // state | zp | blocks

  // Desktop pan/zoom transform
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // Refs for live Bezier SVG connector anchoring
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const stateNodeRef = useRef(null);
  const zpRailRef = useRef(null);
  const zpNodeRefs = useRef(new Map());
  const blockNodeRefs = useRef(new Map());
  const searchInputRef = useRef(null);

  const [connectors, setConnectors] = useState({ statePaths: [], blockPaths: [], vbW: 1120, vbH: 560 });

  const hierarchy = useMemo(() => getStateZpHierarchy(selectedState), [selectedState]);

  const activeZp = useMemo(() => {
    if (!hierarchy.zps.length) return null;
    const hit = hierarchy.zps.find((z) => z.lgdCode === activeZpCode);
    return hit || hierarchy.zps[0];
  }, [hierarchy, activeZpCode]);

  // '/' keyboard shortcut focuses Jump-to search
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'SELECT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setDrawerBlock(null);
        setSearchFocused(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Reset active ZP & transform when state changes
  const handleStateChange = (nextState) => {
    setSelectedState(nextState);
    const nextHier = getStateZpHierarchy(nextState);
    setActiveZpCode(nextHier.zps[0]?.lgdCode || null);
    setTransform({ x: 0, y: 0, scale: 1 });
    setHighlightedBlockCode(null);
    setDrawerBlock(null);
    setSearchQuery('');
    if (zpRailRef.current) zpRailRef.current.scrollTop = 0;
  };

  // Search index across ZPs & Blocks for current state
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits = [];
    for (const zp of hierarchy.zps) {
      if (zp.name.toLowerCase().includes(q) || (zp.displayAlias || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'zp', label: zp.name, meta: `${zp.blockCount} blocks`, zpCode: zp.lgdCode, blockCode: null });
      }
      for (const blk of zp.blocks || []) {
        if (blk.name.toLowerCase().includes(q)) {
          hits.push({ kind: 'block', label: blk.name, meta: `${zp.name} ZP`, zpCode: zp.lgdCode, blockCode: blk.lgdCode });
        }
      }
    }
    return hits.slice(0, 10);
  }, [hierarchy, searchQuery]);

  const handleJumpTo = (hit) => {
    setActiveZpCode(hit.zpCode);
    setHighlightedBlockCode(hit.blockCode);
    setSearchQuery('');
    setSearchFocused(false);
    setMobileStep('blocks');
    setTimeout(() => {
      const zpEl = zpNodeRefs.current.get(hit.zpCode);
      zpEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTransform((t) => ({ ...t, x: hit.blockCode ? -40 : 0, scale: Math.max(t.scale, 1) }));
    }, 60);
  };

  // Recompute curved SVG Bezier connectors dynamically (handles scrollable ZP rail cleanly!)
  const recomputePaths = useCallback(() => {
    const stageEl = stageRef.current;
    const stateEl = stateNodeRef.current;
    const railEl = zpRailRef.current;
    if (!stageEl || !stateEl || !railEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    const scale = transform.scale || 1;
    const toLocal = (rect) => ({
      left: (rect.left - stageRect.left) / scale,
      right: (rect.right - stageRect.left) / scale,
      top: (rect.top - stageRect.top) / scale,
      bottom: (rect.bottom - stageRect.top) / scale,
      cy: (rect.top + rect.height / 2 - stageRect.top) / scale
    });

    const sBox = toLocal(stateEl.getBoundingClientRect());
    const railRect = railEl.getBoundingClientRect();
    const statePaths = [];
    const blockPaths = [];

    for (const zp of hierarchy.zps) {
      const el = zpNodeRefs.current.get(zp.lgdCode);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      // Only draw Bezier arrows for ZPs visible inside the scrollable middle rail
      if (r.bottom < railRect.top + 4 || r.top > railRect.bottom - 4) continue;
      const zBox = toLocal(r);
      const isAct = activeZp?.lgdCode === zp.lgdCode;
      const midX = (sBox.right + zBox.left) / 2;
      statePaths.push({
        key: `s-${zp.lgdCode}`,
        d: `M ${sBox.right},${sBox.cy} C ${midX},${sBox.cy} ${midX},${zBox.cy} ${zBox.left},${zBox.cy}`,
        active: isAct
      });
    }

    if (activeZp) {
      const activeEl = zpNodeRefs.current.get(activeZp.lgdCode);
      if (activeEl) {
        const ar = activeEl.getBoundingClientRect();
        const clampedCy = Math.max(railRect.top + 12, Math.min(railRect.bottom - 12, ar.top + ar.height / 2));
        const srcX = (ar.right - stageRect.left) / scale;
        const srcY = (clampedCy - stageRect.top) / scale;

        for (const blk of activeZp.blocks || []) {
          const bEl = blockNodeRefs.current.get(blk.lgdCode);
          if (!bEl) continue;
          const bBox = toLocal(bEl.getBoundingClientRect());
          const midX = (srcX + bBox.left) / 2;
          blockPaths.push({
            key: `b-${blk.lgdCode}`,
            d: `M ${srcX},${srcY} C ${midX},${srcY} ${midX},${bBox.cy} ${bBox.left},${bBox.cy}`,
            active: highlightedBlockCode === blk.lgdCode
          });
        }
      }
    }

    setConnectors({
      statePaths,
      blockPaths,
      vbW: Math.max(100, stageRect.width / scale),
      vbH: Math.max(100, stageRect.height / scale)
    });
  }, [hierarchy.zps, activeZp, transform.scale, highlightedBlockCode]);

  useEffect(() => {
    const id = requestAnimationFrame(recomputePaths);
    const onResize = () => recomputePaths();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', onResize);
    };
  }, [recomputePaths, selectedState, activeZpCode]);

  // Trackpad pinch (ctrlKey === true) zooms the canvas; regular two-finger scroll scrolls the page naturally
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.012);
      setTransform((prev) => ({
        ...prev,
        scale: Math.max(0.65, Math.min(1.85, Number((prev.scale * factor).toFixed(2))))
      }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) return;
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, origX: transform.x, origY: transform.y };
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    setTransform((prev) => ({
      ...prev,
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY)
    }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setIsDragging(false);
  };

  const panStep = (dx) => setTransform((prev) => ({ ...prev, x: prev.x + dx }));
  const zoomStep = (mult) => setTransform((prev) => ({ ...prev, scale: Math.max(0.65, Math.min(1.85, Number((prev.scale * mult).toFixed(2)))) }));
  const resetView = () => setTransform({ x: 0, y: 0, scale: 1 });

  const ctrlBtnStyle = {
    height: '30px',
    minWidth: '30px',
    padding: '0 8px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    border: 'none',
    borderRight: '1px solid #E5E5E5',
    color: '#111111',
    fontFamily: 'var(--font-mono)',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer'
  };

  return (
    <div style={{ backgroundColor: '#FAFAF6', minHeight: 'calc(100vh - 110px)', display: 'flex', flexDirection: 'column', position: 'relative', width: '100%' }}>
      <Helmet>
        <title>{`Zilla Parishad — ${selectedState} | The Opinar`}</title>
        <meta name="description" content={`Interactive State to Zilla Parishad to Block hierarchy tree for ${selectedState}.`} />
        <link rel="canonical" href="https://www.opinar.in/elections/panchayats" />
      </Helmet>

      {/* 1. MINIMAL HEADER (TITLE ONLY + STATE SELECTOR + SUBTLE JUMP-TO SEARCH) */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '16px 22px',
        borderBottom: '1px solid #D4D4CE',
        backgroundColor: '#FAFAF6'
      }}>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '26px', fontWeight: 900, color: '#111111', margin: 0, lineHeight: 1.1 }}>
          Zilla Parishad
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'nowrap' }}>
          {/* Subtle borderless Jump-to Search with '/' shortcut */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #D4D4CE', paddingBottom: '2px' }}>
              <Search size={13} color="#6B6B6B" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to ZP or block (/)"
                aria-label="Jump to Zilla Parishad or block"
                style={{
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11.5px',
                  color: '#111111',
                  width: '175px',
                  height: '28px',
                  padding: 0
                }}
              />
            </div>

            {searchFocused && searchResults.length > 0 && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                right: 0,
                width: '240px',
                backgroundColor: '#FFFFFF',
                border: '1px solid #111111',
                boxShadow: '4px 4px 0 rgba(10,10,10,0.12)',
                zIndex: 60,
                maxHeight: '260px',
                overflowY: 'auto'
              }}>
                {searchResults.map((hit) => (
                  <button
                    key={`${hit.kind}-${hit.zpCode}-${hit.blockCode || 'z'}`}
                    type="button"
                    onMouseDown={() => handleJumpTo(hit)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      width: '100%',
                      padding: '8px 11px',
                      border: 'none',
                      borderBottom: '1px solid #EDEDEB',
                      backgroundColor: '#FFFFFF',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'var(--font-sans)',
                      fontSize: '12.5px',
                      color: '#111111'
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{hit.label}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#6B6B6B' }}>{hit.meta}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Minimal Bordered State Dropdown */}
          <select
            value={selectedState}
            onChange={(e) => handleStateChange(e.target.value)}
            aria-label="Select state"
            style={{
              height: '34px',
              width: '175px',
              flexShrink: 0,
              border: '1px solid #111111',
              backgroundColor: '#FFFFFF',
              color: '#111111',
              fontFamily: 'var(--font-mono)',
              fontSize: '11.5px',
              fontWeight: 700,
              padding: '0 10px'
            }}
          >
            {statesList.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. DESKTOP INTERACTIVE BRANCHING-TREE CANVAS (>= 768px) */}
      <div
        ref={canvasRef}
        className="zp-desktop-only"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: '590px',
          overflow: 'hidden',
          cursor: isDragging ? 'grabbing' : 'grab',
          userSelect: 'none'
        }}
      >
        <div
          ref={stageRef}
          style={{
            position: 'relative',
            width: '100%',
            height: '590px',
            display: 'grid',
            gridTemplateColumns: '210px 260px minmax(260px, 1fr)',
            alignItems: 'center',
            gap: '96px',
            padding: '28px 36px 68px',
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 180ms ease'
          }}
        >
          {/* CURVED BEZIER SVG ARROWS LAYER */}
          <svg
            width={connectors.vbW}
            height={connectors.vbH}
            viewBox={`0 0 ${connectors.vbW} ${connectors.vbH}`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0 }}
          >
            {connectors.statePaths.map((p) => (
              <path
                key={p.key}
                d={p.d}
                fill="none"
                stroke={p.active ? '#111111' : '#C8C6BE'}
                strokeWidth={p.active ? 1.8 : 1}
              />
            ))}
            {connectors.blockPaths.map((p) => (
              <path
                key={p.key}
                d={p.d}
                fill="none"
                stroke={p.active ? '#111111' : '#737373'}
                strokeWidth={p.active ? 2 : 1.15}
              />
            ))}
          </svg>

          {/* COLUMN 1 — ROOT STATE NODE */}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div
              ref={stateNodeRef}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1.5px solid #111111',
                padding: '16px 18px',
                boxShadow: '3px 3px 0 rgba(10,10,10,0.06)'
              }}
            >
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', fontWeight: 900, color: '#111111', lineHeight: 1.2 }}>
                {hierarchy.state}
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 600, color: '#525252', marginTop: '5px' }}>
                {`${hierarchy.zpCount} Zilla Parishads`}
              </div>
            </div>
          </div>

          {/* COLUMN 2 — SCROLLABLE ZILLA PARISHAD RAIL (SINGLE-BRANCH EXPANSION) */}
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '6px', paddingLeft: '2px' }}>
              Zilla Parishad
            </div>
            <div
              ref={zpRailRef}
              onScroll={recomputePaths}
              className="hide-scroll"
              style={{
                maxHeight: '450px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                padding: '2px'
              }}
            >
            {hierarchy.zps.map((zp) => {
              const isAct = activeZp?.lgdCode === zp.lgdCode;
              return (
                <button
                  key={zp.lgdCode}
                  ref={(el) => {
                    if (el) zpNodeRefs.current.set(zp.lgdCode, el);
                    else zpNodeRefs.current.delete(zp.lgdCode);
                  }}
                  type="button"
                  onClick={() => {
                    setActiveZpCode(zp.lgdCode);
                    setHighlightedBlockCode(null);
                  }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                    padding: '9px 13px',
                    border: '1px solid #111111',
                    borderColor: isAct ? '#111111' : '#D4D4CE',
                    backgroundColor: isAct ? '#111111' : '#FFFFFF',
                    color: isAct ? '#FFFFFF' : '#111111',
                    cursor: 'pointer',
                    textAlign: 'left',
                    flexShrink: 0
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontWeight: isAct ? 700 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {zp.name}
                  </span>
                  {zp.blockCount > 0 && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', opacity: isAct ? 0.85 : 0.65, flexShrink: 0 }}>
                      {zp.blockCount}
                    </span>
                  )}
                </button>
              );
            })}
            </div>
          </div>

          {/* COLUMN 3 — BLOCK / PANCHAYAT SAMITI NODES (STOPS HERE; CLICK OPENS GP DRAWER) */}
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '6px', paddingLeft: '2px' }}>
              Block Parishad
            </div>
            <div style={{ maxHeight: '450px', overflowY: 'auto', padding: '2px' }} className="hide-scroll">
            {activeZp && activeZp.blocks?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxWidth: '280px' }}>
                {activeZp.blocks.map((blk) => {
                  const isHi = highlightedBlockCode === blk.lgdCode;
                  return (
                    <button
                      key={blk.lgdCode}
                      ref={(el) => {
                        if (el) blockNodeRefs.current.set(blk.lgdCode, el);
                        else blockNodeRefs.current.delete(blk.lgdCode);
                      }}
                      type="button"
                      onClick={() => setDrawerBlock({ ...blk, zpName: activeZp.name, state: hierarchy.state })}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        width: '100%',
                        padding: '8px 12px',
                        border: isHi ? '1.5px solid #111111' : '1px solid #D4D4CE',
                        backgroundColor: isHi ? '#ECEAE3' : '#FFFFFF',
                        color: '#111111',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: '12.5px', fontWeight: isHi ? 700 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {blk.name}
                      </span>
                      {typeof blk.gramPanchayatCount === 'number' && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: '#6B6B6B', flexShrink: 0 }}>
                          {`${blk.gramPanchayatCount} GP`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{
                maxWidth: '260px',
                padding: '12px 14px',
                border: '1px dashed #C8C6BE',
                backgroundColor: '#FFFFFF',
                fontFamily: 'var(--font-mono)',
                fontSize: '10.5px',
                color: '#6B6B6B'
              }}>
                Block roster syncing from LGD
              </div>
            )}
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT FLOATING PAN/ZOOM CONTROL BAR */}
        <div style={{
          position: 'absolute',
          right: '16px',
          bottom: '14px',
          zIndex: 10,
          display: 'inline-flex',
          border: '1px solid #111111',
          backgroundColor: '#FFFFFF'
        }}>
          <button type="button" onClick={() => panStep(60)} aria-label="Pan left" style={ctrlBtnStyle}>
            <ChevronLeft size={14} />
          </button>
          <button type="button" onClick={() => panStep(-60)} aria-label="Pan right" style={ctrlBtnStyle}>
            <ChevronRight size={14} />
          </button>
          <button type="button" onClick={() => zoomStep(1 / 1.15)} aria-label="Zoom out" style={ctrlBtnStyle}>
            −
          </button>
          <button type="button" onClick={() => zoomStep(1.15)} aria-label="Zoom in" style={ctrlBtnStyle}>
            +
          </button>
          <button type="button" onClick={resetView} style={{ ...ctrlBtnStyle, borderRight: 'none', fontSize: '10.5px', padding: '0 10px' }}>
            Reset
          </button>
        </div>
      </div>

      {/* 3. MOBILE 3-STEP DRILL-DOWN (< 768px) */}
      <div className="zp-mobile-only" style={{ padding: '14px 16px 24px' }}>
        {/* Breadcrumb step switch */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '12px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase' }}>
          <button type="button" onClick={() => setMobileStep('state')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: mobileStep === 'state' ? '#111111' : '#6B6B6B', textDecoration: mobileStep === 'state' ? 'underline' : 'none' }}>
            State
          </button>
          <span>/</span>
          <button type="button" onClick={() => setMobileStep('zp')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: mobileStep === 'zp' ? '#111111' : '#6B6B6B', textDecoration: mobileStep === 'zp' ? 'underline' : 'none' }}>
            {`${selectedState} ZPs`}
          </button>
          {activeZp && mobileStep === 'blocks' && (
            <>
              <span>/</span>
              <span style={{ color: '#111111' }}>{activeZp.name}</span>
            </>
          )}
        </div>

        {mobileStep === 'state' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {statesList.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => { handleStateChange(st); setMobileStep('zp'); }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '11px 13px',
                  border: st === selectedState ? '1.5px solid #111111' : '1px solid #E5E5E5',
                  backgroundColor: st === selectedState ? '#111111' : '#FFFFFF',
                  color: st === selectedState ? '#FFFFFF' : '#111111',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <span>{st}</span>
                <span>→</span>
              </button>
            ))}
          </div>
        )}

        {mobileStep === 'zp' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {hierarchy.zps.map((zp) => (
              <button
                key={zp.lgdCode}
                type="button"
                onClick={() => { setActiveZpCode(zp.lgdCode); setMobileStep('blocks'); }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '11px 13px',
                  border: '1px solid #E5E5E5',
                  backgroundColor: '#FFFFFF',
                  color: '#111111',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <span>{zp.name}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: '#6B6B6B' }}>
                  {`${zp.blockCount} blocks →`}
                </span>
              </button>
            ))}
          </div>
        )}

        {mobileStep === 'blocks' && activeZp && (
          <div>
            <div style={{
              padding: '10px 12px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #111111',
              fontFamily: 'var(--font-mono)',
              fontSize: '10.5px',
              marginBottom: '12px'
            }}>
              <strong>{`${activeZp.name} ZP`}</strong>
              {` · ${activeZp.leadership?.role || 'Administrator'}: ${activeZp.leadership?.name || 'Pending'} · Cycle ${activeZp.cycle || '2026'}`}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {(activeZp.blocks || []).map((blk) => (
                <button
                  key={blk.lgdCode}
                  type="button"
                  onClick={() => setDrawerBlock({ ...blk, zpName: activeZp.name, state: hierarchy.state })}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '11px 13px',
                    border: '1px solid #E5E5E5',
                    backgroundColor: '#FFFFFF',
                    color: '#111111',
                    fontFamily: 'var(--font-sans)',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <span>{blk.name}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6B6B6B' }}>
                    {typeof blk.gramPanchayatCount === 'number' ? `${blk.gramPanchayatCount} GPs →` : 'View →'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4. GRAM PANCHAYATS SLIDE-OVER DRAWER (STOPS TREE AT 3 TIERS) */}
      {drawerBlock && (
        <div
          onClick={() => setDrawerBlock(null)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10,10,10,0.45)', zIndex: 320, display: 'flex', justifyContent: 'flex-end' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '380px',
              height: '100%',
              backgroundColor: '#FFFFFF',
              borderLeft: '2px solid #111111',
              padding: '22px 24px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '12px', borderBottom: '1px solid #E5E5E5' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: '#6B6B6B', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {`${drawerBlock.zpName} ZP · ${drawerBlock.state}`}
                </div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 900, color: '#111111', margin: '4px 0 0 0' }}>
                  {`${drawerBlock.name} Block`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerBlock(null)}
                aria-label="Close drawer"
                style={{ background: 'none', border: '1px solid #111111', width: '28px', height: '28px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontFamily: 'var(--font-mono)' }}>
              <div style={{ padding: '10px 12px', backgroundColor: '#FAFAF6', border: '1px solid #E5E5E5' }}>
                <div style={{ fontSize: '9.5px', color: '#6B6B6B' }}>LGD CODE</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#111111', marginTop: '2px' }}>{drawerBlock.lgdCode}</div>
              </div>
              <div style={{ padding: '10px 12px', backgroundColor: '#FAFAF6', border: '1px solid #E5E5E5' }}>
                <div style={{ fontSize: '9.5px', color: '#6B6B6B' }}>GRAM PANCHAYATS</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#111111', marginTop: '2px' }}>
                  {typeof drawerBlock.gramPanchayatCount === 'number' ? drawerBlock.gramPanchayatCount : '—'}
                </div>
              </div>
            </div>

            <div style={{ padding: '14px', border: '1px solid #E5E5E5', backgroundColor: '#FAFAF6', fontFamily: 'var(--font-editorial)', fontSize: '14px', color: '#3F3F3F', lineHeight: 1.55 }}>
              Individual Gram Panchayat rolls and Sarpanch directories for <strong>{drawerBlock.name}</strong> sync from Local Government Directory (LGD) and eGramSwaraj rosters.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
