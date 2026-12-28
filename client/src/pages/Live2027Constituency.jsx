import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import Bell from 'lucide-react/dist/esm/icons/bell';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import { api } from '../api/client';
import { getPartyFlag, getVibrantPartyColor } from '../utils/party_utils';
import partySymbolsMap from '../data/party_symbols_map.json';
import ConstituencyHeaderMap from '../components/ConstituencyHeaderMap';

const VOTE_STORAGE_KEY = 'opinar_2027_constituency_votes';
const ALERT_STORAGE_KEY = 'opinar_2027_ticket_alerts';

const FULL_PARTY_NAMES = {
  BJP: 'Bharatiya Janata Party',
  SP: 'Samajwadi Party',
  BSP: 'Bahujan Samaj Party',
  INC: 'Indian National Congress',
  AAP: 'Aam Aadmi Party',
  AAAP: 'Aam Aadmi Party',
  RLD: 'Rashtriya Lok Dal',
  SBSP: 'Suheldev Bharatiya Samaj Party',
  'AD(S)': 'Apna Dal (Soneylal)',
  AIMIM: 'All India Majlis-e-Ittehadul Muslimeen',
  'ASP(KR)': 'Azad Samaj Party (Kanshi Ram)',
  NISHAD: 'NISHAD Party',
  SAD: 'Shiromani Akali Dal',
  'SAD(A)': 'Shiromani Akali Dal (Amritsar)',
  UKD: 'Uttarakhand Kranti Dal',
  NPP: "National People's Party",
  NPF: "Naga People's Front",
  KPA: "Kuki People's Alliance",
  'JD(U)': 'Janata Dal (United)',
  'LJP(RV)': 'Lok Janshakti Party (Ram Vilas)',
  'RPI(A)': 'Republican Party of India (Athawale)',
  MGP: 'Maharashtrawadi Gomantak Party',
  GFP: 'Goa Forward Party',
  RGP: 'Revolutionary Goans Party',
  AITC: 'All India Trinamool Congress',
  NCP: 'Nationalist Congress Party',
  SHS: 'Shiv Sena',
  CPI: 'Communist Party of India',
  CPM: 'Communist Party of India (Marxist)',
  IND: 'Independent'
};

function getFullPartyName(code) {
  const upper = String(code || '').toUpperCase();
  if (FULL_PARTY_NAMES[upper]) return FULL_PARTY_NAMES[upper];
  const mapEntry = partySymbolsMap?.[upper] || partySymbolsMap?.[code];
  if (mapEntry?.wikiTitle) return mapEntry.wikiTitle;
  return upper || 'Political Party';
}

function getInitials(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase() || '?';
}

