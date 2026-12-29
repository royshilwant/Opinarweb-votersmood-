import React, { useEffect, useRef, useState } from 'react';

const norm = (s) => {
  const clean = String(s || '')
    .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
  if (clean === 'uttarkhand' || clean === 'uttaranchal') return 'uttarakhand';
  return clean;
};

let cachedAcGeo = null;
let acGeoPromise = null;

const acStateCache = new Map();
const acStatePromises = new Map();

function loadStateAssemblyGeo(stateNorm) {
  if (!stateNorm) return Promise.resolve(null);
  if (acStateCache.has(stateNorm)) return Promise.resolve(acStateCache.get(stateNorm));
  if (acStatePromises.has(stateNorm)) return acStatePromises.get(stateNorm);

  const p = fetch(`/maps/ac/${stateNorm}.geojson`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((slice) => {
      if (slice?.features?.length) {
        acStateCache.set(stateNorm, slice);
        return slice;
      }
      return loadAssemblyGeo();
    });

  acStatePromises.set(stateNorm, p);
  return p;
}

function loadAssemblyGeo() {
  if (cachedAcGeo) return Promise.resolve(cachedAcGeo);
  if (!acGeoPromise) {
    acGeoPromise = fetch('/maps/india_assembly.geojson')
      .then((r) => r.json())
      .then((d) => {
        cachedAcGeo = d;
        return d;
      })
      .catch(() => null);
  }
  return acGeoPromise;
}

function getBounds(features) {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  const scan = (pts) => {
    for (const [lon, lat] of pts || []) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  };

  for (const f of features) {
    const g = f?.geometry;
    if (g?.type === 'Polygon') g.coordinates.forEach(scan);
    if (g?.type === 'MultiPolygon') g.coordinates.forEach((poly) => poly.forEach(scan));
  }

  return { minLon, maxLon, minLat, maxLat };
}

function makeProjector(bounds, W, H, padRatio = 0.16) {
  let { minLon, maxLon, minLat, maxLat } = bounds;
  if (!Number.isFinite(minLon)) {
    minLon = 77; maxLon = 85; minLat = 24; maxLat = 31;
  }
  const pLon = (maxLon - minLon) * padRatio || 0.08;
  const pLat = (maxLat - minLat) * padRatio || 0.08;
  minLon -= pLon; maxLon += pLon;
  minLat -= pLat; maxLat += pLat;
  const scale = Math.min(W / (maxLon - minLon), H / (maxLat - minLat));
  const offX = (W - (maxLon - minLon) * scale) / 2;
  const offY = (H - (maxLat - minLat) * scale) / 2;
  return ([lon, lat]) => [
    Number((offX + (lon - minLon) * scale).toFixed(1)),
    Number((offY + (maxLat - lat) * scale).toFixed(1))
  ];
}

function geomToPath(geom, proj) {
  if (!geom) return '';
  const ring = (pts) => pts.map((p, i) => {
    const [x, y] = proj(p);
    return `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }).join('') + 'Z';
  if (geom.type === 'Polygon') return (geom.coordinates || []).map(ring).join(' ');
  if (geom.type === 'MultiPolygon') return (geom.coordinates || []).map((poly) => (poly || []).map(ring).join(' ')).join(' ');
  return '';
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 6;
const W = 210;
const H = 128;

export default function ConstituencyHeaderMap({ stateName = '', constituencyName = '', districtName = '' }) {
  const [paths, setPaths] = useState([]);
  const [targetPath, setTargetPath] = useState('');
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const containerRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0 });

  useEffect(() => {
    setView({ zoom: 1, panX: 0, panY: 0 });
  }, [stateName, constituencyName, districtName]);

  useEffect(() => {
    let active = true;
    const stTarget = norm(stateName);
    const seatTarget = norm(constituencyName);
    const distTarget = norm(districtName);

    loadStateAssemblyGeo(stTarget).then((geo) => {
      if (!active || !geo?.features?.length) return;
      const stFeats = geo.features.filter(
        (f) => norm(f.properties?.state || f.properties?.ST_NAME) === stTarget
      );
      if (!stFeats.length) return;

      const found =
        stFeats.find((f) => norm(f.properties?.ac || f.properties?.AC_NAME || f.properties?.name) === seatTarget) ||
        stFeats.find((f) => norm(f.properties?.ac || f.properties?.AC_NAME || f.properties?.name).includes(seatTarget));

      if (!found) {
        const proj = makeProjector(getBounds(stFeats), W, H, 0.08);
        setPaths(stFeats.map((f, i) => ({ id: i, d: geomToPath(f.geometry, proj), sameDist: false })));
        setTargetPath('');
        return;
      }

      const seatBounds = getBounds([found]);
      const spanLon = Math.max(seatBounds.maxLon - seatBounds.minLon, 0.16);
      const spanLat = Math.max(seatBounds.maxLat - seatBounds.minLat, 0.12);
      const zoomBox = {
        minLon: seatBounds.minLon - spanLon * 1.15,
        maxLon: seatBounds.maxLon + spanLon * 1.15,
        minLat: seatBounds.minLat - spanLat * 1.0,
        maxLat: seatBounds.maxLat + spanLat * 1.0
      };

      const distMatch = distTarget && distTarget !== 'other' ? distTarget : norm(found.properties?.dist);
      const sameDistFeats = distMatch
        ? stFeats.filter((f) => norm(f.properties?.dist) === distMatch)
        : [];
      const focusBounds = sameDistFeats.length >= 2
        ? getBounds([...sameDistFeats, found])
        : zoomBox;

      const proj = makeProjector(focusBounds, W, H, 0.18);
      // Render all state features so zooming out reveals neighboring districts cleanly
      setPaths(
        stFeats.map((f, i) => ({
          id: i,
          d: geomToPath(f.geometry, proj),
          sameDist: Boolean(distMatch && norm(f.properties?.dist) === distMatch)
        }))
      );
      setTargetPath(geomToPath(found.geometry, proj));
    });

    return () => { active = false; };
  }, [stateName, constituencyName, districtName]);

  const applyZoom = (nextZoomRaw, focalX = W / 2, focalY = H / 2) => {
    setView((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(3))));
      if (nextZoom === prev.zoom) return prev;
      const ratio = nextZoom / prev.zoom;
      // Keep focal point anchored under cursor / center during zoom
      const nextPanX = focalX - (focalX - prev.panX) * ratio;
      const nextPanY = focalY - (focalY - prev.panY) * ratio;
      return { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
    });
  };

  // Non-passive wheel listener so mouse scroll & trackpad pinch zoom the map instead of scrolling the page
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const fx = ((e.clientX - rect.left) / rect.width) * W;
      const fy = ((e.clientY - rect.top) / rect.height) * H;
      // Trackpad pinch sets ctrlKey; regular scroll wheel zooms smoothly too
      const factor = e.ctrlKey
        ? Math.exp(-e.deltaY * 0.012)
        : (e.deltaY < 0 ? 1.18 : 1 / 1.18);

      setView((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
        if (nextZoom === prev.zoom) return prev;
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          panX: fx - (fx - prev.panX) * ratio,
          panY: fy - (fy - prev.panY) * ratio
        };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [paths.length]);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: view.panX,
      startPanY: view.panY
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * W;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * H;
    setView((prev) => ({
      ...prev,
      panX: dragRef.current.startPanX + dx,
      panY: dragRef.current.startPanY + dy
    }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const btnStyle = {
    width: '20px',
    height: '20px',
    padding: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    border: '1px solid #111111',
    color: '#111111',
    fontFamily: 'var(--font-mono)',
    fontSize: '13px',
    fontWeight: 700,
    lineHeight: 1,
    cursor: 'pointer'
  };

  if (!paths.length && !targetPath) return null;

  return (
    <div
      ref={containerRef}
      className="live27-header-map"
      aria-label={`${constituencyName} map`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      style={{
        position: 'relative',
        width: '210px',
        height: '128px',
        backgroundColor: '#F4F3EE',
        border: '1px solid #D6D3CD',
        overflow: 'hidden',
        flexShrink: 0,
        cursor: dragRef.current.active ? 'grabbing' : 'grab',
        touchAction: 'none',
        userSelect: 'none'
      }}
    >
      {/* Small + / - Zoom Controls at Top */}
      <div
        style={{
          position: 'absolute',
          top: '6px',
          right: '6px',
          zIndex: 2,
          display: 'flex',
          gap: '3px'
        }}
      >
        <button
          type="button"
          onClick={() => applyZoom(view.zoom * 1.3)}
          disabled={view.zoom >= MAX_ZOOM}
          aria-label="Zoom in map"
          title="Zoom in"
          style={{ ...btnStyle, opacity: view.zoom >= MAX_ZOOM ? 0.45 : 1 }}
        >
          +
        </button>
        <button
          type="button"
          onClick={() => applyZoom(view.zoom / 1.3)}
          disabled={view.zoom <= MIN_ZOOM}
          aria-label="Zoom out map"
          title="Zoom out"
          style={{ ...btnStyle, opacity: view.zoom <= MIN_ZOOM ? 0.45 : 1 }}
        >
          −
        </button>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <g transform={`translate(${view.panX}, ${view.panY}) scale(${view.zoom})`}>
          {paths.map((p) => (
            <path
              key={p.id}
              d={p.d}
              fill={p.sameDist ? '#E7E4DC' : '#EFECE5'}
              stroke="#FFFFFF"
              strokeWidth={0.9 / Math.max(0.6, Math.sqrt(view.zoom))}
            />
          ))}
          {targetPath && (
            <path
              d={targetPath}
              fill="#FF671F"
              stroke="#FFFFFF"
              strokeWidth={1.2 / Math.max(0.6, Math.sqrt(view.zoom))}
            />
          )}
        </g>
      </svg>
    </div>
  );
}
