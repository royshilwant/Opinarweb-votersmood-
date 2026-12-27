import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ELECTIONS_2027 } from '../data/elections2027';
import RedSentimentMeter from './RedSentimentMeter';

const STORAGE_KEY = 'opinar_2027_state_votes';

function ContenderPortrait({ contender, hasVotedState, isSelected, onVote }) {
  const initials = contender.name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="ec27-contender">
      <div className="ec27-portrait-frame">
        {contender.imageUrl ? (
          <img
            src={contender.imageUrl}
            alt={contender.name}
            className="ec27-portrait-img"
            loading="lazy"
          />
        ) : (
          <div className="ec27-portrait-placeholder" aria-hidden="true">
            <span className="ec27-placeholder-initials">{initials}</span>
            <span className="ec27-placeholder-caption">Photo Soon</span>
          </div>
        )}
      </div>

      <span className="ec27-contender-meta">
        {contender.role} · {contender.party}
      </span>
      <h3 className="ec27-contender-name">{contender.name}</h3>

      <button
        type="button"
        disabled={hasVotedState}
        onClick={onVote}
        className={`ec27-vote-btn ${
          isSelected
            ? 'is-selected'
            : hasVotedState
            ? 'is-locked'
            : ''
        }`}
        aria-pressed={isSelected || undefined}
      >
        {isSelected ? '✓ Vote Recorded' : hasVotedState ? 'Locked' : 'Vote'}
      </button>
    </div>
  );
}

function readParamMeters() {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const globalMeter = params.get('meter');
  const parsed = {};

  ELECTIONS_2027.forEach((item) => {
    const keys = [
      ...(item.urlParamAliases || []),
      `${item.id}_meter`
    ];
    let matchedValue = null;
    for (const k of keys) {
      const val = params.get(k);
      if (val !== null && val.trim() !== '' && !Number.isNaN(Number(val))) {
        matchedValue = Number(val);
        break;
      }
    }
    if (matchedValue !== null) {
      parsed[item.id] = matchedValue;
    } else if (globalMeter !== null && globalMeter.trim() !== '' && !Number.isNaN(Number(globalMeter))) {
      parsed[item.id] = Number(globalMeter);
    }
  });

  return parsed;
}