function readAllVotes() {
  try {
    const raw = localStorage.getItem(VOTE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readSeatPoll(seatKey) {
  const all = readAllVotes();
  const entry = all[seatKey];
  if (!entry) return { myVote: null, counts: {} };
  if (typeof entry === 'string') {
    return { myVote: entry, counts: { [entry]: 1 } };
  }
  return {
    myVote: entry.myVote || null,
    counts: entry.counts && typeof entry.counts === 'object' ? entry.counts : {}
  };
}

function saveSeatVote(seatKey, party) {
  try {
    const all = readAllVotes();
    const prev = readSeatPoll(seatKey);
    if (prev.myVote) return prev;
    const nextCounts = { ...prev.counts, [party]: (prev.counts[party] || 0) + 1 };
    const next = { myVote: party, counts: nextCounts };
    all[seatKey] = next;
    localStorage.setItem(VOTE_STORAGE_KEY, JSON.stringify(all));
    return next;
  } catch {
    return { myVote: party, counts: { [party]: 1 } };
  }
}

function PartyLogo({ party, size = 48, border = false }) {
  const [failed, setFailed] = useState(false);
  const imgUrl = !failed ? getPartyFlag(party) : null;
  const color = getVibrantPartyColor(party);

  if (imgUrl) {
    return (
      <img
        src={imgUrl}
        alt={`${party} emblem`}
        className="party-symbol-img"
        onError={() => setFailed(true)}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          objectFit: 'contain',
          backgroundColor: '#FFFFFF',
          border: border ? '1px solid #E5E5E5' : 'none',
          padding: size >= 40 ? '6px' : '2px',
          display: 'block',
          flexShrink: 0
        }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        border: `1.5px solid ${color}`,
        color,
        fontFamily: 'var(--font-mono)',
        fontSize: `${Math.max(10, Math.round(size * 0.34))}px`,
        fontWeight: 900,
        flexShrink: 0
      }}
    >
      {String(party || '•').replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase()}
    </span>
  );
}

export default function Live2027Constituency({
  stateSlug,
  constituencySlug,
  onSelectNearby
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pollState, setPollState] = useState({ myVote: null, counts: {} });
  const [sharedMsg, setSharedMsg] = useState(false);
  const [alertSaved, setAlertSaved] = useState(false);
  const carouselRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSharedMsg(false);

    api.getLive2027Constituency(stateSlug, constituencySlug)
      .then((res) => {
        if (!active) return;
        setData(res);
        setPollState(res?.seatKey ? readSeatPoll(res.seatKey) : { myVote: null, counts: {} });
        try {
          const alerts = JSON.parse(localStorage.getItem(ALERT_STORAGE_KEY) || '{}');
          setAlertSaved(Boolean(res?.seatKey && alerts[res.seatKey]));
        } catch {
          setAlertSaved(false);
        }
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [stateSlug, constituencySlug]);

  const handleVote = (party) => {
    if (!data?.seatKey || pollState.myVote) return;
    setPollState(saveSeatVote(data.seatKey, party));
  };

  const handleSharePoll = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setSharedMsg(true);
      setTimeout(() => setSharedMsg(false), 2200);
    } catch {
      setSharedMsg(true);
      setTimeout(() => setSharedMsg(false), 2200);
    }
  };

  const handleTicketAlert = () => {
    if (!data?.seatKey) return;
    try {
      const alerts = JSON.parse(localStorage.getItem(ALERT_STORAGE_KEY) || '{}');
      alerts[data.seatKey] = true;
      localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(alerts));
    } catch {
      // ignore storage restrictions
    }
    setAlertSaved(true);
  };

  const scrollCarousel = (dir) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 460, behavior: 'smooth' });
  };

  const safeStateSlug = stateSlug || 'state';
  const safeConstSlug = constituencySlug || 'constituency';
  const stateName = data?.state || safeStateSlug.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || 'State';
  const seatName = data?.constituency || safeConstSlug.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || 'Constituency';

  const pageTitle = `${seatName} 2027 Election | The Opinar`;
  const pageDesc = `${seatName} (${stateName}) 2027 Assembly election candidates, opinion poll, and neighboring constituencies.`;

  const allRows = useMemo(
    () => [...(data?.majorPartyRows || []), ...(data?.extraDeclared || [])],
    [data]
  );

  const nearbySeats = useMemo(() => (Array.isArray(data?.nearbySeats) ? data.nearbySeats : []), [data]);
  const totalVotes = Object.values(pollState.counts || {}).reduce((s, v) => s + (Number(v) || 0), 0);

  // Order carousel so announced candidates appear first for instant scanability
  const orderedCards = useMemo(() => {
    const declared = allRows.filter((r) => r.candidateName && r.status !== 'pending');
    const pending = allRows.filter((r) => !r.candidateName || r.status === 'pending');
    return [...declared, ...pending];
  }, [allRows]);

  return (
    <div className="container page-main-container" style={{ padding: '24px 28px 64px', maxWidth: '1160px' }}>
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDesc} />
        <link rel="canonical" href={`https://www.opinar.in/live-2027/${safeStateSlug}/${safeConstSlug}`} />
      </Helmet>

      {loading ? (
        <div style={{ padding: '64px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-pewter)', letterSpacing: '0.08em' }}>
          LOADING CONSTITUENCY...
        </div>
      ) : !data ? (
        <div className="gazette-card" style={{ padding: '48px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-pewter)' }}>
          CONSTITUENCY NOT FOUND
        </div>
      ) : (
        <>
          {/* A. MASTHEAD HEADER DIV (FULL WIDTH, SPLIT LEFT / RIGHT WITH TIGHTLY ZOOMED SAFFRON MAP) */}
          <header
            className="broadsheet-page-header"
            style={{ padding: '20px 26px', marginBottom: '26px' }}
          >
            <div className="live27-masthead-split">
              <div style={{ minWidth: 0 }}>
                <div className="broadsheet-kicker" style={{ marginBottom: '8px' }}>
                  {`${data.state} · ${data.district && data.district !== 'Other' ? `${data.district} · ` : ''}${data.expectedWindow || 'MAR 2027'}`}
                </div>
                <h1 className="broadsheet-title" style={{ margin: 0 }}>
                  {data.constituency}
                </h1>
              </div>

              <ConstituencyHeaderMap
                stateName={data.state}
                constituencyName={data.constituency}
                districtName={data.district && data.district !== 'Other' ? data.district : ''}
              />
            </div>
          </header>

          {/* B. FULL-WIDTH INTERACTIVE OPINION POLL */}
          <section style={{ marginBottom: '34px' }}>
            <div className="broadsheet-section-header" style={{ marginBottom: '12px' }}>
              <h2 className="broadsheet-section-title">
                {`Who should represent ${data.constituency} in 2027?`}
              </h2>
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '11.5px',
                fontWeight: 700,
                color: 'var(--ink-slate)',
                letterSpacing: '0.03em'
              }}>
                {`${totalVotes.toLocaleString()} vote${totalVotes === 1 ? '' : 's'}`}
              </span>
            </div>

            <div className="gazette-card" style={{ padding: '14px 16px', borderTop: '3px solid #111111' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {allRows.map((row) => {
                  const isSelected = pollState.myVote === row.party;
                  const count = pollState.counts?.[row.party] || 0;
                  const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                  const pColor = getVibrantPartyColor(row.party);
                  const hasVoted = Boolean(pollState.myVote);
                  const fillWidth = hasVoted ? `${pct}%` : '100%';

                  return (
                    <button
                      key={`poll-${row.party}`}
                      type="button"
                      disabled={hasVoted}
                      onClick={() => handleVote(row.party)}
                      style={{
                        position: 'relative',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                        minHeight: '44px',
                        padding: '9px 14px',
                        borderTop: isSelected ? `1.5px solid ${pColor}` : '1px solid var(--rule-hairline)',
                        borderRight: isSelected ? `1.5px solid ${pColor}` : '1px solid var(--rule-hairline)',
                        borderBottom: isSelected ? `1.5px solid ${pColor}` : '1px solid var(--rule-hairline)',
                        borderLeft: `4px solid ${pColor}`,
                        backgroundColor: hasVoted ? '#FFFFFF' : '#FAFAF6',
                        cursor: hasVoted ? 'default' : 'pointer',
                        textAlign: 'left',
                        gap: '12px',
                        transition: 'background-color 140ms ease'
                      }}
                    >
                      {/* Animated bar fill */}
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: fillWidth,
                          backgroundColor: hasVoted ? `${pColor}22` : '#F2F0EA',
                          opacity: hasVoted ? 1 : 0.45,
                          transition: 'width 380ms ease'
                        }}
                      />

                      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <PartyLogo party={row.party} size={22} border />
                        <span style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '12px',
                          fontWeight: 800,
                          color: 'var(--ink-black)',
                          flexShrink: 0
                        }}>
                          {row.party}
                        </span>
                        <span style={{
                          fontFamily: 'var(--font-sans)',
                          fontSize: '12.5px',
                          fontWeight: isSelected ? 700 : 500,
                          color: row.candidateName ? 'var(--ink-black)' : 'var(--ink-slate)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {row.candidateName || getFullPartyName(row.party)}
                        </span>
                      </span>

                      <span style={{
                        position: 'relative',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: isSelected ? pColor : 'var(--ink-black)',
                        flexShrink: 0,
                        letterSpacing: '0.03em'
                      }}>
                        {hasVoted ? `${pct}% · ${count.toLocaleString()} vote${count === 1 ? '' : 's'}` : 'VOTE'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Poll Footer (Small Text Only) */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: '18px',
                paddingTop: '12px',
                marginTop: '10px',
                borderTop: '1px solid var(--rule-light)'
              }}>
                <button
                  type="button"
                  onClick={handleSharePoll}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: 'var(--ink-slate)'
                  }}
                >
                  <Share2 size={11} />
                  {sharedMsg ? 'Link copied' : 'Share this poll'}
                </button>
                <button
                  type="button"
                  onClick={handleTicketAlert}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: alertSaved ? 'var(--ink-black)' : 'var(--ink-slate)'
                  }}
                >
                  <Bell size={11} />
                  {alertSaved ? 'Alerts enabled' : 'Get ticket alerts'}
                </button>
              </div>
            </div>
          </section>

          {/* C. 2027 CANDIDATE WATCH — NETFLIX-STYLE HORIZONTAL CARD SHELF */}
          <section style={{ marginBottom: '34px' }}>
            <div className="broadsheet-section-header" style={{ marginBottom: '14px' }}>
              <h2 className="broadsheet-section-title">2027 Candidate Watch</h2>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Scroll candidates left"
                  style={{
                    width: '32px',
                    height: '32px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid #111111',
                    backgroundColor: '#FFFFFF',
                    color: '#111111',
                    cursor: 'pointer'
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Scroll candidates right"
                  style={{
                    width: '32px',
                    height: '32px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid #111111',
                    backgroundColor: '#FFFFFF',
                    color: '#111111',
                    cursor: 'pointer'
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div ref={carouselRef} className="live27-carousel-track">
              {orderedCards.map((row) => {
                const isDeclared = Boolean(row.candidateName) && row.status !== 'pending';
                const pColor = getVibrantPartyColor(row.party);
                const fullName = getFullPartyName(row.party);

                if (isDeclared) {
                  // State 2: Announced Candidate — Full-bleed portrait + pure party-color lower fade (NO black gradient!)
                  return (
                    <article
                      key={`card-${row.party}`}
                      className="live27-party-card"
                      style={{
                        backgroundColor: pColor,
                        border: `1px solid ${pColor}`,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end'
                      }}
                    >
                      {row.imageUrl ? (
                        <img
                          src={row.imageUrl}
                          alt={row.candidateName}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'top center'
                          }}
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'center',
                            paddingTop: '44px',
                            background: `linear-gradient(160deg, ${pColor}CC 0%, ${pColor} 100%)`
                          }}
                        >
                          <span style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: '76px',
                            fontWeight: 900,
                            color: 'rgba(255,255,255,0.22)',
                            lineHeight: 1,
                            letterSpacing: '-0.04em'
                          }}>
                            {getInitials(row.candidateName)}
                          </span>
                        </div>
                      )}

                      {/* Pure Party-Color Lower Third Gradient (Zero Black Shading) */}
                      <div
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: '62%',
                          background: `linear-gradient(to top, ${pColor} 0%, ${pColor}EB 46%, ${pColor}00 100%)`
                        }}
                      />

                      <div style={{ position: 'relative', zIndex: 1, padding: '16px 15px', color: '#FFFFFF' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '7px' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                            <PartyLogo party={row.party} size={22} />
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 800, color: '#FFFFFF', letterSpacing: '0.04em' }}>
                              {row.party}
                            </span>
                          </div>
                          {row.sourceUrl && (
                            <a
                              href={row.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Source for ${row.candidateName}`}
                              style={{ color: '#FFFFFF', opacity: 0.9, display: 'inline-flex' }}
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 800, lineHeight: 1.18, color: '#FFFFFF' }}>
                          {row.candidateName}
                        </div>
                        <div style={{ fontFamily: 'var(--font-sans)', fontSize: '11px', fontWeight: 600, color: 'rgba(255,255,255,0.9)', marginTop: '4px' }}>
                          {`${data.constituency} · 2027 Candidate`}
                        </div>
                      </div>
                    </article>
                  );
                }

                // State 1: Ticket Pending — Minimal light neutral card (#FAFAF6) + thin top accent border
                return (
                  <article
                    key={`card-${row.party}`}
                    className="live27-party-card"
                    style={{
                      backgroundColor: '#FAFAF6',
                      borderTop: `3px solid ${pColor}`,
                      borderRight: '1px solid #E5E5E5',
                      borderBottom: '1px solid #E5E5E5',
                      borderLeft: '1px solid #E5E5E5',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      padding: '22px 16px',
                      gap: '12px'
                    }}
                  >
                    <PartyLogo party={row.party} size={58} border />
                    <div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '15px', fontWeight: 800, color: 'var(--ink-black)', letterSpacing: '0.04em' }}>
                        {row.party}
                      </div>
                      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--ink-slate)', lineHeight: 1.35, marginTop: '4px', maxWidth: '176px' }}>
                        {fullName}
                      </div>
                    </div>
                    <span style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      color: 'var(--ink-pewter)',
                      textTransform: 'uppercase',
                      marginTop: '6px'
                    }}>
                      Ticket Pending
                    </span>
                  </article>
                );
              })}
            </div>
          </section>

          {/* D. MORE CONSTITUENCIES IN [DISTRICT] */}
          {nearbySeats.length > 0 && (
            <section>
              <div className="broadsheet-section-header" style={{ marginBottom: '14px' }}>
                <h2 className="broadsheet-section-title">
                  {data.district && data.district !== 'Other'
                    ? `More Constituencies in ${data.district}`
                    : 'More Constituencies'}
                </h2>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
                {nearbySeats.map((ns) => {
                  const nsColor = getVibrantPartyColor(ns.lastCycleParty || 'IND');
                  return (
                    <button
                      key={ns.constituencySlug}
                      type="button"
                      onClick={() => onSelectNearby && onSelectNearby(safeStateSlug, ns.constituencySlug)}
                      className="gazette-card"
                      style={{
                        padding: '13px 16px',
                        borderLeft: `3px solid ${nsColor}`,
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <span style={{ fontFamily: 'var(--font-serif)', fontSize: '15.5px', fontWeight: 800, color: 'var(--ink-black)' }}>
                        {ns.constituency}
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-slate)', flexShrink: 0 }}>
                        {ns.declaredCount > 0 ? `${ns.declaredCount} listed` : '→'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
