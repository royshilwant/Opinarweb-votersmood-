import React from 'react';

export default function CommunityPollsSection() {
  return (
    <section style={{ marginTop: '28px' }}>
      <div className="broadsheet-section-header">
        <h3 className="broadsheet-section-title">Community Polls</h3>
      </div>
      <div
        className="gazette-card"
        style={{
          padding: '28px 24px',
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: '12px',
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--ink-pewter)'
        }}
      >
        In progress
      </div>
    </section>
  );
}
