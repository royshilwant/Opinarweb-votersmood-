import React from 'react';

export default function RedSentimentMeter({
  value = 0,
  leftLabel = 'Incumbent',
  rightLabel = 'Opposition'
}) {
  const numericValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const clamped = Math.max(-100, Math.min(100, numericValue));
  const angle = (clamped / 100) * 85;

  const statusText =
    clamped < -5
      ? `Leans ${leftLabel}`
      : clamped > 5
      ? `Leans ${rightLabel}`
      : 'Neutral';

  return (
    <div
      className="red-meter"
      role="img"
      aria-label={`Sentiment pulse meter: ${statusText} (${clamped})`}
    >
      <svg
        viewBox="0 0 200 116"
        className="red-meter-svg"
        aria-hidden="true"
      >
        {/* Clean Light Grey Background Track Arc */}
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="#E5E5E5"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* Calibration Ticks */}
        <line x1="20" y1="100" x2="32" y2="100" stroke="#A3A3A3" strokeWidth="1.5" />
        <line x1="43.4" y1="43.4" x2="51.9" y2="51.9" stroke="#A3A3A3" strokeWidth="1.5" />
        <line x1="100" y1="12" x2="100" y2="27" stroke="#111111" strokeWidth="2" />
        <line x1="156.6" y1="43.4" x2="148.1" y2="51.9" stroke="#A3A3A3" strokeWidth="1.5" />
        <line x1="180" y1="100" x2="168" y2="100" stroke="#A3A3A3" strokeWidth="1.5" />

        {/* Animated Crimson Needle */}
        <g
          className="red-meter-needle"
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: '100px 100px'
          }}
        >
          <polygon points="96,100 104,100 100,23" fill="#DC2626" />
          <circle cx="100" cy="100" r="8.5" fill="#111111" />
          <circle cx="100" cy="100" r="3.5" fill="#DC2626" />
        </g>
      </svg>

      {/* Meter Axis Labels */}
      <div className="red-meter-labels">
        <span className={clamped < -5 ? 'is-leaning' : ''}>{leftLabel}</span>
        <span className="red-meter-pulse">Pulse</span>
        <span className={clamped > 5 ? 'is-leaning' : ''}>{rightLabel}</span>
      </div>
    </div>
  );
}
