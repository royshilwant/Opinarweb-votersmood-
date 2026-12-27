import { Helmet } from 'react-helmet-async';
import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import ElectionCarousel2027 from '../components/ElectionCarousel2027';
import PostComposer from '../components/PostComposer';
import PostCard from '../components/PostCard';
import OfficialElectionPoll from '../components/OfficialElectionPoll';
import { CardSkeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';

const navigateClient = (path) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

export default function Home({ openRegisterModal }) {
  const [posts, setPosts] = useState([]);
  const [featuredLeaders, setFeaturedLeaders] = useState([]);
  const [spotlightPoll, setSpotlightPoll] = useState(null);
  const [recentInsights, setRecentInsights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadData = (showLoading = false) => {
      if (showLoading) setLoading(true);
      Promise.all([
        api.getPosts().catch(() => []),
        api.getLeaderPulseLeaderboard({ limit: 5 }).catch(() => ({ leaders: [] })),
        api.getOfficialElections({ category: 'all' }).catch(() => []),
        api.getInsights().catch(() => [])
      ]).then(([postsData, leadersData, pollsData, insightsData]) => {
        if (!isMounted) return;
        const postsList = Array.isArray(postsData) ? postsData : (postsData?.posts || []);
        setPosts(postsList);

        const lbList = Array.isArray(leadersData) ? leadersData : (leadersData?.leaders || []);
        setFeaturedLeaders(lbList.slice(0, 5));

        const pollsList = Array.isArray(pollsData) ? pollsData : (pollsData?.elections || []);
        setSpotlightPoll(pollsList[0] || null);

        const insList = Array.isArray(insightsData) ? insightsData : (insightsData?.insights || []);
        setRecentInsights(insList.slice(0, 3));

        setLoading(false);
      }).catch(() => {
        if (isMounted) setLoading(false);
      });
    };

    loadData(true);
    const intervalId = setInterval(() => loadData(false), 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  const handlePostCreated = (newPost) => {
    setPosts((prev) => [newPost, ...(Array.isArray(prev) ? prev : [])]);
    setComposerOpen(false);
  };

  const handleSelectLeader = (leaderIdOrSlug) => {
    const cleanSlug = String(leaderIdOrSlug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    navigateClient(`/directory/${cleanSlug}`);
  };

  const safePosts = Array.isArray(posts) ? posts : [];
  const safeFeaturedLeaders = Array.isArray(featuredLeaders) ? featuredLeaders : [];

  const getTrending = (arr) => {
    const counts = {};
    arr.forEach((item) => {
      if (item && item.trim()) {
        const val = item.trim().toUpperCase();
        counts[val] = (counts[val] || 0) + 1;
      }
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  };

  const trendingIssues = getTrending(safePosts.map((p) => p.questionCategory).filter(Boolean));
  const trendingElections = getTrending(safePosts.map((p) => p.topicTag).filter(Boolean));

  return (
    <div className="container front-page">
      <Helmet>
        <title>The Opinar Gazette | India Civic Pulse, 2027 Assembly Watch &amp; Electoral Chronicle</title>
        <meta name="description" content="Explore India's Civic Pulse: vote in the 2027 Assembly Elections Watch, inspect constituency returns (1952–2026), rate leaders, and join public debate on The Opinar Gazette." />
        <meta name="keywords" content="Opinar, 2027 assembly elections, UP election 2027, Punjab election 2027, Indian politics, Lok Sabha elections, civic intelligence, public voice" />
        <link rel="canonical" href="https://www.opinar.in/" />

        <meta property="og:title" content="The Opinar Gazette | India Civic Pulse & Political Intelligence" />
        <meta property="og:description" content="2027 Assembly Watch, live sentiment polls, and verified election archives across Indian states." />
        <meta property="og:url" content="https://www.opinar.in/" />
        <meta property="og:type" content="website" />

        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "name": "The Opinar Gazette",
                "url": "https://www.opinar.in/",
                "potentialAction": {
                  "@type": "SearchAction",
                  "target": "https://www.opinar.in/directory?search={search_term_string}",
                  "query-input": "required name=search_term_string"
                }
              },
              {
                "@type": "Organization",
                "name": "Opinar",
                "url": "https://www.opinar.in/",
                "logo": "https://www.opinar.in/opinar_logo_vector.svg",
                "sameAs": []
              }
            ]
          })}
        </script>
      </Helmet>

      {/* 1. 2027 ASSEMBLY ELECTIONS WATCH CAROUSEL */}
      <ElectionCarousel2027 />

      {/* 3. PUBLIC SENTIMENT & REPRESENTATIVE STANDINGS */}
      <section className="front-section">
        <div className="front-section-head">
          <h2 className="front-section-title">Public Sentiment &amp; Standings</h2>
          <button
            type="button"
            onClick={() => navigateClient('/polls')}
            className="front-section-action"
          >
            All Ballots →
          </button>
        </div>

        <div className="front-pulse-grid">
          <div className="front-poll-surface">
            {spotlightPoll ? (
              <OfficialElectionPoll election={spotlightPoll} openRegisterModal={openRegisterModal} />
            ) : (
              <div style={{ padding: '20px 0', textAlign: 'center' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Public Ballot Box
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 700, marginBottom: '8px' }}>
                  Citizen Sentiment Surveys Open
                </div>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '14.5px', color: 'var(--ink-slate)', maxWidth: '420px', margin: '0 auto 20px' }}>
                  Cast your anonymous ballot on national and state electoral moods or evaluate sitting representatives.
                </p>
                <button type="button" onClick={() => navigateClient('/polls')} className="btn-primary" style={{ minHeight: '42px' }}>
                  Open Public Ballots
                </button>
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '12px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-black)' }}>
                Representative Standings
              </span>
              <button
                type="button"
                onClick={() => navigateClient('/polls?view=leaderboard')}
                className="front-section-action"
                style={{ padding: 0, minHeight: 'auto', fontSize: '10.5px' }}
              >
                Full Ledger →
              </button>
            </div>

            <div className="front-standings-list">
              {safeFeaturedLeaders.length === 0 ? (
                <div style={{ padding: '24px 20px', fontFamily: 'var(--font-sans)', fontSize: '14px', color: 'var(--ink-slate)' }}>
                  Compiling representative approval returns…
                </div>
              ) : (
                safeFeaturedLeaders.map((leader, idx) => {
                  const ratings = leader.pulse?.totalRatings || 0;
                  const pct = leader.pulse?.approvalPct || 0;
                  return (
                    <button
                      key={leader.id}
                      type="button"
                      onClick={() => handleSelectLeader(leader.id)}
                      className="front-standing-row"
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--ink-slate)', minWidth: '22px' }}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '16px', color: 'var(--ink-black)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {leader.name}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                            {leader.party} · {leader.constituency}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: ratings > 0 ? 'var(--ink-black)' : 'var(--accent-crimson)',
                          whiteSpace: 'nowrap',
                          flexShrink: 0
                        }}
                      >
                        {ratings > 0 ? `${pct}%` : 'Rate →'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. LATEST EDITORIAL DISPATCHES */}
      {recentInsights.length > 0 && (
        <section className="front-section">
          <div className="front-section-head">
            <h2 className="front-section-title">Latest Editorial Dispatches</h2>
            <button
              type="button"
              onClick={() => navigateClient('/insights')}
              className="front-section-action"
            >
              Read Full Edition →
            </button>
          </div>

          <div className="front-dispatches-grid hide-scroll">
            {recentInsights.map((ins, idx) => (
              <article
                key={ins.id || ins.slug || idx}
                role="link"
                tabIndex={0}
                onClick={() => navigateClient(ins.slug ? `/insights/${ins.slug}` : '/insights')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigateClient(ins.slug ? `/insights/${ins.slug}` : '/insights');
                  }
                }}
                className="front-dispatch-card"
              >
                <div>
                  <div className="front-dispatch-kicker">
                    0{idx + 1} · {(ins.category || 'Brief').toUpperCase()} · {(ins.timeAgo || 'Recent').toUpperCase()}
                  </div>
                  <h3 className="front-dispatch-title">{ins.title}</h3>
                  <p className="front-dispatch-excerpt">
                    {ins.subtitle || (Array.isArray(ins.paragraphs) ? `${ins.paragraphs[0]?.slice(0, 125)}…` : '')}
                  </p>
                </div>
                <div className="front-dispatch-cta">Read Dispatch →</div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 5. LETTERS TO THE GAZETTE */}
      <section className="front-section">
        <div className="front-section-head">
          <div>
            <h2 className="front-section-title">Letters to the Gazette</h2>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-slate)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {safePosts.length} Filed
          </span>
        </div>

        <div className="front-letters-grid">
          <div>
            {/* Collapsible Composer */}
            <button
              type="button"
              onClick={() => setComposerOpen((prev) => !prev)}
              aria-expanded={composerOpen}
              className="front-composer-toggle"
            >
              <span>{composerOpen ? 'Close Correspondence Desk' : 'Write a Letter to the Gazette'}</span>
              <span>{composerOpen ? '−' : '+'}</span>
            </button>

            {composerOpen && (
              <div style={{ marginBottom: '24px' }}>
                <PostComposer onPostCreated={handlePostCreated} openRegisterModal={openRegisterModal} />
              </div>
            )}

            {loading ? (
              <div>
                <CardSkeleton />
                <CardSkeleton />
              </div>
            ) : safePosts.length === 0 ? (
              <EmptyState
                icon="§"
                title="No Public Letters Filed Yet"
                description="Be the first citizen to submit a constituency inquiry or public letter."
                actionLabel="Write First Letter"
                onAction={() => setComposerOpen(true)}
              />
            ) : (
              <div className="front-letters-feed">
                {safePosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onDelete={(id) => setPosts((prev) => (Array.isArray(prev) ? prev : []).filter((p) => p.id !== id))}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Clean Hairline Sidebar */}
          <aside aria-label="Subjects and civic issues">
            <div className="front-sidebar-block">
              <div className="front-sidebar-heading">Subjects in Dispatch</div>
              {trendingElections.length > 0 ? (
                trendingElections.map(([election, count], idx) => (
                  <div key={idx} className="front-sidebar-row">
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', fontWeight: 600, color: 'var(--ink-black)', wordBreak: 'break-word' }}>
                      {election.startsWith('#') ? election : `#${election}`}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-slate)', flexShrink: 0 }}>
                      {count}
                    </span>
                  </div>
                ))
              ) : (
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: '13.5px', color: 'var(--ink-slate)', padding: '6px 0' }}>
                  No subjects indexed yet.
                </div>
              )}
            </div>

            {trendingIssues.length > 0 && (
              <div className="front-sidebar-block" style={{ borderBottom: 'none' }}>
                <div className="front-sidebar-heading">Civic Issues</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '4px' }}>
                  {trendingIssues.map(([issue, count]) => (
                    <span key={issue} className="front-tag-pill">
                      {issue} · {count}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
