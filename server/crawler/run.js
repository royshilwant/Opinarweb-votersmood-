import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import Parser from 'rss-parser';
import {
  TARGET_STATES,
  buildGoogleNewsRssUrl,
  isRelevantHeadline
} from './sources.js';
import {
  loadStateSeats,
  matchConstituency,
  normalizeCandidateName,
  normalizeParty
} from './normalizer.js';
import { cleanArticleHtml, extractCandidatesFromText } from './extractor.js';
import {
  hashContent,
  loadPendingCandidates,
  loadSeenUrls,
  mergePendingCandidates,
  pushPendingToFirestore,
  savePendingCandidates,
  saveRunReport,
  saveSeenUrls
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const args = process.argv.slice(2);
const getArg = (name, fallback = null) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const hasFlag = (name) => args.includes(`--${name}`);

const STATE_FILTER = getArg('state', 'all');
const MAX_ARTICLES_PER_STATE = Math.max(1, Number(getArg('max-articles', 5)) || 5);
const DRY_RUN = hasFlag('dry-run');
const WRITE_FIRESTORE = hasFlag('write-firestore');
const VERBOSE = hasFlag('verbose');

const rssParser = new Parser({
  timeout: 12000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; VotersMoodCrawler/1.0; +https://www.opinar.in)'
  }
});

async function fetchWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    if (!res.ok) return { ok: false, status: res.status, html: '', finalUrl: res.url || url };
    const html = await res.text();
    return { ok: true, status: res.status, html, finalUrl: res.url || url };
  } catch (err) {
    return { ok: false, status: 0, html: '', finalUrl: url, error: err?.message || String(err) };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverArticles(stateCfg) {
  const seenLink = new Set();
  const items = [];
  const serperKey = process.env.SERPER_API_KEY;

  // Primary: Serper.dev Google News API (returns direct publisher URLs!)
  if (serperKey) {
    for (const query of stateCfg.queries) {
      try {
        const res = await fetch('https://google.serper.dev/news', {
          method: 'POST',
          headers: {
            'X-API-KEY': serperKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ q: query, gl: 'in', hl: 'en', num: 10 })
        });
        if (!res.ok) continue;
        const data = await res.json();
        for (const entry of data.news || []) {
          const link = entry.link;
          if (!link || seenLink.has(link)) continue;
          const title = entry.title || '';
          const snippet = entry.snippet || '';
          if (!isRelevantHeadline(title, snippet, stateCfg)) continue;
          seenLink.add(link);
          items.push({
            title,
            snippet,
            link,
            pubDate: entry.date || null,
            source: entry.source || 'Serper News',
            query
          });
        }
      } catch (err) {
        if (VERBOSE) console.warn(`  [SERPER WARN] ${stateCfg.slug} "${query}": ${err.message}`);
      }
    }
  }

  // Fallback: Google News RSS if Serper returned nothing
  if (!items.length) {
    for (const query of stateCfg.queries) {
      const rssUrl = buildGoogleNewsRssUrl(query);
      try {
        const feed = await rssParser.parseURL(rssUrl);
        for (const entry of feed.items || []) {
          const link = entry.link;
          if (!link || seenLink.has(link)) continue;
          const title = entry.title || '';
          const snippet = entry.contentSnippet || entry.content || '';
          if (!isRelevantHeadline(title, snippet, stateCfg)) continue;
          seenLink.add(link);
          items.push({
            title,
            snippet,
            link,
            pubDate: entry.pubDate || null,
            source: entry.source || 'Google News RSS',
            query
          });
        }
      } catch (err) {
        if (VERBOSE) console.warn(`  [RSS WARN] ${stateCfg.slug} "${query}": ${err.message}`);
      }
    }
  }

  // Prioritize articles that look like actual released lists
  const scoreListArticle = (item) => {
    const t = `${item.title} ${item.snippet}`.toLowerCase();
    let s = 0;
    if (/\b(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)\s+list\b/.test(t)) s += 3;
    if (/\b(announces|releases|declares|fields)\b/.test(t)) s += 2;
    if (/\bcandidates?\b/.test(t)) s += 1;
    return s;
  };
  items.sort((a, b) => scoreListArticle(b) - scoreListArticle(a));
  return items;
}

