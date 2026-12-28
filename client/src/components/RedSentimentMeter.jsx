import React from 'react';

export default function RedSentimentMeter({
  value = 0,
  leftLabel = 'Incumbent',
  rightLabel = 'Opposition',
  onVoteLeft = null,
  onVoteRight = null,
  selectedSide = null,
  showPercentages = false,
  leftPct = null,
  rightPct = null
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

        {/* Minimal post-vote percentage reference marks inside meter arc */}
        {showPercentages && typeof leftPct === 'number' && typeof rightPct === 'number' && (
          <>
            <text
              x="26"
              y="114"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize="10.5"
              fontWeight="700"
              fill={selectedSide === 'left' ? '#DC2626' : '#525252'}
            >
              {`${leftPct}%`}
            </text>
            <text
              x="174"
              y="114"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize="10.5"
              fontWeight="700"
              fill={selectedSide === 'right' ? '#DC2626' : '#525252'}
            >
              {`${rightPct}%`}
            </text>
          </>
        )}
      </svg>

      {/* Meter Axis Labels */}
      <div className="red-meter-labels">
        {onVoteLeft ? (
          <button
            type="button"
            onClick={onVoteLeft}
            className={clamped < -5 || selectedSide === 'left' ? 'is-leaning' : ''}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: selectedSide ? 'default' : 'pointer',
              font: 'inherit',
              letterSpacing: 'inherit',
              textTransform: 'inherit',
              color: selectedSide === 'left' ? '#DC2626' : 'inherit'
            }}
          >
            {leftLabel}
          </button>
        ) : (
          <span className={clamped < -5 ? 'is-leaning' : ''}>{leftLabel}</span>
        )}
        <span className="red-meter-pulse">Pulse</span>
        {onVoteRight ? (
          <button
            type="button"
            onClick={onVoteRight}
            className={clamped > 5 || selectedSide === 'right' ? 'is-leaning' : ''}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: selectedSide ? 'default' : 'pointer',
              font: 'inherit',
              letterSpacing: 'inherit',
              textTransform: 'inherit',
              color: selectedSide === 'right' ? '#DC2626' : 'inherit'
            }}
          >
            {rightLabel}
          </button>
        ) : (
          <span className={clamped > 5 ? 'is-leaning' : ''}>{rightLabel}</span>
        )}
      </div>
    </div>
  );
}