export default function ElectionCarousel2027({ meterOverride = null }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [votes, setVotes] = useState({});
  const [paramMeters, setParamMeters] = useState({});
  const [announcement, setAnnouncement] = useState('');

  const trackRef = useRef(null);
  const hasInteractedRef = useRef(false);
  const lastSettledRef = useRef(0);
  const pendingScrollTimerRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') setVotes(parsed);
      }
    } catch {
      // Ignore storage restrictions in private browsing
    }

    const syncParams = () => setParamMeters(readParamMeters());
    syncParams();
    window.addEventListener('popstate', syncParams);
    return () => window.removeEventListener('popstate', syncParams);
  }, []);

  const announceSlide = useCallback((idx) => {
    if (!hasInteractedRef.current) return;
    const target = ELECTIONS_2027[idx];
    if (target) {
      setAnnouncement(`Slide ${idx + 1} of ${ELECTIONS_2027.length}: ${target.state} Legislative Assembly`);
    }
  }, []);

  const scrollToSlide = useCallback((targetIdx) => {
    hasInteractedRef.current = true;
    const clampedIdx = ((targetIdx % ELECTIONS_2027.length) + ELECTIONS_2027.length) % ELECTIONS_2027.length;
    setActiveIndex(clampedIdx);
    announceSlide(clampedIdx);
    lastSettledRef.current = clampedIdx;

    const track = trackRef.current;
    if (!track) return;
    const targetChild = track.children[clampedIdx];
    if (!targetChild) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    track.scrollTo({
      left: targetChild.offsetLeft,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  }, [announceSlide]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const getNearestIndex = () => {
      const center = track.scrollLeft + track.clientWidth / 2;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < track.children.length; i += 1) {
        const child = track.children[i];
        const childCenter = child.offsetLeft + child.offsetWidth / 2;
        const dist = Math.abs(childCenter - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    const onScroll = () => {
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const nearest = getNearestIndex();
        setActiveIndex((prev) => (prev === nearest ? prev : nearest));
      });

      if (!('onscrollend' in window)) {
        clearTimeout(pendingScrollTimerRef.current);
        pendingScrollTimerRef.current = setTimeout(() => {
          const settled = getNearestIndex();
          if (settled !== lastSettledRef.current) {
            hasInteractedRef.current = true;
            lastSettledRef.current = settled;
            announceSlide(settled);
          }
        }, 120);
      }
    };

    const onScrollEnd = () => {
      const settled = getNearestIndex();
      if (settled !== lastSettledRef.current) {
        hasInteractedRef.current = true;
        lastSettledRef.current = settled;
        announceSlide(settled);
      }
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    if ('onscrollend' in window) {
      track.addEventListener('scrollend', onScrollEnd, { passive: true });
    }

    return () => {
      track.removeEventListener('scroll', onScroll);
      if ('onscrollend' in window) {
        track.removeEventListener('scrollend', onScrollEnd);
      }
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (pendingScrollTimerRef.current) clearTimeout(pendingScrollTimerRef.current);
    };
  }, [announceSlide]);

  const handleVote = (stateId, contenderId) => {
    if (votes[stateId]) return;
    const updated = { ...votes, [stateId]: contenderId };
    setVotes(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const current = ELECTIONS_2027[activeIndex] || ELECTIONS_2027[0];
  const hasVotedCurrentState = Boolean(votes[current.id]);

  return (
    <section
      id="live-2027"
      className="ec27-section"
      role="region"
      aria-roledescription="carousel"
      aria-label="2027 Assembly Elections Watch"
    >
      {/* Header Top Bar */}
      <div className="ec27-header">
        <div>
          <span className="ec27-kicker">
            2027 Assembly Watch · Interactive Poll
          </span>
          <h2 className="ec27-title">
            {current.state} Legislative Assembly
          </h2>
          <p className="ec27-meta">
            {current.assemblySeats} Seats · Window: {current.expectedWindow} · Term Ends: {current.termEnds}
          </p>
        </div>
      </div>

      {/* State Quick-Select Pills */}
      <nav className="ec27-pills hide-scroll" aria-label="Choose a 2027 state election">
        {ELECTIONS_2027.map((item, idx) => {
          const isActive = idx === activeIndex;
          const voted = Boolean(votes[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-current={isActive ? 'true' : undefined}
              className={`ec27-pill ${isActive ? 'is-active' : ''}`}
            >
              <span>{item.state}</span>
              {voted && <span className="ec27-pill-dot" aria-label="voted">✓</span>}
            </button>
          );
        })}
      </nav>

      {/* Scroll-Snap Track of All 5 States */}
      <div
        ref={trackRef}
        className="ec27-track hide-scroll"
        tabIndex={0}
        role="group"
        aria-label="State election slides"
      >
        {ELECTIONS_2027.map((election, idx) => {
          const votedContenderId = votes[election.id];
          const hasVotedState = Boolean(votedContenderId);
          const meterValue =
            meterOverride && typeof meterOverride === 'object' && meterOverride[election.id] !== undefined
              ? meterOverride[election.id]
              : paramMeters[election.id] !== undefined
              ? paramMeters[election.id]
              : election.defaultMeterValue;

          return (
            <div
              key={election.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${ELECTIONS_2027.length}: ${election.state}`}
              className="ec27-slide"
            >
              <div className="ec27-stage">
                <div className="ec27-slot-left">
                  <ContenderPortrait
                    contender={election.incumbent}
                    hasVotedState={hasVotedState}
                    isSelected={votedContenderId === election.incumbent.id}
                    onVote={() => handleVote(election.id, election.incumbent.id)}
                  />
                </div>

                <div className="ec27-slot-center">
                  <RedSentimentMeter
                    value={meterValue}
                    leftLabel={election.incumbent.party}
                    rightLabel={election.lop.party}
                  />
                </div>

                <div className="ec27-slot-right">
                  <ContenderPortrait
                    contender={election.lop}
                    hasVotedState={hasVotedState}
                    isSelected={votedContenderId === election.lop.id}
                    onVote={() => handleVote(election.id, election.lop.id)}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Screen-reader live status announcement */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* Footer Note */}
      <div className="ec27-footer">
        <span>Incumbent Govt: {current.incumbentGov}</span>
        <span>
          {hasVotedCurrentState
            ? 'Your ballot for this state has been recorded.'
            : 'One vote permitted per user per state.'}
        </span>
      </div>
    </section>
  );
}
