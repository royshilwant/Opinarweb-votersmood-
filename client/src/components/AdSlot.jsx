import React, { useEffect, useRef } from 'react';

/**
 * Reusable Google AdSense responsive display slot (SPA-safe).
 * Reserves vertical space to prevent CLS (Cumulative Layout Shift).
 * Usage after AdSense approval: <AdSlot slot="1234567890" />
 */
export default function AdSlot({ slot, format = 'auto', fullWidthResponsive = true, minHeight = 90, style = {} }) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!slot || pushedRef.current) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {}
  }, [slot]);

  if (!slot) return null;

  return (
    <div
      style={{
        width: '100%',
        minHeight: `${minHeight}px`,
        margin: '18px 0',
        textAlign: 'center',
        overflow: 'hidden',
        ...style
      }}
    >
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94A3B8', letterSpacing: '0.08em', marginBottom: '4px', textTransform: 'uppercase' }}>
        Advertisement
      </div>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client="ca-pub-8545747458508595"
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive={fullWidthResponsive ? 'true' : 'false'}
      />
    </div>
  );
}