async function main() {
  const selectedSlugs =
    STATE_FILTER === 'all'
      ? TARGET_STATES.map((s) => s.slug)
      : STATE_FILTER.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

  const states = TARGET_STATES.filter(
    (s) => selectedSlugs.includes(s.slug) || s.aliases.some((a) => selectedSlugs.includes(a))
  );

  if (!states.length) {
    console.error(`No matching states for --state=${STATE_FILTER}`);
    process.exit(1);
  }

  console.log(`\n🕷️  VotersMood 2027 Candidate Crawler`);
  console.log(`   States: ${states.map((s) => s.name).join(', ')}`);
  console.log(`   Max articles/state: ${MAX_ARTICLES_PER_STATE} | Dry run: ${DRY_RUN} | Firestore: ${WRITE_FIRESTORE}\n`);

  const seenUrls = loadSeenUrls();
  const discoveredNewCandidates = [];
  const stateReports = [];

  for (const stateCfg of states) {
    const seats = loadStateSeats(stateCfg.slug);
    console.log(`▶ [${stateCfg.name}] Loaded ${seats.length} canonical seats from archive`);

    const discovered = await discoverArticles(stateCfg);
    const toProcess = discovered.slice(0, MAX_ARTICLES_PER_STATE);
    console.log(`  Found ${discovered.length} relevant headline(s), inspecting top ${toProcess.length}`);

    let fetchedCount = 0;
    let skippedHash = 0;
    let extractedCount = 0;
    let matchedCount = 0;
    let unmatchedCount = 0;
    const errors = [];
    const headlines = toProcess.map((a) => ({ title: a.title, pubDate: a.pubDate, link: a.link }));

    for (const article of toProcess) {
      const fetchRes = await fetchWithTimeout(article.link);
      if (!fetchRes.ok || !fetchRes.html) {
        errors.push(`Fetch failed (${fetchRes.status || fetchRes.error}): ${article.title}`);
        continue;
      }
      fetchedCount += 1;

      const { title, text } = cleanArticleHtml(fetchRes.html);
      const effectiveText = text.length >= 120 ? text : `${article.title}\n${article.snippet}`;
      const contentHash = hashContent(effectiveText);

      if (!DRY_RUN && seenUrls[article.link]?.contentHash === contentHash) {
        skippedHash += 1;
        if (VERBOSE) console.log(`  [SKIP unchanged] ${article.title}`);
        continue;
      }

      const extraction = await extractCandidatesFromText({
        stateName: stateCfg.name,
        title: title || article.title,
        text: effectiveText,
        sourceUrl: fetchRes.finalUrl || article.link
      });

      if (extraction.error) {
        errors.push(`AI extract error: ${extraction.error}`);
      }

      const rawList = extraction.candidates || [];
      extractedCount += rawList.length;

      for (const raw of rawList) {
        const candidateName = normalizeCandidateName(raw.candidateName);
        const party = normalizeParty(raw.party);
        if (!candidateName || candidateName.length < 3) continue;

        const match = matchConstituency(stateCfg.slug, raw.constituency);
        if (match.matched) matchedCount += 1;
        else unmatchedCount += 1;

        discoveredNewCandidates.push({
          stateSlug: stateCfg.slug,
          state: stateCfg.name,
          seatKey: match.seatKey,
          constituency: match.constituency,
          constituencySlug: match.constituencySlug,
          seatMatched: match.matched,
          matchScore: match.score,
          closestMatch: match.closestMatch || null,
          party,
          candidateName,
          status: ['declared', 'nominated', 'withdrawn'].includes(raw.status) ? raw.status : 'declared',
          evidenceSnippet: String(raw.evidenceSnippet || '').slice(0, 160),
          sourceUrl: fetchRes.finalUrl || article.link,
          sourceTitle: article.title,
          fetchedAt: new Date().toISOString()
        });
      }

      if (!DRY_RUN) {
        seenUrls[article.link] = {
          stateSlug: stateCfg.slug,
          title: article.title,
          contentHash,
          extractedCount: rawList.length,
          checkedAt: new Date().toISOString()
        };
      }
    }

    console.log(
      `  Fetched: ${fetchedCount} | Skipped (unchanged): ${skippedHash} | Extracted: ${extractedCount} (matched: ${matchedCount}, unmatched: ${unmatchedCount})`
    );
    if (errors.length && VERBOSE) {
      errors.forEach((e) => console.warn(`  [WARN] ${e}`));
    }

    stateReports.push({
      state: stateCfg.name,
      stateSlug: stateCfg.slug,
      canonicalSeats: seats.length,
      relevantHeadlines: discovered.length,
      inspected: toProcess.length,
      fetched: fetchedCount,
      skippedUnchanged: skippedHash,
      extracted: extractedCount,
      matched: matchedCount,
      unmatched: unmatchedCount,
      errors: errors.slice(0, 10),
      headlines
    });
  }

  let mergeStats = { added: 0, updated: 0, totalPending: loadPendingCandidates().length };
  let firestoreWritten = 0;

  if (!DRY_RUN) {
    const existing = loadPendingCandidates();
    const { merged, added, updated } = mergePendingCandidates(existing, discoveredNewCandidates);
    savePendingCandidates(merged);
    saveSeenUrls(seenUrls);
    mergeStats = { added, updated, totalPending: merged.length };

    if (WRITE_FIRESTORE && discoveredNewCandidates.length > 0) {
      firestoreWritten = await pushPendingToFirestore(merged);
    }
  }

  const report = {
    ranAt: new Date().toISOString(),
    dryRun: DRY_RUN,
    writeFirestore: WRITE_FIRESTORE,
    states: stateReports,
    totals: {
      discoveredCandidates: discoveredNewCandidates.length,
      addedToPending: mergeStats.added,
      updatedConfidence: mergeStats.updated,
      totalPendingStored: mergeStats.totalPending,
      firestoreWritten
    }
  };

  if (!DRY_RUN) saveRunReport(report);

  console.log(`\n✅ Crawler finished`);
  console.log(`   Discovered this run: ${report.totals.discoveredCandidates}`);
  console.log(`   Added to pending:    ${report.totals.addedToPending}`);
  console.log(`   Total pending saved: ${report.totals.totalPendingStored}`);
  if (WRITE_FIRESTORE) console.log(`   Firestore written:   ${report.totals.firestoreWritten}`);
  console.log(`   Output files: server/crawler/output/candidates_2027_pending.json & last_run.json\n`);
}

main().catch((err) => {
  console.error('Fatal crawler error:', err);
  process.exit(1);
});
