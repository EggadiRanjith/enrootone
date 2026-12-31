import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { buildCloudStockQuery, buildOpenAiImagePrompt, canonicalizeStoryUrl, decodeHtmlEntities, extractArticleFromHtml, extractCloudinaryPosterUrl, filterFreshCandidates, getImageDimensions, isPostSubmodeEnabled, isSimilarTitle, isTeluguRelevantStory, loadChannelConfig, normalizeChannelId, normalizeGoogleDriveImageUrl, parseCsvRows, parseFeedTimestamp, parseHashtagList, pickBalancedBatch, rankStoriesByImportance, resolveStoryMediaNode, resolveStoryTtlHours, sheetRowsToStories } from '../src/automation/sheet_collector.mjs';
import { classifyTonePolicy, formatStoryForPublish, loadEditorialContext } from '../src/automation/story_formatter.mjs';
import { assessCoverInfo, normalizeTelegramErrorKey, notifyTelegramEmptyQueue, notifyTelegramError, notifyTelegramNightlySummary, notifyTelegramPublished, runQualityGate, shouldHoldForHumanApproval, upsertTelegramErrorAlert, upsertTelegramRunSummary } from '../src/automation/quality_gate.mjs';
import { checkMetaTokenHealth, getInstagramPermalink, postFacebookFirstComment, postInstagramFirstComment, publishFacebookReel, publishFacebookSinglePhoto, publishInstagramStory, resolvePageAccessToken, verifyMetaAccessToken } from '../src/automation/meta_publisher.mjs';
import { createBatchRenderer, evaluateEnglishFontProbe, evaluateTeluguFontProbe } from '../src/automation/render_carousel.mjs';
import { buildCloudinaryStoryImageUrl, destroyCloudinaryAssets, extractCloudinaryAssetFromUrl, uploadTempPngsToCloudinary, uploadTempVideoToCloudinary } from '../src/automation/cloudinary_host.mjs';
import { buildYoutubeShortTitle, isYoutubeConfigured, postYoutubeFirstComment, publishYoutubeShort } from '../src/automation/youtube_publisher.mjs';
import { computeCenterFocusTransform, interpolateFocusX, resolveVideoMastheadVisibility } from '../src/video/layout_policy.mjs';
import os from 'node:os';
import fsPromises from 'node:fs/promises';
import { appendStoryToWebArchive, buildSocialWebLinks, buildWebArticleRecord, buildWebArticleUrl, DEFAULT_WEB_ORIGIN, loadAllWebArticles, optimizeWebImageUrl, pruneExpiredWebShards, publishStoryToWebArchive, resolveWebSiteBasePath, resolveWebSiteOrigin, saveWebArticlePosterFile, shouldPublishStoryToWeb } from '../src/automation/web_publisher.mjs';
import { buildPagesBundle } from '../scripts/build_pages.mjs';
import { computeCenterFocusKeyframesFromRgb, computeSmartHookStartSec } from '../src/automation/render_video.mjs';
import { loadLocalEnv, resolveChannelCredentials, resolveChannelSheetSource } from '../src/automation/env_loader.mjs';
import { pickChannelMaxReelSeconds, rankStoriesForReach, scoreStoryReachPotential, shouldPublishToFacebookFeed } from '../src/automation/reach_router.mjs';
import { pickBestPlaceMatch } from '../scripts/resolve_meta_locations.mjs';
import {
  buildGrowthPlaybookRows,
  buildSheetMetricsPayload,
  computeFormatSummary,
  evaluateExperiments,
  formatSheetMetricRow,
  matchOrCreateHistoryPost,
  mergeRecipesIntoHistory,
  parseSnapshotFlags,
  recordPlatformSnapshot,
  resolveCheckpointBucket,
  scoreQueueCandidate,
  shouldFetchPostDetail
} from '../scripts/growth_snapshot.mjs';
import { formatLiveLinks, isAuthOrTokenError, resolveRunLimits, shouldAbortMissingIncidentVideo } from '../scripts/autopost.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

// 1. Test Google Sheet story conversion & HTML entity cleanup
const items = sheetRowsToStories([{
  _rowNumber: 2,
  headline: 'Potti Sriramulu Coin Release',
  full_article: 'అమరజీవి పొట్టి శ్రీరాములు గారి 125వ జయంతి సందర్భంగా కేంద్రం రూ.125 వెండి నాణెం గెజిట్ విడుదల చేసింది. జనసేన హర్షం వ్యక్తం చేసింది.\n\nఈ నాణెం దేశవ్యాప్తంగా గౌరవ చిహ్నంగా నిలుస్తుందని పవన్ కళ్యాణ్ పేర్కొన్నారు. తెలుగు ప్రజల ఆత్మగౌరవానికి ప్రతీకగా ఈ స్మారక నాణెం చరిత్రలో నిలిచిపోతుందని పలువురు ప్రముఖులు అభిప్రాయపడ్డారు. రాష్ట్రవ్యాప్తంగా ప్రత్యేక కార్యక్రమాలు నిర్వహించేందుకు ప్రభుత్వం అన్ని ఏర్పాట్లు పూర్తి చేసింది. యువతకు పొట్టి శ్రీరాములు త్యాగనిరతి స్ఫూర్తిదాయకంగా నిలుస్తుందని ముఖ్య నాయకులు వెల్లడించారు.',
  image_url: 'https://feeds.abplive.com/real-photo.jpg',
  source_name: 'ABP Desam',
  article_url: 'https://telugu.abplive.com/news/test-coin?utm_source=test',
  status: 'READY'
}]);
assert.equal(items.length, 1);
assert.equal(items[0].imageUrl, 'https://feeds.abplive.com/real-photo.jpg');
assert.equal(items[0].link, 'https://telugu.abplive.com/news/test-coin');
assert.equal(items[0].regionHint, 'andhra-pradesh');

// 2. Test timestamp rejection for empty/bogus future dates
assert.equal(parseFeedTimestamp(''), '');
assert.equal(parseFeedTimestamp('not-a-date'), '');
assert.equal(parseFeedTimestamp('2099-01-01T00:00:00Z'), '');

// 3. Test beat-aware tone gating
assert.equal(classifyTonePolicy({ title: 'Road accident leaves 3 injured on NH-65' }).mode, 'STRICT_FACTUAL');
assert.equal(classifyTonePolicy({ title: 'New Metro corridor launched for Hyderabad commuters' }).mode, 'ENGAGING_HUMAN');

// 4. Deterministic card context & safe editorial formatter (0 external AI calls)
const { ENGINE, TEMPLATES } = await loadEditorialContext(REPO_ROOT);
const medakStory = {
  title: 'Cabinet clears ₹2,400 Cr metro expansion',
  snippet: 'State government sanctioned ₹2,400 Crore for 45 km metro lines across Hyderabad corridors to ease daily commuter congestion.',
  rssParagraphs: [
    'State government sanctioned ₹2,400 Crore for 45 km metro lines across Hyderabad corridors to transform urban transit.',
    'Officials stated that new stations will connect IT hubs with airport corridors, cutting travel time by over 45 minutes daily while serving lakhs of office commuters across the metropolitan region.'
  ]
};

// 5. Verify zero external OpenAI/Gemini HTTP calls even if keys exist in environment
process.env.OPENAI_API_KEY = 'sk-unused';
process.env.GEMINI_API_KEY = 'gm-unused';
const origFetch = globalThis.fetch;
let calledExternalAi = false;
globalThis.fetch = async () => {
  calledExternalAi = true;
  throw new Error('Pipeline must never call external AI endpoints');
};
try {
  const polishedDirect = await formatStoryForPublish(items[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);
  assert.equal(calledExternalAi, false, 'Must use 0 external AI HTTP calls');
  assert.equal(polishedDirect.aiUsed, false);
  assert.equal(1 + polishedDirect.cardData.slides.length, 2);
  assert.ok(polishedDirect.socialCaption.includes('Credits: Source ABP Desam'));

  const metroDirect = await formatStoryForPublish(medakStory, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);
  assert.equal(calledExternalAi, false);
  assert.ok(metroDirect.cardData.slides[0].body.includes('45 km'), 'Must preserve full verified editorial slide body');
  assert.ok(metroDirect.socialCaption.includes('#EnrootOne'));
  assert.ok(metroDirect.socialCaption.includes('#Hyderabad') || metroDirect.socialCaption.includes('#Telangana'));
} finally {
  globalThis.fetch = origFetch;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
}
const polishedFallback = await formatStoryForPublish(items[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);

// 5c. Test cross-run dedup, retry skip set, staleness cutoff, and PNG dimension check
const nowMs = Date.now();
const freshIso = new Date(nowMs - 2 * 3600 * 1000).toISOString();
const staleIso = new Date(nowMs - 72 * 3600 * 1000).toISOString();
const rawCandidates = [
  { id: 'fresh-ok', title: 'Hyderabad opens new IT corridor flyover', publishedAt: freshIso, rssParagraphs: ['New flyover opens for commuters.'] },
  { id: 'dup-pub', title: 'Cabinet clears Rs 2400 Cr metro expansion', publishedAt: freshIso, rssParagraphs: ['Duplicate of published.'] },
  { id: 'dup-pend', title: 'Telangana announces paddy procurement bonus', publishedAt: freshIso, rssParagraphs: ['Duplicate of pending.'] },
  { id: 'retry-skip', title: 'Old broken item keeps failing', publishedAt: freshIso, rssParagraphs: ['Skip me.'] },
  { id: 'too-old', title: 'Stale press release from three days ago', publishedAt: staleIso, rssParagraphs: ['Too old.'] }
];
const filteredFresh = filterFreshCandidates(rawCandidates, {
  seen: {},
  recentPublished: [{ title: 'Cabinet clears Rs 2400 Cr metro expansion today' }],
  pendingItems: [{ story: { title: 'Telangana announces paddy procurement bonus scheme' } }],
  skipIds: new Set(['retry-skip']),
  maxAgeHours: 36
});
assert.deepEqual(filteredFresh.map(s => s.id), ['fresh-ok']);

// PNG header with 800x600 IHDR check
const pngHeaderBuf = Buffer.alloc(24);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngHeaderBuf, 0);
pngHeaderBuf.writeUInt32BE(800, 16);
pngHeaderBuf.writeUInt32BE(600, 20);
assert.deepEqual(getImageDimensions(pngHeaderBuf), { width: 800, height: 600 });

// 5d. Test multi-source consensus count + story importance ranking
const mergeTest = filterFreshCandidates([
  { id: 'm1', publisher: 'ABP Desam', title: 'Telangana launches new Rythu Bharosa payout schedule', publishedAt: freshIso, imageUrl: 'https://cdn.example/pic.jpg', rssParagraphs: ['Para 1.', 'Para 2.', 'Para 3.'] },
  { id: 'm2', publisher: '10TV Telugu', title: 'Telangana launches new Rythu Bharosa payout schedule today', publishedAt: freshIso, rssParagraphs: ['Extra detail from 10TV.'] },
  { id: 'minor1', publisher: 'Desk', title: 'Local ward inaugurates park bench', publishedAt: new Date(nowMs - 60000).toISOString(), rssParagraphs: ['Short note.'] }
], { maxAgeHours: 36 });
assert.equal(mergeTest.length, 2);
const ranked = rankStoriesByImportance(mergeTest, nowMs);
assert.equal(ranked[0].id, 'm1', 'Multi-source illustrated story must rank above minor newer story');
assert.equal(ranked[0].sourceCount, 2);

// 5e. Test empty Meta token rejected immediately + Telugu non-merge regression
await assert.rejects(() => verifyMetaAccessToken(''), /META_PAGE_ACCESS_TOKEN is empty/);
assert.equal(
  isSimilarTitle(
    'Rajnath Singh and Revanth Reddy Set to Open Raksha Expo 2026 at Bharat Future City',
    'మునుగోడు నియోజకవర్గ అభివృద్ధికి రూ.31 కోట్ల నిధులు 2026'
  ),
  false,
  'Must never merge unrelated English and Telugu headlines sharing only year token'
);

// 6. Verify Telugu Sheet-driven channel configuration loads cleanly (and aliases legacy ts-ap -> telugu)
assert.equal(normalizeChannelId('ts-ap'), 'telugu');
const teluguCfg = await loadChannelConfig(REPO_ROOT, 'telugu');
assert.equal((await loadChannelConfig(REPO_ROOT, 'ts-ap')).id, 'telugu');
assert.ok(teluguCfg.sheetId && teluguCfg.drainAllReady === true);
assert.ok(teluguCfg.constraints.maxPostsPerRun >= 1 && teluguCfg.constraints.maxStoryAgeHours === 72);
assert.equal(teluguCfg.postingBrand, 'enrootone.telugu.news');

const customPolished = await formatStoryForPublish(
  {
    id: 'telugu-metro-1',
    title: 'హైదరాబాద్ మెట్రో రెండో దశకు గ్రీన్ సిగ్నల్',
    publisher: 'ABP Desam',
    publishedAt: freshIso,
    regionHint: 'telangana',
    snippet: 'హైదరాబాద్ మెట్రో రెండో దశ విస్తరణకు ప్రభుత్వం ఆమోదం తెలిపింది.',
    rssParagraphs: [
      'హైదరాబాద్ మెట్రో రెండో దశ విస్తరణకు ప్రభుత్వం ఆమోదం తెలిపింది.',
      'కొత్త కారిడార్లతో నగర ప్రయాణికులకు వేగవంతమైన రవాణా సౌకర్యం అందుబాటులోకి రానుంది.'
    ]
  },
  { imageUrl: '', sourceKind: 'backdrop_only', credit: '' },
  REPO_ROOT,
  teluguCfg
);
assert.equal(customPolished.cardData.brandBadge, 'ENROOTONE.TELUGU.NEWS');
assert.equal(customPolished.cardData.brandSuffix, 'telugu.news');
assert.equal(customPolished.cardData.kicker, 'TELANGANA');
assert.ok(customPolished.socialCaption.includes('#Hyderabad') && customPolished.socialCaption.includes('#HyderabadMetro'));

// 6b. Test full-article HTML extraction strips boilerplate & preserves rich body + og:image
const mockHtml = `
<html><head><meta property="og:image" content="https://cdn.news.example/hero-wide.jpg"></head>
<body>
  <nav><p>Subscribe now for unlimited access and breaking alerts across all regions.</p></nav>
  <article>
    <p>Lawmakers voted overwhelmingly on Monday to approve the infrastructure modernization package covering bridges and rail corridors.</p>
    <p>According to transport officials, construction crews will begin upgrades across 14 key transit hubs starting next quarter with strict safety audits.</p>
    <p>Cookie settings and privacy policy notices should never enter the editorial feed because they distract readers.</p>
    <p>One of your browser extensions seems to be blocking the video player from loading on this site.</p>
  </article>
</body></html>`;
const extractedArticle = extractArticleFromHtml(mockHtml);
assert.equal(extractedArticle.ogImage, 'https://cdn.news.example/hero-wide.jpg');
assert.equal(extractedArticle.paragraphs.length, 2, 'Must exclude nav, cookie, and video-player boilerplate');

// Regression: initials like "MLA G. Jagadish Reddy" must not cut mid-name, and TS/AP filters drop off-topic US wire news
assert.equal(isTeluguRelevantStory({ title: 'US to halt religious worker visas', snippet: 'Washington: State Department stops EB-4 visas.' }), false);
assert.equal(isTeluguRelevantStory({ title: 'Lokesh speaks in Assembly', snippet: 'Amaravati: Andhra Pradesh Assembly discussed delimitation.' }), true);

const initialCard = (await loadEditorialContext(REPO_ROOT)).EDITORIAL.buildCardDataForStory({
  title: 'Leaders debate Telangana river water allocation',
  publisher: 'Telangana Today',
  rssParagraphs: ['Hyderabad: Former Minister and Suryapet MLA G. Jagadish Reddy stated on Monday that regional irrigation projects require strict legal protection across every basin.']
}, {}, teluguCfg);
assert.ok(initialCard.summary.includes('Jagadish Reddy'), 'Initial "G." must not truncate summary mid-name');

const lokeshApCard = (await loadEditorialContext(REPO_ROOT)).EDITORIAL.buildCardDataForStory({
  title: 'Lokesh pans Congress double standards on delimitation',
  publisher: 'The Hans India',
  regionHint: 'andhra-pradesh',
  rssParagraphs: [
    'IT and HRD Minister Nara Lokesh with women legislators in the Assembly on Monday',
    'Amaravati: Minister for IT and HRD Nara Lokesh on Monday accused the Congress party of creating political divisions over the Delimitation Bills.'
  ]
}, {}, teluguCfg);
assert.equal(lokeshApCard.kicker, 'ANDHRA PRADESH', 'AP feed story should keep ANDHRA PRADESH kicker');
assert.ok(lokeshApCard.summary.startsWith('Amaravati:'), `Should skip photo caption for summary, got: ${lokeshApCard.summary}`);

// 6d. When no suitable photo exists (hasPhoto=false), editorial engine MUST choose text-first layout
const { EDITORIAL: M, TEMPLATES: T } = await loadEditorialContext(REPO_ROOT);
for (const sample of [
  { title: 'IPL cricket match schedule released', snippet: 'Cricket t20 tournament begins soon.' },
  { title: 'Heavy monsoon rain flood alert issued', snippet: 'IMD issued heavy rain warning.' },
  { title: 'Chief minister inaugurates highway corridor', sourceType: 'official_government_release', snippet: 'Official launch.' }
]) {
  const matchNoPhoto = M.explainPresetMatch(sample, T, false);
  assert.ok(M.TEXT_FIRST_PRESET_IDS.includes(matchNoPhoto.preset.id), `Expected text-first preset when hasPhoto=false, got ${matchNoPhoto.preset.id} (${matchNoPhoto.preset.posture})`);
}

// 6e. Clause-clean headline (no mid-phrase ellipsis) & non-repeating Slide 2 continuation
const cleanLongCard = M.buildCardDataForStory({
  title: 'Telangana unveils Green Data Centres Policy 2027-31 with incentives ranging from Rs 0.50 paise to Rs 1 per unit',
  publisher: 'The Hindu',
  rssParagraphs: [
    'The Telangana government unveiled a comprehensive Green Data Centres Policy covering fiscal subsidies and fast-track power approvals.',
    'Industry officials stated that multiple hyperscale data campus developers have already committed multi-year capital expenditure across Hyderabad IT zones. New single-window land allocations will prioritize renewable grid balancing and clean water recycling commitments.',
    'Authorities added that quarterly compliance audits will oversee tariff benefits across participating server parks over the five-year policy horizon while creating skilled engineering employment.'
  ]
}, {}, teluguCfg);
assert.ok(!cleanLongCard.headline.endsWith('…'), `Headline should trim at clause cleanly, got: ${cleanLongCard.headline}`);
assert.ok(cleanLongCard.slides[0].body.startsWith(cleanLongCard.summary.slice(0, 60)), 'Slide 2 should preserve Paragraph 1 when Slide 1 cover displays headline only');
assert.equal(M.assessCoverInfo(cleanLongCard).passed, true, 'A complete story should satisfy the cover information minimum');

// 6e-shortlead. Two short lead paragraphs should combine cleanly for Cover summary
const shortLeadCombinedCard = M.buildCardDataForStory({
  title: 'Andhra Pradesh launches coastal logistics upgrade programme',
  publisher: 'The Hindu',
  rssParagraphs: [
    'Officials announced a new coastal corridor upgrade today.',
    'The first phase funds port access roads and cold-storage terminals for regional exporters.',
    'Additional multi-year contracts will be reviewed quarterly through the state infrastructure portal with district milestones, port traffic benchmarks, and public transport schedules.'
  ]
}, {}, teluguCfg);
assert.equal(M.assessCoverInfo(shortLeadCombinedCard).passed, true, 'Combined short lead paragraphs should satisfy cover summary minimum');
assert.ok(shortLeadCombinedCard.slides[0].body.startsWith('Officials announced'), 'Slide 2 should start cleanly with Paragraph 1');

// 6e. Image-led carousels must keep a verified visual thread on every content slide
const visualContinuityCard = M.buildCardDataForStory({
  title: 'Hyderabad innovation corridor attracts new technology investment',
  publisher: 'The Hindu',
  rssParagraphs: [
    'Hyderabad: The state government announced a new innovation corridor with shared labs, startup funding and public research facilities for emerging technology companies.',
    'Officials said the first phase will connect universities, incubators and industrial parks while creating new training opportunities for students and engineers across the region.',
    'The programme will be reviewed quarterly, with infrastructure milestones and grant approvals published through the department portal.'
  ]
}, { imageUrl: 'https://cdn.example.test/hyderabad-innovation.jpg', sourceKind: 'news_image' }, teluguCfg);
assert.ok(visualContinuityCard.slides.length >= 1, 'Image-led story should have content slides');
assert.ok(visualContinuityCard.slides.every(slide => slide.imageUrl), 'Every content slide should carry a visual image URL');
assert.ok(visualContinuityCard.slides.every(slide => slide.imageTreatment === 'continuity'), 'Inherited story imagery should be marked as continuity');
assert.ok(visualContinuityCard.slides.every(slide => slide.textOnly === false), 'Image-led content slides should not be text-only');

// 6f. Unconditional single fixed template lock across every news category
assert.equal(T.length, 1, 'Registry should hold only the single fixed template');
assert.equal(T[0].id, 'post-001');
const cricketMatch = M.explainPresetMatch({ title: 'Kohli hits 56th ODI century in Mumbai win', snippet: 'India chase down target comfortably.' }, T, true, teluguCfg);
assert.equal(cricketMatch.preset.id, 'post-001');
const weatherNoPhoto = M.explainPresetMatch({ title: 'IMD issues coastal rain and fog alert', snippet: 'Heavy showers forecast over next 2 days.' }, T, false, teluguCfg);
assert.equal(weatherNoPhoto.preset.id, 'post-001');

// 6c. Test Gatekeeper blocks sparse slides (<300 chars) so empty-space cards are never posted
const sparseGate = runQualityGate({
  story: { title: 'Short wire item' },
  cardData: {
    headline: 'Short wire item reported by outlet today',
    summary: 'Only one brief line was provided in the feed with no full article context available.',
    slides: [
      { type: 'full-story', title: 'Full Story', body: 'This single short sentence is under 300 chars.', caption: 'Credits · Source: BBC News' }
    ]
  },
  socialCaption: 'Short wire item reported today.\n\nCredits: Source BBC News\n#USA #EnrootOne',
  skipRender: true
});
assert.equal(sparseGate.passed, false);
assert.ok(sparseGate.reasons.some(r => r.includes('content insufficient')));
assert.ok(sparseGate.reasons.some(r => r.includes('Cover summary too short')));
assert.equal(assessCoverInfo({ headline: 'A sufficiently long headline for a real story', summary: 'This is a complete cover summary with enough verified context for the reader to understand what happened and why it matters.' }).passed, true);

// 6. Test TS / AP alternating balanced multi-news selection
const mixedStories = [
  { id: 't1', regionHint: 'telangana', title: 'TS 1' },
  { id: 't2', regionHint: 'telangana', title: 'TS 2' },
  { id: 'a1', regionHint: 'andhra-pradesh', title: 'AP 1' },
  { id: 'a2', regionHint: 'andhra-pradesh', title: 'AP 2' }
];
const picked = pickBalancedBatch(mixedStories, 3, { published: [{ regionHint: 'telangana' }] });
assert.deepEqual(picked.map(s => s.id), ['a1', 't1', 'a2']);

// 7. Test Pre-Publish Gatekeeper catches HTML leaks, duplicate cover image, numbered slides, and corrupt PNGs
const badGate = runQualityGate({
  story: { title: 'Test' },
  cardData: {
    imageUrl: 'https://x.com/a.jpg',
    headline: 'Short',
    summary: 'Short',
    slides: [
      { type: 'point', title: '01 · Numbered', body: '<p dir="ltr">Raw html leak</p>', imageUrl: 'https://x.com/a.jpg', caption: 'wrong' },
      { type: 'full-story', title: 'Full Story', body: 'Missing credits line on final slide.' }
    ]
  },
  socialCaption: 'Too short',
  files: [
    { fileName: 'slide-01.png', buffer: Buffer.from('tiny') },
    { fileName: 'slide-02.png', buffer: Buffer.alloc(17000, 65) }
  ],
  skipRender: false
});
assert.equal(badGate.passed, false);
assert.ok(badGate.reasons.some(r => r.includes('HTML tag')));
assert.ok(badGate.reasons.some(r => r.includes('numbered prefix')));
assert.ok(badGate.reasons.some(r => r.includes('duplicates Cover photo')));
assert.ok(badGate.reasons.some(r => r.includes('valid PNG signature')));

// Clean payload with valid 1080x1350 PNG header >=15KB passes gatekeeper
const validPngBuf = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16000, 1)
]);
validPngBuf.write('IHDR', 12, 'ascii');
validPngBuf.writeUInt32BE(1080, 16);
validPngBuf.writeUInt32BE(1350, 20);
const goodGate = runQualityGate({
  story: items[0],
  cardData: polishedFallback.cardData,
  socialCaption: polishedFallback.socialCaption,
  files: [
    { fileName: 'slide-01.png', buffer: validPngBuf },
    { fileName: 'slide-02.png', buffer: validPngBuf }
  ],
  skipRender: false
});
assert.equal(goodGate.passed, true, 'Valid payload must pass quality gate: ' + goodGate.reasons.join('; '));

// Test HOLD_SENSITIVE, channel.autoPostEnabled & per-channel constraints
assert.equal(typeof teluguCfg.automationEnabled, 'boolean');
assert.equal(typeof teluguCfg.autoPostEnabled, 'boolean');
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }, { id: 'telugu', autoPostEnabled: false }).hold, true);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }, { id: 'telugu', autoPostEnabled: true }).hold, false);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'STRICT_FACTUAL' }, { id: 'telugu', autoPostEnabled: true, constraints: { holdSensitive: true } }).hold, true);

process.env.HOLD_SENSITIVE = 'true';
assert.equal(shouldHoldForHumanApproval({ toneMode: 'STRICT_FACTUAL' }).hold, true);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }).hold, false);
delete process.env.HOLD_SENSITIVE;

// 7. Parse all browser scripts cleanly so syntax regressions (e.g. illegal continue) fail fast
for (const relScript of [
  'src/engine/design_tokens.js',
  'src/engine/carousel_canvas.js',
  'src/engine/theme_preset.js',
  'src/engine/editorial_engine.js',
  'src/web/admin.js',
  'src/web/preview.js'
]) {
  const code = fs.readFileSync(path.join(REPO_ROOT, relScript), 'utf8');
  assert.doesNotThrow(() => new vm.Script(code, { filename: relScript }), `Browser script should parse cleanly: ${relScript}`);
}

// 8. Verify Page Access Token resolver gracefully returns original token when offline/unmatched
const fallbackPageToken = await resolvePageAccessToken('', 'sys_tok_123');
assert.equal(fallbackPageToken, 'sys_tok_123');

// 9. Strip English SEO prefixes on Telugu headlines, preserve English headlines, canonicalize UTM URLs, and filter junk promos
assert.equal(
  M.cleanHeadline('CM Revanth Reddy: సర్కారీ బడుల నుంచే భవిష్యత్ సీఈఓలు: రేవంత్ రెడ్డి', 'ABP Desam'),
  'సర్కారీ బడుల నుంచే భవిష్యత్ సీఈఓలు: రేవంత్ రెడ్డి'
);
assert.equal(
  M.cleanHeadline('India Economy: RBI keeps repo rate steady amid growth', 'Mint'),
  'India Economy: RBI keeps repo rate steady amid growth'
);
assert.equal(
  canonicalizeStoryUrl('https://news.example/metro?utm_source=rss&fbclid=abc'),
  'https://news.example/metro'
);
const junkFiltered = filterFreshCandidates([
  { id: 'ok-1', title: 'Hyderabad metro phase two update approved', link: 'https://news.example/metro' },
  { id: 'junk-1', title: 'Today Rasi Phalalu horoscope prediction for all signs', link: 'https://news.example/rasi' }
], {});
assert.equal(junkFiltered.length, 1);

// 10. Social reach helpers: hashtags, SEO keywords, scroll-stopping hooks, and tone-aware CTAs
const rtcText = 'హైదరాబాద్ లో మహాలక్ష్మి పథకం ఆర్టీసీ ప్రయాణికులకు గుడ్ న్యూస్: 4,538 కొత్త పోస్టులు విడుదల';
const tsRegion = { code: 'telangana', label: 'TELANGANA' };
const rtcTags = M.extractSocialHashtags(tsRegion, rtcText);
assert.ok(rtcTags.length <= 8, 'Expected at most 8 hashtags');
assert.ok(rtcTags.includes('#Hyderabad'), 'Expected city hashtag #Hyderabad');
assert.ok(rtcTags.includes('#TGSRTC') && rtcTags.includes('#MahalakshmiScheme'), 'Expected TS scheme/RTC hashtags');
assert.ok(rtcTags.includes('#TeluguNews'), 'Expected #TeluguNews regional reach tag');

const rtcKeywords = M.extractSearchKeywords(rtcText, tsRegion);
assert.ok(rtcKeywords.length >= 2 && rtcKeywords.length <= 6, 'Expected 2-6 SEO search keywords');
assert.ok(!rtcKeywords.some((k) => k.startsWith('#')), 'Keywords should not contain #');

const tsCaption = M.buildSocialCaption({
  story: {
    title: 'మహాలక్ష్మి పథకానికి మూడేళ్లు.. ఆర్టీసీ ప్రయాణికులకు మరో గుడ్‌న్యూస్',
    snippet: 'తెలంగాణ మహిళలకు ఆర్టీసీ బస్సుల్లో ఉచిత ప్రయాణం అందిస్తున్న మహాలక్ష్మి పథకం కీలక మైలురాయిని చేరుకుంది.',
    publisher: '10TV Telugu',
    link: 'https://news.example/rtc-mahalakshmi',
  },
  cardData: {
    kicker: 'TELANGANA',
    headline: 'మహాలక్ష్మి పథకానికి మూడేళ్లు.. ఆర్టీసీ ప్రయాణికులకు మరో గుడ్‌న్యూస్',
    summary: 'తెలంగాణ మహిళలకు ఆర్టీసీ బస్సుల్లో ఉచిత ప్రయాణం అందిస్తున్న మహాలక్ష్మి పథకం కీలక మైలురాయిని చేరుకుంది.',
    imageCredit: 'Photo: 10TV Telugu',
  },
  region: tsRegion,
});
assert.ok(tsCaption.startsWith('🔥 ' + 'మహాలక్ష్మి'), 'Expected clean high-impact hook without TELANGANA: prefix');
assert.ok(tsCaption.includes('Keywords:'), 'Expected SEO Keywords line');
assert.ok(tsCaption.includes('షేర్ చేయండి') && tsCaption.includes('👇'), 'Expected beat-matched Telugu share & comment poll CTA');
assert.ok(!tsCaption.includes('https://'), 'Social caption must not leak raw outbound URLs');

const sensitiveCaption = M.buildSocialCaption({
  story: {
    title: 'నిపా వైరస్ అప్రమత్తత: వైద్య ఆరోగ్య శాఖ హెల్ప్‌లైన్',
    snippet: 'ప్రజలు అప్రమత్తంగా ఉండాలని అధికారులు సూచించారు.',
    publisher: 'TV9 Telugu',
  },
  cardData: {
    kicker: 'TELANGANA',
    headline: 'నిపా వైరస్ అప్రమత్తత: వైద్య ఆరోగ్య శాఖ హెల్ప్‌లైన్',
    summary: 'ప్రజలు అప్రమత్తంగా ఉండాలని అధికారులు సూచించారు.',
  },
  region: tsRegion,
  isSensitive: true,
});
assert.ok(!sensitiveCaption.includes('షేర్ & సేవ్'), 'Sensitive tragedy/health captions must omit casual engagement prompt');
assert.ok(sensitiveCaption.includes('అధికారిక అప్‌డేట్స్'), 'Expected neutral Telugu CTA for sensitive story');

const rankedUtility = rankStoriesByImportance([
  { title: 'City cultural festival held in auditorium', summary: 'Local artists participated.', source: 'Generic', pubDate: new Date().toISOString() },
  { title: 'TGSRTC 4,538 new jobs and Mahalakshmi scheme update', summary: 'Important announcement for Hyderabad passengers and youth.', source: 'Eenadu', pubDate: new Date().toISOString() },
]);
assert.ok(rankedUtility[0].title.includes('TGSRTC'), 'High-utility jobs/scheme story should rank first');

// 11. Google Sheet 8-column CSV parsing, READY filter, curated caption/hashtags passthrough & sheet priority ranking
const sampleCsv = [
  'headline,full_article,post_description,hashtags,image_url,source_name,article_url,status',
  '"హైదరాబాద్ మెట్రో విస్తరణకు కొత్త నిధులు","హైదరాబాద్ మెట్రో రెండో దశ పనులకు రాష్ట్ర ప్రభుత్వం వేగంగా అనుమతులు మంజూరు చేసింది.\n\nకొత్త కారిడార్లతో శంషాబాద్ విమానాశ్రయం వరకు ప్రయాణం మరింత సులభం కానుందని అధికారులు తెలిపారు. రోజువారీ ప్రయాణికులకు సమయం ఆదా అయ్యేలా స్టేషన్ల వద్ద మల్టీమోడల్ కనెక్టివిటీ ఏర్పాటు చేస్తున్నారు. వచ్చే నెలలో టెండర్ల ప్రక్రియ ప్రారంభం కానుంది.","📍 హైదరాబాద్ ప్రయాణికులకు గుడ్‌న్యూస్! మెట్రో రెండో దశ పనులకు కొత్త నిధులు విడుదలయ్యాయి.\n\n📌 ఈ సమాచారం అందరికీ షేర్ చేయండి!",#Telangana #Hyderabad #HyderabadMetro #TeluguNews #EnrootOne,AUTO,ABP Desam,https://telugu.abplive.com/hyderabad-metro?utm_source=test,READY',
  '"ఇప్పటికే పోస్ట్ అయిన వార్త","ఇది ఇప్పటికే పబ్లిష్ అయిన వార్త కాబట్టి మళ్ళీ తీసుకోకూడదు. పూర్తి వివరాలు ఇక్కడ ఉన్నాయి కానీ స్టేటస్ POSTED గా ఉంది కాబట్టి స్కిప్ చేయాలి.","వార్త వివరణ ఇక్కడ ఉంది కానీ స్టేటస్ పోస్టెడ్.",#Telangana #EnrootOne,https://cdn.example.test/old.jpg,Eenadu,https://eenadu.net/old-story,POSTED'
].join('\n');

const parsedCsv = parseCsvRows(sampleCsv);
assert.equal(parsedCsv.length, 2);
const sheetStories = sheetRowsToStories(parsedCsv);
assert.equal(sheetStories.length, 1, 'Only READY rows should convert to stories');
assert.equal(sheetStories[0].sourceType, 'sheet_curator');
assert.equal(sheetStories[0].imageUrl, '', 'AUTO placeholder should leave imageUrl empty for resolver');
assert.equal(sheetStories[0].link, 'https://telugu.abplive.com/hyderabad-metro');
assert.ok(sheetStories[0].customHashtags.includes('#HyderabadMetro'));

// Exact cursor (sinceRow) skips already-processed rows without scanning from row 1
const cursorFiltered = sheetRowsToStories(parsedCsv, { sinceRow: 2, hasExactRowNumber: true });
assert.equal(cursorFiltered.length, 0, 'Rows <= sinceRow must be skipped cleanly when exact row numbers exist');

const sheetPolished = await formatStoryForPublish(sheetStories[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfg);
assert.equal(sheetPolished.aiUsed, false, 'Curated Sheet row with description should skip extra OpenAI tokens');
assert.ok(sheetPolished.socialCaption.includes('హైదరాబాద్ ప్రయాణికులకు గుడ్‌న్యూస్'), 'Curated post_description should flow into socialCaption');
assert.ok(sheetPolished.socialCaption.includes('#HyderabadMetro'), 'Curated hashtags should flow into socialCaption');
assert.ok(!sheetPolished.socialCaption.includes('https://'), 'Caption must not contain raw URLs');

const prioritizedSheet = rankStoriesByImportance([
  { id: 'rss-1', title: 'Regular RSS story', rssParagraphs: ['p1', 'p2'], imageUrl: 'https://cdn.example.test/a.jpg', publishedAt: new Date().toISOString() },
  sheetStories[0]
]);
assert.equal(prioritizedSheet[0].id, sheetStories[0].id, 'Curated Sheet story must rank above raw RSS fallback');

// 12. Strict pre-publish gatekeeper checks: wrong PNG dims, leaked URLs in caption, AUTO placeholder, Telugu script drop, & Stat length
const wrongDimPng = Buffer.from(validPngBuf);
wrongDimPng.writeUInt32BE(800, 16);
wrongDimPng.writeUInt32BE(800, 20);
const strictRejectGate = runQualityGate({
  story: { title: 'తెలంగాణలో కొత్త మెట్రో ప్రాజెక్టు', snippet: 'హైదరాబాద్ మెట్రో రెండో దశకు ప్రభుత్వం నిధులు మంజూరు చేసింది.' },
  cardData: {
    imageUrl: 'AUTO',
    headline: 'Hyderabad gets new metro corridor update today',
    summary: 'Officials announced that the state government will expand corridor routes across key areas today cleanly.',
    slides: [{ type: 'full-story', title: 'Full Story', body: 'Detailed factual coverage describing every corridor and station update cleanly with enough body characters to meet the minimum slide threshold cleanly across the post.', caption: 'Credits · Source: Eenadu' }]
  },
  socialCaption: 'Read full story at https://eenadu.net/test without enough hashtags #OnlyOne',
  files: [
    { fileName: 'slide-01.png', buffer: wrongDimPng },
    { fileName: 'slide-02.png', buffer: validPngBuf }
  ],
  skipRender: false
});
assert.equal(strictRejectGate.passed, false);
assert.ok(strictRejectGate.reasons.some(r => r.includes('Telugu story must keep Telugu script')));
assert.ok(strictRejectGate.reasons.some(r => r.includes('AUTO')));
assert.ok(strictRejectGate.reasons.some(r => r.includes('raw URL')));
assert.ok(strictRejectGate.reasons.some(r => r.includes('Credits attribution')));
assert.ok(strictRejectGate.reasons.some(r => r.includes('hashtags out of bounds')));
assert.ok(strictRejectGate.reasons.some(r => r.includes('expected 1080x1350')));

// Long Telugu sentence covers should fit cleanly with sentence termination (never blocked by trailing ellipsis)
const longTeluguLead = 'తెలంగాణ రాష్ట్రవ్యాప్తంగా గ్రామీణ యువత, మహిళా స్వయం సహాయక సంఘాలు మరియు స్థానిక స్టార్టప్‌లకు ఆధునిక సాంకేతిక శిక్షణ, సీడ్ ఫండింగ్ మరియు ప్రత్యక్ష మార్కెట్ అవకాశాలు కల్పించేందుకు ప్రత్యేక ఆవిష్కరణ కేంద్రాలను ఏర్పాటు చేస్తున్నట్లు రాష్ట్ర ప్రభుత్వం కీలక ప్రకటన విడుదల చేసింది.';
const cleanSentenceCover = M.fitCompleteSentences(longTeluguLead, ENGINE.LIMITS.summary);
assert.ok(cleanSentenceCover.length <= ENGINE.LIMITS.summary);
assert.ok(/[.!?।॥]$/.test(cleanSentenceCover), `Cover summary must terminate cleanly without ellipsis: ${cleanSentenceCover}`);

// Stat value limit should keep ₹11,536 కోట్లు intact (16 char cap)
const statData = ENGINE.normalizeData({ headline: 'Valid long test headline cleanly', statValue: '₹11,536 కోట్లు' });
assert.equal(statData.statValue, '₹11,536 కోట్లు');

// 13. Multi-stage image resolution & strict topic-first matching (never blind Charminar/Wikimedia guesswork)
assert.equal(
  buildCloudStockQuery({ title: 'హైదరాబాద్ నిమ్స్ ఆసుపత్రిలో కొత్త వైద్య సేవలు', snippet: 'రోగులకు మెరుగైన చికిత్స.' })?.query,
  'Hospital healthcare clinic India',
  'Hospital in Hyderabad must pick Hospital, never Hyderabad Charminar'
);
assert.equal(
  buildCloudStockQuery({ title: 'హైదరాబాద్‌లో భారీ వర్షం హెచ్చరిక', snippet: 'వాతావరణ శాఖ అలర్ట్.' })?.query,
  'Monsoon heavy rain clouds India',
  'Rain in Hyderabad must pick Monsoon Rain, never Hyderabad skyline'
);
assert.equal(
  buildCloudStockQuery({ title: 'ప్రతిపక్షాలపై సీఎం రేవంత్ రెడ్డి తీవ్ర విమర్శలు', snippet: 'రాజకీయ వ్యాఖ్యలు.' }),
  null,
  'Political speech without real photo must skip stock photos and use crisp text-first layout'
);

const pngFakeBytes = Buffer.concat([validPngBuf, Buffer.alloc(12000, 2)]);
const origResolveFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const sUrl = String(url);
  if (sUrl.includes('en.wikipedia.org')) {
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          query: {
            pages: {
              1: {
                pageimage: 'Hyderabad_Metro_train.jpg',
                thumbnail: {
                  source: 'https://upload.wikimedia.org/hyderabad-metro-clean.jpg',
                  width: 1200,
                  height: 800
                }
              }
            }
          }
        };
      }
    };
  }
  return {
    ok: true,
    status: 200,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
    async arrayBuffer() {
      return pngFakeBytes.buffer.slice(pngFakeBytes.byteOffset, pngFakeBytes.byteOffset + pngFakeBytes.byteLength);
    }
  };
};
try {
  const verifyCalls = [];
  const resolved = await resolveStoryMediaNode(
    {
      title: 'Hyderabad Metro expansion update',
      snippet: 'Metro corridor phase 2 work',
      imageUrl: 'https://cdn.example.test/gemini-bad-poster.jpg',
      publisher: 'ABP Desam'
    },
    {
      allowStockFallback: true,
      verifyVisualFn: async (dataUrl, opts) => {
        verifyCalls.push(opts?.strictOwnFallback ? 'strict' : 'gemini');
        if (verifyCalls.length === 1) return { suitable: false, reason: 'White-background poster graphic' };
        return { suitable: true, width: 1200, height: 800, colorBuckets: 85, stdLum: 42 };
      }
    }
  );
  assert.equal(resolved.sourceKind, 'stock_wikipedia');
  assert.ok(resolved.verificationLog.some(l => l.includes('Gemini image REJECTED')));
  assert.ok(resolved.verificationLog.some(l => l.includes('Own fallback VERIFIED')));
  assert.deepEqual(verifyCalls, ['gemini', 'strict']);

  // Strictly block stock fallback on sensitive beats (allowStockFallback: false)
  const sensitiveFallback = await resolveStoryMediaNode(
    {
      title: 'Road accident leaves 3 injured',
      snippet: 'Highway incident',
      imageUrl: 'https://cdn.example.test/gemini-bad-poster.jpg'
    },
    {
      allowStockFallback: false,
      verifyVisualFn: async () => ({ suitable: false, reason: 'Poster rejected' })
    }
  );
  assert.equal(sensitiveFallback.sourceKind, 'backdrop_only');
} finally {
  globalThis.fetch = origResolveFetch;
}

// 14. Dual-task configuration (Image Carousel vs 3.1s Video Reel) & MP4 Gatekeeper assertions
assert.equal(teluguCfg.postMode, 'carousel');
assert.equal(teluguCfg.imageStatusColumn, 'status');
assert.equal(teluguCfg.videoStatusColumn, 'video_status');
assert.equal(teluguCfg.videoDurationSeconds, 3.1);

const dualRows = [{
  _rowNumber: 10,
  headline: 'Metro Phase-2 Expansion Approved',
  full_article: 'తెలంగాణలో మెట్రో రైల్ విస్తరణకు సంబంధించి కీలక నిర్ణయం వెలువడింది.\n\nనగరంలో ట్రాఫిక్ రద్దీని తగ్గించేందుకు ప్రభుత్వం ప్రత్యేక ప్రణాళికలను అమలు చేస్తోంది. కొత్త మార్గాలపై అధికారులు నివేదికలు సిద్ధం చేస్తున్నారు. త్వరలో పనులు ప్రారంభం కానున్నాయి.',
  image_url: 'https://feeds.abplive.com/metro.jpg',
  source_name: 'ABP Desam',
  article_url: 'https://telugu.abplive.com/news/metro-dual-test',
  status: 'POSTED',
  video_status: 'READY'
}];
assert.equal(sheetRowsToStories(dualRows, { statusField: 'status' }).length, 0);
const videoReadyStories = sheetRowsToStories(dualRows, { statusField: 'video_status' });
assert.equal(videoReadyStories.length, 1);
assert.equal(videoReadyStories[0].statusField, 'video_status');

const badMp4 = Buffer.alloc(40000, 0);
const shortVideoGate = runQualityGate({
  story: items[0],
  cardData: polishedFallback.cardData,
  socialCaption: polishedFallback.socialCaption,
  files: [{ fileName: 'clip.mp4', buffer: badMp4, durationSeconds: 2.9 }],
  mode: 'video'
});
assert.equal(shortVideoGate.passed, false);
assert.ok(shortVideoGate.reasons.some(r => r.includes('ftyp')));
assert.ok(shortVideoGate.reasons.some(r => r.includes('3.0s minimum')));

const validMp4 = Buffer.alloc(40000, 0);
validMp4.write('ftyp', 4, 'ascii');
const goodVideoGate = runQualityGate({
  story: items[0],
  cardData: polishedFallback.cardData,
  socialCaption: polishedFallback.socialCaption,
  files: [{ fileName: 'clip.mp4', buffer: validMp4, durationSeconds: 3.1 }],
  mode: 'video'
});
assert.equal(goodVideoGate.passed, true, 'Valid 3.1s MP4 must pass video gatekeeper: ' + goodVideoGate.reasons.join('; '));

// 15. OpenAI gpt-image-2.5-flare ONLY (Low quality) priority & Excel/Stock fallback verification
assert.equal(teluguCfg.aiImagePrimary, false);
assert.equal(teluguCfg.aiImageModel, 'gpt-image-2.5-flare');
assert.equal(teluguCfg.aiImageQuality, 'low');
assert.equal(teluguCfg.aiImageSize, '1024x1024');

const sensitivePrompt = buildOpenAiImagePrompt({
  title: 'CM Revanth Reddy slams opposition remarks',
  snippet: 'Political rally in Telangana.',
  regionHint: 'telangana'
});
assert.ok(sensitivePrompt.includes('recognizable real political leaders'));

const mockJpgHdr = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x00, 0x04, 0x00, 0x03, 0x01, 0x11, 0x00]); // SOF0 1024x1024
const fakeAiJpgB64 = Buffer.concat([mockJpgHdr, Buffer.alloc(16000, 9)]).toString('base64');
let capturedOpenAiReq = null;
const origAiFetch = globalThis.fetch;
try {
  // 15a: When OpenAI succeeds, it wins OVER Excel imageUrl & Stock
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    if (sUrl.includes('api.openai.com/v1/images/generations')) {
      capturedOpenAiReq = JSON.parse(init.body || '{}');
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({ data: [{ b64_json: fakeAiJpgB64 }] });
        }
      };
    }
    throw new Error('Unexpected fetch during OpenAI primary test: ' + sUrl);
  };
  const aiPrimaryRes = await resolveStoryMediaNode(
    {
      title: 'Hyderabad Metro Phase 2 expansion approved',
      snippet: 'New corridor links airport cleanly.',
      imageUrl: 'https://feeds.abplive.com/metro.jpg',
      regionHint: 'telangana'
    },
    {
      openaiApiKey: 'test-sk-key',
      aiImageModel: teluguCfg.aiImageModel,
      aiImageQuality: teluguCfg.aiImageQuality,
      aiImageSize: teluguCfg.aiImageSize,
      allowStockFallback: true,
      verifyVisualFn: async () => ({ suitable: true, width: 1024, height: 1024, colorBuckets: 80, stdLum: 40 })
    }
  );
  assert.equal(aiPrimaryRes.sourceKind, 'ai_openai');
  assert.ok(aiPrimaryRes.imageUrl.startsWith('data:image/jpeg;base64,'));
  assert.equal(capturedOpenAiReq?.model, 'gpt-image-2.5-flare');
  assert.equal(capturedOpenAiReq?.quality, 'low');
  assert.equal(capturedOpenAiReq?.size, '1024x1024');
  assert.equal(capturedOpenAiReq?.output_format, 'jpeg');

  // 15b: Strict single-model rule — on HTTP 404 model_not_found, does NOT try gpt-image-2.6-flare or gpt-image-2; falls back straight to Excel
  let aiAttemptCount = 0;
  globalThis.fetch = async (url) => {
    const sUrl = String(url);
    if (sUrl.includes('api.openai.com/v1/images/generations')) {
      aiAttemptCount += 1;
      return {
        ok: false,
        status: 404,
        async text() { return JSON.stringify({ error: { message: 'Model not enabled' } }); }
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
      async arrayBuffer() { return pngFakeBytes; }
    };
  };
  const excelFallbackRes = await resolveStoryMediaNode(
    {
      title: 'Hyderabad Metro new coaches arrive',
      snippet: 'Coaches unloaded at Uppal depot.',
      imageUrl: 'https://cdn.example.test/excel-photo.png',
      regionHint: 'telangana'
    },
    {
      openaiApiKey: 'test-sk-key',
      allowStockFallback: true,
      verifyVisualFn: async () => ({ suitable: true, width: 1200, height: 800, colorBuckets: 75, stdLum: 35 })
    }
  );
  assert.equal(aiAttemptCount, 1);
  assert.equal(excelFallbackRes.sourceKind, 'news_image');
  assert.ok(excelFallbackRes.verificationLog.some(l => l.includes('OpenAI AI image FAILED')));

  // 15c: When OpenAI AND Excel fail, falls back cleanly to Net Stock (Wikipedia/Pexels)
  globalThis.fetch = async (url) => {
    const sUrl = String(url);
    if (sUrl.includes('api.openai.com/v1/images/generations')) {
      return {
        ok: false,
        status: 503,
        async text() { return JSON.stringify({ error: { message: 'Temporary error' } }); }
      };
    }
    if (sUrl.includes('cdn.example.test/broken-excel.jpg') || sUrl.includes('wsrv.nl')) {
      return { ok: false, status: 404, headers: { get: () => null }, async arrayBuffer() { return Buffer.alloc(0); } };
    }
    if (sUrl.includes('en.wikipedia.org')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            query: {
              pages: {
                1: {
                  pageimage: 'Hyderabad_Metro_train.jpg',
                  thumbnail: { source: 'https://upload.wikimedia.org/hyderabad-metro-stock.jpg', width: 1200, height: 800 }
                }
              }
            }
          };
        }
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
      async arrayBuffer() { return pngFakeBytes; }
    };
  };
  const stockFallbackRes = await resolveStoryMediaNode(
    {
      title: 'Hyderabad Metro adds express peak trains',
      snippet: 'More frequency on Miyapur-LB Nagar route.',
      imageUrl: 'https://cdn.example.test/broken-excel.jpg',
      regionHint: 'telangana'
    },
    {
      openaiApiKey: 'test-sk-key',
      allowStockFallback: true,
      verifyVisualFn: async () => ({ suitable: true, width: 1200, height: 800, colorBuckets: 80, stdLum: 42 })
    }
  );
  assert.equal(stockFallbackRes.sourceKind, 'stock_wikipedia');
} finally {
  globalThis.fetch = origAiFetch;
}

// 16. YouTube Shorts publisher (OAuth token refresh + resumable MP4 upload + title sanitization)
assert.equal(isYoutubeConfigured({}), false);
assert.equal(
  isYoutubeConfigured({ YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'csec', YOUTUBE_REFRESH_TOKEN: 'rtok' }),
  true
);
const longUnsafeTitle = 'Breaking <News> ' + 'తెలంగాణలో కొత్త ప్రాజెక్టుల ప్రారంభోత్సవం '.repeat(4);
const ytTitle = buildYoutubeShortTitle(longUnsafeTitle);
assert.ok(ytTitle.length <= 100, `YouTube title too long: ${ytTitle.length}`);
assert.ok(ytTitle.endsWith('#Shorts'));
assert.ok(!ytTitle.includes('<') && !ytTitle.includes('>'));

const origYtFetch = globalThis.fetch;
let ytInitBody = null;
let ytUploadedBytes = 0;
try {
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    if (sUrl.includes('oauth2.googleapis.com/token')) {
      return {
        ok: true,
        status: 200,
        async text() { return JSON.stringify({ access_token: 'yt_access_tok' }); }
      };
    }
    if (sUrl.includes('upload/youtube/v3/videos')) {
      ytInitBody = JSON.parse(init.body || '{}');
      return {
        ok: true,
        status: 200,
        headers: { get: (k) => (k.toLowerCase() === 'location' ? 'https://upload.youtube.test/session123' : null) },
        async text() { return ''; }
      };
    }
    if (sUrl === 'https://upload.youtube.test/session123') {
      ytUploadedBytes = init.body?.length || 0;
      return {
        ok: true,
        status: 200,
        async text() { return JSON.stringify({ id: 'yt_short_abc123' }); }
      };
    }
    throw new Error('Unexpected fetch during YouTube test: ' + sUrl);
  };
  const ytRes = await publishYoutubeShort({
    file: { fileName: 'clip.mp4', buffer: validMp4 },
    title: 'Hyderabad Metro Phase 2 <Update>',
    description: 'Full Telugu story summary\n\n#Telangana #Hyderabad',
    hashtags: ['#Telangana', '#Hyderabad', '#Metro'],
    clientId: 'cid',
    clientSecret: 'csec',
    refreshToken: 'rtok'
  });
  assert.equal(ytRes.id, 'yt_short_abc123');
  assert.equal(ytRes.url, 'https://youtube.com/shorts/yt_short_abc123');
  assert.equal(ytInitBody?.snippet?.categoryId, '25');
  assert.equal(ytInitBody?.status?.privacyStatus, 'public');
  assert.equal(ytUploadedBytes, validMp4.length);
} finally {
  globalThis.fetch = origYtFetch;
}

// 17. Cloudinary video_url isolation & automatic Carousel poster frame extraction
const videoSheetStories = sheetRowsToStories([
  {
    _rowNumber: 20,
    headline: 'హైదరాబాద్‌లోని ప్రధాన రహదారిపై భారీ వర్షంతో ట్రాఫిక్ జామ్',
    full_article: 'నగరంలో సాయంత్రం కురిసిన భారీ వర్షంతో ప్రధాన రహదారులపై నీరు నిలిచిపోయి వాహనదారులు తీవ్ర ఇబ్బందులు పడ్డారు.\n\nజీహెచ్ఎంసీ సహాయక బృందాలు రంగంలోకి దిగి నీటిని క్లియర్ చేస్తున్నాయి. ప్రత్యామ్నాయ మార్గాల గుండా వెళ్లాలని ట్రాఫిక్ పోలీసులు సూచించారు.',
    image_url: 'https://res.cloudinary.com/demo/video/upload/v123/wrong_in_image.mp4',
    video_url: 'https://res.cloudinary.com/demo/video/upload/v123/incident.mp4',
    source_name: 'EnrootOne Citizen',
    status: 'READY',
    video_status: 'READY'
  },
  {
    _rowNumber: 21,
    headline: 'తెలంగాణలో రైతు భరోసా నిధుల విడుదల ప్రక్రియ ప్రారంభం',
    full_article: 'రాష్ట్రవ్యాప్తంగా అర్హులైన రైతుల బ్యాంకు ఖాతాల్లో నిధులు జమ చేసే ప్రక్రియ వేగవంతమైంది.\n\nవ్యవసాయ శాఖ అధికారులు జిల్లాల వారీగా జాబితాలను పరిశీలించి పంపిణీని పర్యవేక్షిస్తున్నారు. రైతులకు ఇది ఎంతో ఉపయుక్తంగా ఉంటుందని తెలిపారు.',
    image_url: '',
    video_url: 'NONE',
    source_name: 'ABP Desam',
    status: 'READY',
    video_status: 'READY'
  }
], { statusField: 'video_status' });
assert.equal(videoSheetStories[0].videoUrl, 'https://res.cloudinary.com/demo/video/upload/v123/incident.mp4');
assert.equal(videoSheetStories[0].imageUrl, '', 'Video URL pasted into image_url must be rejected so image_url stays strictly images');
assert.equal(videoSheetStories[1].videoUrl, '', '"NONE" marker in video_url must leave videoUrl empty');

assert.equal(
  extractCloudinaryPosterUrl('https://res.cloudinary.com/demo/video/upload/v170000/incident.mov'),
  'https://res.cloudinary.com/demo/video/upload/so_1,f_jpg,q_auto/incident.jpg'
);

const origPosterFetch = globalThis.fetch;
let openAiCalledForVideoPoster = false;
try {
  globalThis.fetch = async (url) => {
    const sUrl = String(url);
    if (sUrl.includes('api.openai.com')) {
      openAiCalledForVideoPoster = true;
      throw new Error('OpenAI should not run when Cloudinary video poster succeeds');
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
      async arrayBuffer() { return pngFakeBytes; }
    };
  };
  const posterMedia = await resolveStoryMediaNode(videoSheetStories[0], {
    openaiApiKey: 'test-sk-key',
    allowVideoPoster: true,
    verifyVisualFn: async () => ({ suitable: true, width: 1200, height: 800, colorBuckets: 80, stdLum: 40 })
  });
  assert.equal(posterMedia.sourceKind, 'video_poster_frame');
  assert.equal(openAiCalledForVideoPoster, false);
} finally {
  globalThis.fetch = origPosterFetch;
}

// 18. Incident video_url with tiny/empty article & description passes gatekeeper without disturbance
const minimalSheetStories = sheetRowsToStories([
  {
    _rowNumber: 30,
    headline: 'హైదరాబాద్ ట్రాఫిక్ అప్‌డేట్: బేగంపేట్ వద్ద భారీ వర్షం',
    full_article: '',
    post_description: 'బేగంపేట్ రోడ్డుపై నీరు.',
    hashtags: '#Hyderabad #Rain',
    video_url: 'https://res.cloudinary.com/demo/video/upload/v123/short_clip.mp4',
    source_name: 'Citizen Clip',
    status: 'READY',
    video_status: 'READY'
  },
  {
    _rowNumber: 31,
    headline: 'హైదరాబాద్ సాధారణ వార్త చిన్న టెక్స్ట్',
    full_article: 'చిన్న టెక్స్ట్ మాత్రమే.',
    video_url: '',
    status: 'READY',
    video_status: 'READY'
  }
], { statusField: 'video_status' });
assert.equal(minimalSheetStories.length, 1, 'Only video_url row should pass without 120-char article minimum');
const minimalPolished = await formatStoryForPublish(
  minimalSheetStories[0],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'cloudinary_video', credit: 'Video: Citizen Clip' },
  REPO_ROOT,
  teluguCfg
);
const minimalVideoGate = runQualityGate({
  story: minimalSheetStories[0],
  cardData: minimalPolished.cardData,
  socialCaption: minimalPolished.socialCaption,
  files: [{ fileName: 'clip.mp4', buffer: validMp4, durationSeconds: 12.5 }],
  constraints: teluguCfg.constraints,
  mode: 'video'
});
assert.equal(minimalVideoGate.passed, true, 'Minimal-caption Cloudinary incident video must pass gatekeeper: ' + minimalVideoGate.reasons.join('; '));

// 19. Dual-row same-event test (Normal Carousel/3.1s row + Incident video_url row with NONE fields never drop or collide)
const twinEventRows = sheetRowsToStories([
  {
    _rowNumber: 40,
    headline: 'హైదరాబాద్ మెట్రో స్టేషన్ వద్ద నీరు నిలిచి ట్రాఫిక్ అంతరాయం',
    full_article: 'నగరంలో సాయంత్రం కురిసిన భారీ వర్షంతో ప్రధాన రహదారులపై నీరు నిలిచిపోయింది.\n\nజీహెచ్ఎంసీ బృందాలు రంగంలోకి దిగి నీటిని క్లియర్ చేస్తున్నాయి. ప్రయాణికులు ప్రత్యామ్నాయ మార్గాల్లో వెళ్లాలని పోలీసులు సూచించారు. దాదాపు గంట పాటు వాహనాలు నెమ్మదిగా కదిలాయి.',
    image_url: 'https://feeds.abplive.com/hyd-rain.jpg',
    source_name: 'ABP Desam',
    article_url: 'https://telugu.abplive.com/news/hyd-rain-metro-123',
    video_url: 'NONE',
    status: 'READY',
    video_status: 'READY'
  },
  {
    _rowNumber: 41,
    headline: 'హైదరాబాద్ మెట్రో స్టేషన్ వద్ద నీరు నిలిచి ట్రాఫిక్ అంతరాయం',
    full_article: 'NONE',
    image_url: 'NONE',
    post_description: 'NONE',
    source_name: 'NONE',
    article_url: 'https://telugu.abplive.com/news/hyd-rain-metro-123',
    video_url: 'https://res.cloudinary.com/demo/video/upload/v123/hyd_incident.mp4',
    status: 'READY',
    video_status: 'READY'
  }
], { statusField: 'video_status' });
assert.equal(twinEventRows.length, 2, 'Both normal and incident video rows must parse cleanly');
assert.notEqual(twinEventRows[0].id, twinEventRows[1].id, 'Video row must get distinct ID from non-video row even with same link');
assert.equal(twinEventRows[1].publisher, 'ABP Desam');
assert.equal(twinEventRows[1].customCaption, '');
assert.equal(twinEventRows[1].snippet, '');

const twinNoSrc = sheetRowsToStories([{
  _rowNumber: 42,
  headline: 'విజయవాడ బెంజ్ సర్కిల్ వద్ద వర్షపు నీరు',
  full_article: 'NONE',
  image_url: 'NONE',
  source_name: 'NONE',
  article_url: 'NONE',
  video_url: 'https://res.cloudinary.com/demo/video/upload/v123/vja_incident.mp4',
  status: 'READY',
  video_status: 'READY'
}], { statusField: 'video_status' });
assert.equal(twinNoSrc[0].publisher, 'EnrootOne Desk', 'NONE source_name with NONE link must clean to EnrootOne Desk');

const dedupFilteredTwin = filterFreshCandidates(twinEventRows, {
  seen: {},
  recentPublished: [{ title: twinEventRows[0].title, isIncidentVideo: false }],
  pendingItems: []
});
assert.equal(dedupFilteredTwin.length, 1);
assert.equal(Boolean(dedupFilteredTwin[0].videoUrl), true, 'Published normal 3.1s/carousel story must NOT suppress same-headline incident video_url row');

// 20. Source Cloudinary video URL -> public_id extraction for auto-deletion after successful publish
const parsedCloudAsset = extractCloudinaryAssetFromUrl(
  'https://res.cloudinary.com/dyoh3o8x8/video/upload/v1796903393/enrootone/bzi5fq4ku9s3lqezueex.mp4'
);
assert.deepEqual(parsedCloudAsset, {
  cloudName: 'dyoh3o8x8',
  resourceType: 'video',
  publicId: 'enrootone/bzi5fq4ku9s3lqezueex'
});

// 21. Editorial category & masthead policy checks covered cleanly in section 30 below.

// 22. Admin independent toggles for Carousel, 3.1s Static Video, and Incident Video Reels
assert.equal(isPostSubmodeEnabled({}, 'carousel'), true);
assert.equal(isPostSubmodeEnabled({}, 'video'), true);
assert.equal(isPostSubmodeEnabled({ carouselEnabled: false }, 'carousel'), false);
assert.equal(isPostSubmodeEnabled({ staticVideoEnabled: false, incidentVideoEnabled: false }, 'video'), false);
assert.equal(
  isPostSubmodeEnabled({ staticVideoEnabled: false, incidentVideoEnabled: true }, 'video', { videoUrl: '' }),
  false
);
assert.equal(
  isPostSubmodeEnabled({ staticVideoEnabled: false, incidentVideoEnabled: true }, 'video', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }),
  true
);
assert.equal(
  isPostSubmodeEnabled({ staticVideoEnabled: true, incidentVideoEnabled: false }, 'video', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }),
  false
);
assert.equal(
  isPostSubmodeEnabled({ staticVideoEnabled: true, incidentVideoEnabled: false }, 'video', { videoUrl: '' }),
  true
);

// 23. Sheet first_comment support, explicit NONE suppression, beat-matched caption hooks, and Meta auto-commenter
const commentRows = sheetRowsToStories([
  {
    _rowNumber: 50,
    headline: 'హైదరాబాద్ మెట్రో రెండో దశకు గ్రీన్ సిగ్నల్: 5 కొత్త కారిడార్లు!',
    full_article: 'హైదరాబాద్ మెట్రో రెండో దశలో భాగంగా ఐదు కొత్త కారిడార్ల నిర్మాణానికి ప్రభుత్వం ఆమోదం తెలిపింది.\n\nమొత్తం 76.4 కిలోమీటర్ల మేర నిర్మాణం జరగనుంది. శంషాబాద్ విమానాశ్రయం సహా ఐటీ కారిడార్‌కు మెరుగైన అనుసంధానం లభించనుంది.',
    first_comment: 'మీ రూట్‌లో మెట్రో స్టేషన్ ఎక్కడ వస్తే బాగుంటుంది? 👇',
    status: 'READY'
  },
  {
    _rowNumber: 51,
    headline: 'జాతీయ రహదారిపై రోడ్డు ప్రమాదం: ముగ్గురికి గాయాలు',
    full_article: 'నల్గొండ సమీపంలోని జాతీయ రహదారిపై ఉదయం జరిగిన రోడ్డు ప్రమాదంలో ముగ్గురు ప్రయాణికులు గాయపడ్డారు.\n\nపోలీసులు వెంటనే స్పందించి క్షతగాత్రులను సమీప ఆసుపత్రికి తరలించారు. ట్రాఫిక్ పునరుద్ధరణ చర్యలు చేపట్టారు.',
    first_comment: 'NONE',
    status: 'READY'
  }
]);
assert.equal(commentRows[0].firstComment, 'మీ రూట్‌లో మెట్రో స్టేషన్ ఎక్కడ వస్తే బాగుంటుంది? 👇');
assert.equal(commentRows[0].suppressFirstComment, false);
assert.equal(commentRows[1].firstComment, '');
assert.equal(commentRows[1].suppressFirstComment, true);

const metroPolished = await formatStoryForPublish(
  commentRows[0],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  teluguCfg
);
assert.equal(metroPolished.firstComment, 'మీ రూట్‌లో మెట్రో స్టేషన్ ఎక్కడ వస్తే బాగుంటుంది? 👇');
assert.ok(!metroPolished.socialCaption.startsWith('📍 TELANGANA:'), 'Fallback caption must lead with punchy hook without TELANGANA: prefix');

const tragicPolished = await formatStoryForPublish(
  commentRows[1],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  teluguCfg
);
assert.equal(tragicPolished.firstComment, '', 'Explicit NONE or STRICT_FACTUAL stories must suppress auto first-comment polls');

const origCommentFetch = globalThis.fetch;
const commentCalls = [];
try {
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    commentCalls.push({ url: sUrl, method: init.method || 'GET', body: String(init.body || '') });
    if (sUrl.includes('fields=access_token')) {
      return { ok: true, status: 200, async json() { return { access_token: 'page_tok_999' }; } };
    }
    return { ok: true, status: 200, async json() { return { id: 'comment_id_123' }; } };
  };
  const igCmt = await postInstagramFirstComment({ mediaId: 'ig_media_77', accessToken: 'tok_ig', message: 'మీ అభిప్రాయం? 👇' });
  const fbCmt = await postFacebookFirstComment({ postId: 'fb_post_88', fbPageId: 'page_11', accessToken: 'tok_fb', message: 'మీ అభిప్రాయం? 👇' });
  assert.equal(igCmt.id, 'comment_id_123');
  assert.equal(fbCmt.id, 'comment_id_123');
  assert.ok(commentCalls.some(c => c.url.includes('/ig_media_77/comments') && c.body.includes('access_token=tok_ig')));
  assert.ok(commentCalls.some(c => c.url.includes('/fb_post_88/comments') && c.body.includes('access_token=page_tok_999')));
} finally {
  globalThis.fetch = origCommentFetch;
}

// 24. Second channel (india - English Pan-India) config, credential isolation & beat-matched English engagement
const indiaCfg = await loadChannelConfig(REPO_ROOT, 'india');
assert.equal(indiaCfg.id, 'india');
assert.equal(indiaCfg.envPrefix, 'INDIA');
assert.equal(indiaCfg.defaultRegion?.code, 'india');
assert.equal(typeof indiaCfg.automationEnabled, 'boolean');
assert.equal(indiaCfg.carouselEnabled, true);
assert.equal(indiaCfg.staticVideoEnabled, false);
assert.equal(indiaCfg.incidentVideoEnabled, true);
assert.equal(indiaCfg.postingBrand, 'enrootone.india.news');
assert.equal(indiaCfg.fixedTemplate, 'post-001');
assert.deepEqual(indiaCfg.preferredTemplates, ['post-001']);
assert.equal(teluguCfg.fixedTemplate, 'post-001');

// YouTube Shorts credential isolation: telugu tokens must NEVER leak to india, and legacy TSAP secrets still work for telugu
assert.equal(
  isYoutubeConfigured({ YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'csec', YOUTUBE_REFRESH_TOKEN: 'telugu_ref' }, indiaCfg),
  false
);
assert.equal(
  isYoutubeConfigured({ YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'csec', YOUTUBE_REFRESH_TOKEN_TSAP: 'legacy_ref' }, teluguCfg),
  true
);
assert.equal(
  isYoutubeConfigured({ YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'csec', YOUTUBE_REFRESH_TOKEN_INDIA: 'india_ref' }, indiaCfg),
  true
);

// Beat-matched English comment question & brand handle
const indiaStory = sheetRowsToStories([{
  _rowNumber: 2,
  headline: 'RBI holds repo rate steady at 6.5%, signals liquidity support for banks',
  full_article: 'The Reserve Bank of India monetary policy committee kept the benchmark repo rate unchanged for the tenth consecutive meeting.\n\nOfficials cited steady GDP momentum while keeping a close watch on food inflation and global markets.',
  status: 'READY'
}])[0];
const indiaPolished = await formatStoryForPublish(
  indiaStory,
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  indiaCfg
);
assert.ok(indiaPolished.firstComment.includes('markets'), 'English RBI story should get finance/markets beat question');
assert.ok(indiaPolished.socialCaption.includes('@enrootone.india.news'), 'India caption should use @enrootone.india.news');

// 25. Restrained EnrootOne Red phrase highlight & clean renamed files verification
await import('../src/engine/design_tokens.js');
const D = globalThis.ENROOTONE_DESIGN;
assert.ok(D && typeof D.tokenizeHeadlineRuns === 'function');
const rainTeRuns = D.tokenizeHeadlineRuns('కోస్తా ఆంధ్రకు 2 రోజులు వర్షం సూచన! రాయలసీమ, ఏజెన్సీలో పొగమంచు అలర్ట్!');
assert.deepEqual(rainTeRuns.filter(t => t.highlighted).map(t => t.text), ['2', 'రోజులు', 'వర్షం', 'సూచన!']);
const kohliEnRuns = D.tokenizeHeadlineRuns('Record-Breaker Kohli Smashes 56th ODI Century as India Clinch Victory');
assert.deepEqual(kohliEnRuns.filter(t => t.highlighted).map(t => t.text), ['56th', 'ODI', 'Century']);
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/templates.html')), false, 'templates.html must be removed');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/card.html')), false, 'Legacy card.html must be removed');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src/studio')), false, 'Legacy src/studio must be removed');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'config/channels/ts-ap.json')), false, 'Legacy ts-ap.json must be removed');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/preview.html')), true, 'preview.html must exist');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'config/channels/telugu.json')), true, 'telugu.json must exist');

// 26. Editorial Multi-Category System (BREAKING / BIG STORY / ALERT / POLICY / TRENDING / EXCLUSIVE / SPOTLIGHT)
assert.deepEqual(D.CATEGORIES, ['BREAKING', 'BIG STORY', 'ALERT', 'POLICY', 'TRENDING', 'EXCLUSIVE', 'SPOTLIGHT']);
assert.equal(D.classifyEditorialCategory({ category: 'EXCLUSIVE', headline: 'Road accident update' }), 'EXCLUSIVE', 'Explicit category metadata must win');
assert.equal(D.classifyEditorialCategory({ headline: 'High Court seeks status report on municipal sanitation hearing' }).startsWith('BREAKING'), false, 'Passive court mention must NOT trigger BREAKING');
assert.equal(D.classifyEditorialCategory({ headline: 'Monthly household budget tips to manage festive spending' }).startsWith('EXCLUSIVE'), false, 'Routine budget mention must NOT trigger EXCLUSIVE');
assert.equal(D.classifyEditorialCategory({ headline: 'Viral stadium clip shows fans cheering cricketer autograph' }), 'TRENDING', 'Popular/viral story must stay TRENDING');
assert.equal(D.classifyEditorialCategory({ headline: 'Red Alert: Flash floods trigger evacuations across coastal districts' }), 'BREAKING');
assert.equal(D.classifyEditorialCategory({ headline: 'Exclusive Investigation: Audit reveals major highway cost escalation' }), 'EXCLUSIVE');
assert.equal(D.classifyEditorialCategory({ headline: 'SEBI Mandates Full Insurance & 30-Day Gold Replacement for ETF Vaults From Jan 7' }), 'POLICY');
assert.equal(D.classifyEditorialCategory({ headline: 'Rahul Gandhi offers prayers at Banke Bihari temple in Vrindavan' }), 'SPOTLIGHT');
assert.equal(D.classifyEditorialCategory({ headline: 'Pakistan Extends Airspace Ban on Indian Aircraft Till Jan 24' }), 'BIG STORY');
assert.equal(D.classifyEditorialCategory({ headline: 'హైదరాబాద్‌లో భారీ అగ్నిప్రమాదం — అప్రమత్తమైన ఫైర్ సిబ్బంది' }), 'BREAKING');

for (const cat of D.CATEGORIES) {
  const pal0 = D.resolveCategoryPalette(cat, 'sample-story-alpha');
  const pal1 = D.resolveCategoryPalette(cat, 'sample-story-alpha', { avoidVariantIndex: pal0.variantIndex });
  assert.equal(pal0.category, cat);
  assert.notEqual(pal1.variantIndex, pal0.variantIndex, `${cat} must rotate cleanly when avoiding repeated variant`);
  assert.ok(D.contrastRatio(pal0.ink, pal0.bg) >= 7.0, `${cat} primary ink contrast must pass >= 7:1`);
  assert.ok(D.contrastRatio(pal0.accent, pal0.bg) >= 4.5, `${cat} accent contrast must pass >= 4.5:1`);
}

const enBreakTypo = D.resolveTypographyTokens('BREAKING', 'India rate decision');
assert.ok(enBreakTypo.masthead.family.includes('Perandory'));
assert.equal(enBreakTypo.masthead.stretchToFit, true);
assert.equal(enBreakTypo.masthead.highlightTailChars, 3);
assert.ok(enBreakTypo.headline.family.includes('Playfair Display'));
assert.ok(D.resolveTypographyTokens('POLICY', 'SEBI mandates new rules').masthead.family.includes('Perandory'));
assert.ok(D.resolveTypographyTokens('BIG STORY', 'Pakistan airspace ban').masthead.highlightTailChars === 5);
assert.ok(D.resolveTypographyTokens('TRENDING', 'Kohli wins match').masthead.family.includes('Perandory'));
assert.ok(D.resolveTypographyTokens('EXCLUSIVE', 'New corridor approved').masthead.family.includes('Perandory'));
assert.equal(D.resolveTypographyTokens('BREAKING', 'ఏపీలో AI కార్యక్రమం!').script, 'mixed');
assert.ok(D.resolveTypographyTokens('BREAKING', 'ఏపీలో AI కార్యక్రమం!').headline.family.includes('Noto Sans Telugu'));

const sheetExclusive = sheetRowsToStories([{
  _rowNumber: 12,
  category: 'EXCLUSIVE',
  headline: 'Centre clears ₹24,000 Cr green corridor for industrial parks',
  full_article: 'The Union Cabinet cleared a ₹24,000 Crore clean manufacturing corridor spanning six industrial states.\n\nOfficials confirmed phase-one land acquisition begins next quarter with dedicated logistics hubs.',
  status: 'READY'
}])[0];
assert.equal(sheetExclusive.category, 'EXCLUSIVE');
const polishedExcl = await formatStoryForPublish(sheetExclusive, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, indiaCfg);
assert.equal(polishedExcl.cardData.category, 'EXCLUSIVE');

// 27. Facebook single-image publishing (Slide 1 only + existing socialCaption)
{
  const autopostSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/autopost.mjs'), 'utf8');
  assert.ok(autopostSrc.includes('publishFacebookSinglePhoto'), 'autopost.mjs must publish single photo to Facebook');
  assert.ok(!autopostSrc.includes('publishFacebookCarousel('), 'autopost.mjs must not call publishFacebookCarousel');

  const origFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', body: String(init.body || '') });
    if (String(url).includes('fields=access_token')) {
      return { ok: true, json: async () => ({ access_token: 'page-tok-1' }) };
    }
    return { ok: true, json: async () => ({ id: 'photo_99', post_id: 'page_1_post_99' }) };
  };
  try {
    const fbSingleRes = await publishFacebookSinglePhoto({
      fbPageId: 'page_1',
      accessToken: 'sys-tok',
      file: { fileName: 'slide-01.png', buffer: Buffer.from('png') },
      publicImageUrl: 'https://cdn.example.com/slide-01.png',
      caption: 'Headline summary\n#EnrootOne'
    });
    assert.equal(fbSingleRes.id, 'page_1_post_99');
    assert.equal(fbSingleRes.photoId, 'photo_99');
    assert.equal(calls.length, 2);
    assert.ok(calls[1].url.endsWith('/page_1/photos'));
    assert.ok(calls[1].body.includes('published=true'));
    assert.ok(calls[1].body.includes('slide-01.png'));
  } finally {
    globalThis.fetch = origFetch;
  }
}

// 28. Facebook Page Video Reels API (START -> UPLOAD -> FINISH -> status verification)
{
  const autopostSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/autopost.mjs'), 'utf8');
  assert.ok(autopostSrc.includes('publishFacebookReel('), 'autopost.mjs must call publishFacebookReel for video mode');

  const origFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || 'GET', headers: init.headers || {}, body: init.body });
    if (u.includes('fields=access_token')) {
      return { ok: true, json: async () => ({ access_token: 'page-tok-reels' }) };
    }
    if (u.endsWith('/page_1/video_reels')) {
      const bodyStr = String(init.body || '');
      if (bodyStr.includes('upload_phase=start')) {
        return { ok: true, json: async () => ({ video_id: 'vid_777', upload_url: 'https://rupload.facebook.com/video-upload/v21.0/vid_777' }) };
      }
      if (bodyStr.includes('upload_phase=finish')) {
        assert.ok(bodyStr.includes('video_id=vid_777'));
        assert.ok(bodyStr.includes('video_state=PUBLISHED'));
        return { ok: true, json: async () => ({ success: true, post_id: 'page_1_reel_888' }) };
      }
    }
    if (u.startsWith('https://rupload.facebook.com/video-upload/')) {
      assert.equal(init.headers?.Authorization, 'OAuth page-tok-reels');
      assert.equal(init.headers?.offset, '0');
      assert.equal(init.headers?.file_size, '8');
      return { ok: true, json: async () => ({ success: true }) };
    }
    if (u.includes('/vid_777?fields=status,permalink_url,published')) {
      return {
        ok: true,
        json: async () => ({
          published: true,
          permalink_url: 'https://www.facebook.com/reel/888',
          status: { video_status: 'ready', processing_phase: { status: 'complete' } }
        })
      };
    }
    throw new Error(`Unexpected fetch URL in FB Reel test: ${u}`);
  };
  try {
    const reelRes = await publishFacebookReel({
      fbPageId: 'page_1',
      accessToken: 'sys-tok',
      videoUrl: 'https://cdn.example.com/clip.mp4',
      file: { fileName: 'clip.mp4', buffer: Buffer.from('mp4bytes') },
      caption: 'Reel caption #EnrootOne'
    });
    assert.equal(reelRes.id, 'page_1_reel_888');
    assert.equal(reelRes.videoId, 'vid_777');
    assert.equal(reelRes.postId, 'page_1_reel_888');
    assert.equal(reelRes.status, 'ready');
    assert.equal(reelRes.published, true);
    assert.equal(reelRes.permalinkUrl, 'https://www.facebook.com/reel/888');
    assert.equal(calls.length, 5);
  } finally {
    globalThis.fetch = origFetch;
  }
}

// 29. Granular Geo/Beat/Audience Signal Engine & Platform-Specific Payloads (IG / FB / YouTube)
{
  const tirupatiStory = sheetRowsToStories([{
    _rowNumber: 60,
    headline: 'నేటి నుంచి తిరుమలలో టోకెన్ లేకుండానే వైకుంఠ ద్వార దర్శనం!',
    full_article: 'తిరుమల శ్రీవారి ఆలయంలో భక్తుల రద్దీ దృష్ట్యా టీటీడీ ప్రత్యేక ఏర్పాట్లు చేసింది.\n\nభక్తులు నేరుగా క్యూలైన్ల ద్వారా దర్శనం పొందేలా అధికారులు మార్పులు చేశారు.',
    published_at: new Date(Date.now() - 3600000).toISOString(),
    status: 'READY'
  }])[0];
  const tirupatiPolished = await formatStoryForPublish(tirupatiStory, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, teluguCfg);
  assert.equal(tirupatiPolished.locationSignals.city, 'Tirupati');
  assert.equal(tirupatiPolished.locationSignals.state, 'Andhra Pradesh');
  assert.equal(tirupatiPolished.locationSignals.language, 'te');
  assert.equal(tirupatiPolished.locationSignals.beatEn, 'Devotional & Heritage');
  assert.ok(tirupatiPolished.platformCaptions.instagram.includes('📍 Tirupati, Andhra Pradesh, India'));
  assert.ok(tirupatiPolished.platformCaptions.instagram.includes('Keywords:'));
  assert.ok(!tirupatiPolished.platformCaptions.facebook.includes('Keywords:'), 'FB caption must omit IG Keywords block');
  assert.ok(tirupatiPolished.platformCaptions.facebook.includes('📍 Tirupati, Andhra Pradesh, India'));
  const fbHashMatches = tirupatiPolished.platformCaptions.facebook.match(/#[A-Za-z0-9_\u0C00-\u0C7F]+/g) || [];
  assert.ok(fbHashMatches.length >= 1 && fbHashMatches.length <= 3, `FB hashtags must be compact (got ${fbHashMatches.length})`);
  assert.ok(tirupatiPolished.platformCaptions.youtubeTitle.endsWith('#Shorts'));
  assert.ok(tirupatiPolished.platformCaptions.youtubeDescription.includes('📍 Location: Tirupati, Andhra Pradesh, India'));
  assert.ok(tirupatiPolished.platformCaptions.youtubeTags.includes('Tirupati'));

  const kolkataStory = sheetRowsToStories([{
    _rowNumber: 61,
    headline: 'Bomb squad sweeps Kolkata Park Street after unattended bag scare',
    full_article: 'Kolkata police and bomb disposal units cordoned off a stretch of Park Street late evening after an unattended bag was spotted near a busy café.\n\nSecurity personnel cleared the area safely within forty minutes and restored normal traffic movement.',
    published_at: new Date(Date.now() - 3600000).toISOString(),
    status: 'READY'
  }])[0];
  const kolkataPolished = await formatStoryForPublish(kolkataStory, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, indiaCfg);
  assert.equal(kolkataPolished.locationSignals.city, 'Kolkata');
  assert.equal(kolkataPolished.locationSignals.state, 'West Bengal');
  assert.equal(kolkataPolished.locationSignals.language, 'en');
  assert.equal(kolkataPolished.locationSignals.audioLanguage, 'en-IN');
  assert.ok(!kolkataPolished.platformCaptions.instagram.includes('#NewDelhi'), 'Kolkata story must not be mislabeled #NewDelhi');
  assert.ok(kolkataPolished.platformCaptions.instagram.includes('#Kolkata'));

  // YouTube recordingDetails + defaultLanguage verification
  const origFetch = globalThis.fetch;
  let capturedYtUrl = '';
  let capturedYtBody = null;
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    if (sUrl.includes('oauth2.googleapis.com/token')) {
      return { ok: true, status: 200, async text() { return JSON.stringify({ access_token: 'tok_yt' }); } };
    }
    if (sUrl.includes('upload/youtube/v3/videos')) {
      capturedYtUrl = sUrl;
      capturedYtBody = JSON.parse(init.body || '{}');
      return {
        ok: true,
        status: 200,
        headers: { get: k => (k.toLowerCase() === 'location' ? 'https://upload.youtube.test/geo1' : null) },
        async text() { return ''; }
      };
    }
    if (sUrl === 'https://upload.youtube.test/geo1') {
      return { ok: true, status: 200, async text() { return JSON.stringify({ id: 'yt_geo_1' }); } };
    }
    throw new Error(`Unexpected URL in geo YouTube test: ${sUrl}`);
  };
  try {
    const validMp4 = Buffer.alloc(12000, 1);
    const ytGeoRes = await publishYoutubeShort({
      file: { fileName: 'clip.mp4', buffer: validMp4 },
      title: kolkataPolished.platformCaptions.youtubeTitle,
      description: kolkataPolished.platformCaptions.youtubeDescription,
      hashtags: kolkataPolished.platformCaptions.youtubeTags,
      defaultLanguage: kolkataPolished.locationSignals.language,
      defaultAudioLanguage: kolkataPolished.locationSignals.audioLanguage,
      location: { latitude: kolkataPolished.locationSignals.latitude, longitude: kolkataPolished.locationSignals.longitude },
      recordingDate: kolkataStory.publishedAt,
      clientId: 'cid',
      clientSecret: 'csec',
      refreshToken: 'rtok',
      channel: indiaCfg
    });
    assert.equal(ytGeoRes.id, 'yt_geo_1');
    assert.ok(capturedYtUrl.includes('part=snippet,status,recordingDetails'));
    assert.equal(capturedYtBody?.snippet?.defaultLanguage, 'en');
    assert.equal(capturedYtBody?.snippet?.defaultAudioLanguage, 'en-IN');
    assert.equal(capturedYtBody?.recordingDetails?.location?.latitude, 22.5726);
    assert.equal(capturedYtBody?.recordingDetails?.location?.longitude, 88.3639);
    assert.ok(capturedYtBody?.recordingDetails?.recordingDate);
  } finally {
    globalThis.fetch = origFetch;
  }

  // Instagram Reel location_id safe fallback + FB Reel title + videoId comment fix
  const { publishInstagramReel } = await import('../src/automation/meta_publisher.mjs');
  const igCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    const bodyStr = String(init.body || '');
    igCalls.push({ url: sUrl, body: bodyStr });
    if (sUrl.endsWith('/ig_1/media')) {
      if (bodyStr.includes('location_id=bad_loc')) {
        return { ok: false, status: 400, json: async () => ({ error: { message: 'INSTAGRAM_PLATFORM_API__INVALID_LOCATION_ID' } }) };
      }
      return { ok: true, status: 200, json: async () => ({ id: 'ig_cont_1' }) };
    }
    if (sUrl.includes('/ig_cont_1?fields=status_code')) {
      return { ok: true, status: 200, json: async () => ({ status_code: 'FINISHED' }) };
    }
    if (sUrl.endsWith('/ig_1/media_publish')) {
      return { ok: true, status: 200, json: async () => ({ id: 'ig_pub_1' }) };
    }
    if (sUrl.includes('fields=access_token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'page_tok_cmt' }) };
    }
    if (sUrl.endsWith('/vid_node_99/comments')) {
      return { ok: true, status: 200, json: async () => ({ id: 'fb_cmt_99' }) };
    }
    throw new Error(`Unexpected URL in IG fallback test: ${sUrl}`);
  };
  try {
    const igLocRes = await publishInstagramReel({
      igUserId: 'ig_1',
      accessToken: 'tok_1',
      videoUrl: 'https://cdn.example.com/reel.mp4',
      caption: 'Test Reel',
      locationId: 'bad_loc'
    });
    assert.equal(igLocRes.id, 'ig_pub_1');
    assert.ok(igCalls.some(c => c.body.includes('location_id=bad_loc')));
    assert.ok(igCalls.some(c => c.url.endsWith('/ig_1/media') && !c.body.includes('location_id=')), 'Must retry cleanly without bad location_id');

    const fbReelCmt = await postFacebookFirstComment({
      postId: '122144188155455582',
      videoId: 'vid_node_99',
      fbPageId: 'page_1',
      accessToken: 'sys_tok',
      message: 'What do you think?'
    });
    assert.equal(fbReelCmt.id, 'fb_cmt_99');
  } finally {
    globalThis.fetch = origFetch;
  }
}

// 30. Full 9:16 Center-Focus Cinema Reels & Automatic Masthead Visibility Policy
{
  const portraitPan = computeCenterFocusTransform({ srcWidth: 1080, srcHeight: 1920, outWidth: 1080, outHeight: 1920, focusX: 0.50 });
  assert.equal(portraitPan.scaledW, 1080);
  assert.equal(portraitPan.scaledH, 1920);
  assert.equal(portraitPan.translateX, 0);

  const wideCenter = computeCenterFocusTransform({ srcWidth: 1280, srcHeight: 720, outWidth: 1080, outHeight: 1920, focusX: 0.50 });
  assert.equal(wideCenter.scaledH, 1920);
  assert.ok(wideCenter.scaledW > 3000);
  assert.ok(wideCenter.translateX < 0 && wideCenter.translateX >= -wideCenter.maxPanX);

  const squareLeft = computeCenterFocusTransform({ srcWidth: 1080, srcHeight: 1080, outWidth: 1080, outHeight: 1920, focusX: 0.25 });
  assert.equal(squareLeft.scaledH, 1920);
  assert.equal(squareLeft.translateX, 0, 'Left boundary clamp must prevent black edge gaps');

  assert.equal(interpolateFocusX(1.5, [{ tSec: 0, xFrac: 0.4 }, { tSec: 2, xFrac: 0.6 }]), 0.55);
  assert.equal(interpolateFocusX(0, null), 0.50);

  // Synthetic RGB saliency test: strong vertical edge stripe on right side (~x=120 of 160) should pull focus gently toward right while staying damped
  const w = 160, h = 90;
  const rgb = Buffer.alloc(w * h * 3, 20);
  for (let y = 20; y < 65; y++) {
    for (let x = 115; x <= 125; x++) {
      const idx = (y * w + x) * 3;
      rgb[idx] = 240;
      rgb[idx + 1] = 240;
      rgb[idx + 2] = 240;
    }
  }
  const kf = computeCenterFocusKeyframesFromRgb({ rawRgb: rgb, frameW: w, frameH: h, sampleFps: 1 });
  assert.equal(kf.length, 1);
  assert.ok(kf[0].xFrac > 0.50 && kf[0].xFrac <= 0.66, `Center-anchored focus must drift mildly (got ${kf[0].xFrac})`);

  // Masthead policy: raw viral CCTV/temple clips hide large title; breaking/policy keep title
  assert.equal(resolveVideoMastheadVisibility({ category: 'TRENDING', headline: '4 సెకన్ల ముందే సింహాన్ని పసిగట్టి పరుగెత్తిన ఆవు! షాకింగ్ CCTV', hasVideo: true }), false);
  assert.equal(resolveVideoMastheadVisibility({ category: 'SPOTLIGHT', headline: 'తిరుమల శ్రీవారి సన్నిధిలో సింగర్ సునీత!', hasVideo: true }), false);
  assert.equal(resolveVideoMastheadVisibility({ category: 'BREAKING', headline: 'Red Alert: Flash floods hit coastal districts', hasVideo: true }), true);
  assert.equal(resolveVideoMastheadVisibility({ category: 'TRENDING', headline: 'SEBI mandates 100% insurance for gold ETF vaults', hasVideo: true }), true);
  assert.equal(resolveVideoMastheadVisibility({ category: 'TRENDING', headline: 'Viral stadium clip', hasVideo: true, showCategoryMasthead: true }), true);

  // Clean 9:16 Cinema-only pipeline: legacy boxed fallback removed
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src/video/LegacyBoxedReelComposition.jsx')), false, 'Removed legacy boxed fallback must stay deleted');
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/fonts/AnekTelugu-VariableFont_wdth,wght.ttf')), true, 'Anek Telugu font must stay bundled');
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/fonts/NotoSansTelugu-VariableFont_wdth,wght.ttf')), true, 'Noto Sans Telugu font must stay bundled');
}

// 31. Parallel Cloudinary uploads with partial-failure orphan cleanup
{
  const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
  const prevKey = process.env.CLOUDINARY_API_KEY;
  const prevSecret = process.env.CLOUDINARY_API_SECRET;
  const prevFetch = globalThis.fetch;
  process.env.CLOUDINARY_CLOUD_NAME = 'demo_cloud';
  process.env.CLOUDINARY_API_KEY = 'demo_key';
  process.env.CLOUDINARY_API_SECRET = 'demo_secret';

  try {
    let uploadIdx = 0;
    const destroyedIds = [];
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith('/image/destroy')) {
        const pid = init?.body?.get?.('public_id');
        if (pid) destroyedIds.push(pid);
        return new Response(JSON.stringify({ result: 'ok' }), { status: 200 });
      }
      uploadIdx += 1;
      if (uploadIdx >= 2) {
        return new Response(JSON.stringify({ error: { message: 'transient error' } }), { status: 500 });
      }
      return new Response(JSON.stringify({
        secure_url: `https://res.cloudinary.com/demo_cloud/image/upload/v1/slide_${uploadIdx}.png`,
        public_id: `enrootone_temp/slide_${uploadIdx}`
      }), { status: 200 });
    };

    const slides = [
      { fileName: 'slide-01.png', buffer: Buffer.from([1, 2, 3]) },
      { fileName: 'slide-02.png', buffer: Buffer.from([4, 5, 6]) }
    ];
    await assert.rejects(() => uploadTempPngsToCloudinary(slides, 'enrootone_temp'), /transient error/);
    assert.deepEqual(destroyedIds, ['enrootone_temp/slide_1'], 'Succeeded upload in partial batch must be cleaned up');

    uploadIdx = 0;
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/image/destroy')) {
        return new Response(JSON.stringify({ result: 'ok' }), { status: 200 });
      }
      uploadIdx += 1;
      return new Response(JSON.stringify({
        secure_url: `https://res.cloudinary.com/demo_cloud/image/upload/v1/ok_${uploadIdx}.png`,
        public_id: `enrootone_temp/ok_${uploadIdx}`
      }), { status: 200 });
    };
    const ok = await uploadTempPngsToCloudinary(slides, 'enrootone_temp');
    assert.equal(ok.length, 2);
    assert.equal(await destroyCloudinaryAssets(ok), 2);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevCloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME; else process.env.CLOUDINARY_CLOUD_NAME = prevCloud;
    if (prevKey === undefined) delete process.env.CLOUDINARY_API_KEY; else process.env.CLOUDINARY_API_KEY = prevKey;
    if (prevSecret === undefined) delete process.env.CLOUDINARY_API_SECRET; else process.env.CLOUDINARY_API_SECRET = prevSecret;
  }
}

// 32. Shared .env loader, Growth Snapshot 2-speed checkpoints, A/B evaluator, and skill files
{
  const tmpEnv = path.join(os.tmpdir(), `enrootone-env-${Date.now()}.env`);
  fs.writeFileSync(tmpEnv, 'TEST_ENV_ONE=alpha\nTEST_ENV_QUOTED="beta gamma"\n', 'utf8');
  const prevOne = process.env.TEST_ENV_ONE;
  const prevQuoted = process.env.TEST_ENV_QUOTED;
  process.env.TEST_ENV_ONE = 'keep-existing';
  delete process.env.TEST_ENV_QUOTED;
  try {
    const loaded = await loadLocalEnv(tmpEnv);
    assert.equal(loaded, true);
    assert.equal(process.env.TEST_ENV_ONE, 'keep-existing', 'Existing env must not be overwritten');
    assert.equal(process.env.TEST_ENV_QUOTED, 'beta gamma');
  } finally {
    fs.unlinkSync(tmpEnv);
    if (prevOne === undefined) delete process.env.TEST_ENV_ONE; else process.env.TEST_ENV_ONE = prevOne;
    if (prevQuoted === undefined) delete process.env.TEST_ENV_QUOTED; else process.env.TEST_ENV_QUOTED = prevQuoted;
  }

  const teCreds = resolveChannelCredentials({ id: 'telugu', envPrefix: 'TELUGU' }, {
    META_PAGE_ACCESS_TOKEN_TSAP: 'tok_tsap',
    META_PAGE_ACCESS_TOKEN_TELUGU: 'tok_telugu',
    META_IG_USER_ID_TSAP: 'ig_tsap'
  });
  assert.equal(teCreds.accessToken, 'tok_telugu');
  assert.equal(teCreds.igUserId, 'ig_tsap');
  assert.equal(resolveChannelSheetSource({ id: 'telugu', envPrefix: 'TELUGU' }, { SHEET_ID_TSAP: 'sh_tsap' }).sheetId, 'sh_tsap');

  assert.deepEqual(parseSnapshotFlags([]), { days: 7, full: false, channel: 'all', includeQueue: true });
  assert.deepEqual(parseSnapshotFlags(['--days=30', '--channel=ts-ap', '--no-queue']), { days: 30, full: true, channel: 'telugu', includeQueue: false });
  assert.equal(resolveCheckpointBucket(24), 'h24');
  assert.equal(resolveCheckpointBucket(72), 'h72');
  assert.equal(resolveCheckpointBucket(168), 'd7');
  assert.equal(resolveCheckpointBucket(720), 'd30');

  const now = Date.now();
  const hist = { version: 1, accounts: {}, posts: {} };
  mergeRecipesIntoHistory(hist, [
    { id: 's_a1', title: 'A1 reel', category: 'BREAKING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_a1', at: now - 96 * 3600000 },
    { id: 's_a2', title: 'A2 reel', category: 'BREAKING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_a2', at: now - 96 * 3600000 },
    { id: 's_a3', title: 'A3 reel', category: 'BREAKING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_a3', at: now - 96 * 3600000 },
    { id: 's_b1', title: 'B1 reel', category: 'TRENDING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_b1', at: now - 96 * 3600000 },
    { id: 's_b2', title: 'B2 reel', category: 'TRENDING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_b2', at: now - 96 * 3600000 },
    { id: 's_b3', title: 'B3 reel', category: 'TRENDING', mode: 'video', isIncidentVideo: true, instagramId: 'ig_b3', at: now - 96 * 3600000 },
    { id: 's_old', title: 'Old settled reel', mode: 'video', isIncidentVideo: true, instagramId: 'ig_old', at: now - 20 * 86400000 }
  ], 'telugu', 'video');

  const settledOld = hist.posts['telugu:s_old'];
  assert.equal(shouldFetchPostDetail(settledOld, { cutoffMs: now - 7 * 86400000, nowMs: now }), false, 'Old >14d post outside window skips detail fetch');
  assert.equal(shouldFetchPostDetail(settledOld, { cutoffMs: now - 7 * 86400000, forceFull: true, nowMs: now }), true, 'Full scan refreshes all');
  assert.equal(shouldFetchPostDetail(settledOld, { cutoffMs: now - 7 * 86400000, activeExperimentIds: new Set(['s_old']), nowMs: now }), true, 'Active A/B post stays scanned');

  for (const [id, views, shares] of [['ig_a1', 2400, 36], ['ig_a2', 2600, 40], ['ig_a3', 2800, 42]]) {
    const rec = matchOrCreateHistoryPost(hist, 'telugu', 'ig', { id, mediaType: 'REELS', createdAt: new Date(now - 96 * 3600000).toISOString() });
    recordPlatformSnapshot(rec, 'ig_reel', { status: 'ok', views, reach: views - 200, shares, saved: 10 }, now);
  }
  for (const [id, views, shares] of [['ig_b1', 400, 2], ['ig_b2', 500, 3], ['ig_b3', 450, 2]]) {
    const rec = matchOrCreateHistoryPost(hist, 'telugu', 'ig', { id, mediaType: 'REELS', createdAt: new Date(now - 96 * 3600000).toISOString() });
    recordPlatformSnapshot(rec, 'ig_reel', { status: 'ok', views, reach: views - 50, shares, saved: 1 }, now);
  }
  const unavailableRec = matchOrCreateHistoryPost(hist, 'telugu', 'yt_short', { id: 'yt_1', createdAt: new Date(now - 2 * 86400000).toISOString(), title: 'YT check' });
  recordPlatformSnapshot(unavailableRec, 'yt_short', { status: 'unavailable', error: 'insufficient scopes' }, now);

  const fmtSummary = computeFormatSummary(hist, 'telugu', now - 7 * 86400000);
  assert.equal(fmtSummary.ig_reel.medianViews, 1450);
  assert.equal(fmtSummary.yt_short.unavailableCount, 1);
  assert.equal(fmtSummary.yt_short.zeroViewsCount, 0, 'API error must never count as zero views');

  const abEval = evaluateExperiments({
    experiments: [{
      id: 'exp-1',
      name: 'Masthead Test',
      status: 'active',
      metricSlot: 'ig_reel',
      minSamplePerVariant: 3,
      minSettleHours: 72,
      variants: { A_clean: ['s_a1', 's_a2', 's_a3'], B_title: ['s_b1', 's_b2', 's_b3'] }
    }]
  }, hist, now);
  assert.equal(abEval[0].readyToJudge, true);
  assert.equal(abEval[0].leadingVariant, 'A_clean');

  const vidCandidate = scoreQueueCandidate({ id: 'q1', title: '4 సెకన్ల ముందే సింహాన్ని చూసిన ఆవు! షాకింగ్ CCTV', videoUrl: 'https://res.cloudinary.com/d/video/upload/v1/a.mp4' }, teluguCfg);
  assert.equal(vidCandidate.recommendedFormat, 'REEL_AND_SHORT');
  assert.ok(vidCandidate.score >= 70);

  for (const requiredFile of [
    'GEMINI.md',
    'scripts/growth_snapshot.mjs',
    'scripts/resolve_meta_locations.mjs',
    'src/automation/env_loader.mjs',
    'src/automation/reach_router.mjs',
    'data/growth/history.json',
    'data/growth/experiments.json',
    'data/growth/learnings.json',
    '.agents/skills/growth/references/platform-algorithms.md',
    '.agents/skills/growth/references/ab-testing-rubric.md',
    '.agents/skills/growth/references/viral-hook-patterns.md'
  ]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, requiredFile)), true, `Required growth system file must exist: ${requiredFile}`);
  }
  assert.equal(fs.existsSync(path.join(REPO_ROOT, '.agents/skills/enrootone-research-growth')), false, 'Old long skill folder must stay replaced by /growth');
  for (const slashName of ['growth', 'audit', 'queue', 'ab-test', 'boost-hooks', 'preview-check', 'setup-check']) {
    const skillPath = path.join(REPO_ROOT, '.agents/skills', slashName, 'SKILL.md');
    assert.equal(fs.existsSync(skillPath), true, `Slash skill SKILL.md must exist: /${slashName}`);
    const body = fs.readFileSync(skillPath, 'utf8');
    assert.match(body, new RegExp(`^---[\\s\\S]*?name:\\s*${slashName}\\b[\\s\\S]*?description:\\s*\\S+`, 'm'), `Valid frontmatter required for /${slashName}`);
  }
}

// 33. Phase 2 Reach Architecture: 0-3s Hook Trimmer, FB Compound Comment Fallback, Place Matcher, & Router
{
  // 33a: Audio hook trim only skips silent >=1.5s intros and never cuts short (<10s) or speech-at-zero clips
  assert.equal(computeSmartHookStartSec({ durationSeconds: 9.0, hasAudio: true, leadingSilenceSec: 3.0 }), 0);
  assert.equal(computeSmartHookStartSec({ durationSeconds: 20.0, hasAudio: true, leadingSilenceSec: 0.4 }), 0);
  assert.equal(computeSmartHookStartSec({ durationSeconds: 20.0, hasAudio: true, leadingSilenceSec: 2.8 }), 2.5);

  // 33b: Silent CCTV RGB motion jump at frame 3 (3 seconds in) skips static lead cleanly
  const w = 160, h = 90, frames = 7;
  const rgb = Buffer.alloc(frames * w * h * 3, 25);
  for (let f = 3; f < frames; f++) {
    const base = f * w * h * 3;
    for (let y = 20; y < 70; y++) {
      for (let x = 30; x < 130; x++) {
        const idx = base + (y * w + x) * 3;
        rgb[idx] = f % 2 === 1 ? 220 : 40;
        rgb[idx + 1] = f % 2 === 1 ? 220 : 40;
        rgb[idx + 2] = f % 2 === 1 ? 220 : 40;
      }
    }
  }
  const silentTrim = computeSmartHookStartSec({ rawRgb: rgb, frameW: w, frameH: h, sampleFps: 1, durationSeconds: 18.0, hasAudio: false });
  assert.equal(silentTrim, 2.5);

  // 33c: Reach router ranks high-curiosity/stat story ahead and filters weak unillustrated FB Feed when enabled
  const filler = { id: 'w1', title: 'Routine civic department notice issued', rssParagraphs: ['Short desk memo.'] };
  const strong = { id: 's1', title: 'Hyderabad Metro saves ₹25 Cr in power upgrade!', imageUrl: 'https://cdn.example/m.jpg', rssParagraphs: ['Para 1. '.repeat(80)] };
  const reranked = rankStoriesForReach([filler, strong], { channel: teluguCfg });
  assert.equal(reranked[0].id, 's1');
  assert.equal(shouldPublishToFacebookFeed({ story: filler, channel: { filterWeakFbFeed: true, minFbFeedScore: 44 }, mode: 'carousel' }).allow, false);
  assert.equal(shouldPublishToFacebookFeed({ story: strong, channel: { filterWeakFbFeed: true, minFbFeedScore: 44 }, mode: 'carousel' }).allow, true);
  assert.equal(pickChannelMaxReelSeconds({ maxReelSeconds: 38 }, {}), 38);

  // 33d: Place candidate scorer picks exact city in India
  const pickedPlace = pickBestPlaceMatch([
    { id: '999', name: 'Hyderabad Cafe', location: { city: 'Hyderabad', state: 'Telangana', country: 'India' }, checkins: 50 },
    { id: '101', name: 'Hyderabad', location: { city: 'Hyderabad', state: 'Telangana', country: 'India' }, checkins: 900000 }
  ], { query: 'Hyderabad', state: 'Telangana' });
  assert.equal(pickedPlace?.id, '101');

  // 33e: FB first-comment retries compound ${pageId}_${postId} cleanly after videoId/bare failure
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const sUrl = String(url);
    if (sUrl.includes('fields=access_token')) return new Response(JSON.stringify({ access_token: 'pg_tok' }), { status: 200 });
    if (sUrl.endsWith('/vid_bad/comments')) return new Response(JSON.stringify({ error: { message: 'unsupported video comment' } }), { status: 400 });
    if (sUrl.endsWith('/1340993485760400_122144188155455582/comments')) return new Response(JSON.stringify({ id: 'cmt_compound_1' }), { status: 200 });
    throw new Error(`Unexpected URL ${sUrl}`);
  };
  try {
    const cmt = await postFacebookFirstComment({ postId: '122144188155455582', videoId: 'vid_bad', fbPageId: '1340993485760400', accessToken: 'tok', message: 'Share!' });
    assert.equal(cmt.id, 'cmt_compound_1');
    assert.equal(cmt.targetId, '1340993485760400_122144188155455582');
  } finally {
    globalThis.fetch = prevFetch;
  }
}

// 34. Telugu 28-column Sheet schema, routing, platform SEO, & closed-loop metrics sync
{
  const validArticle = 'తిరుమల భక్తుల కోసం టీటీడీ కీలక నిర్ణయం ప్రకటించింది. ప్రధాన ఆలయాల్లో ఆన్‌లైన్ స్లాటెడ్ దర్శనం ద్వారా క్యూలైన్ల నిరీక్షణ సమయాన్ని తగ్గించేందుకు ప్రత్యేక ఏర్పాట్లు చేశారు.\n\nభక్తులు తమ మొబైల్ ద్వారా సులభంగా స్లాట్ బుక్ చేసుకోవచ్చని అధికారులు తెలిపారు. వయోవృద్ధులు, దివ్యాంగుల కోసం ప్రత్యేక ప్రవేశ మార్గాలు కూడా సిద్ధం చేసినట్లు వివరించారు. రాష్ట్రవ్యాప్తంగా వచ్చే భక్తులకు అన్నప్రసాదం, తాగునీటి వసతులు మెరుగుపరిచారు.';
  const extStories = sheetRowsToStories([{
    _rowNumber: 2,
    headline: 'తిరుమల భక్తులకు గుడ్ న్యూస్.. స్లాటెడ్ దర్శనం షురూ',
    full_article: validArticle,
    post_description: 'తిరుమలలో భక్తులకు వేగవంతమైన దర్శనం!',
    hashtags: '#Tirumala #TTD #TeluguNews',
    source_name: 'Eenadu',
    article_url: 'https://www.eenadu.net/test-ttd-slotted',
    status: 'READY',
    video_status: 'N/A',
    first_comment: 'మీరు ఎప్పుడు తిరుమల వెళ్తున్నారు?',
    kicker_title: 'EXCLUSIVE',
    highlight_words: 'స్లాటెడ్ దర్శనం',
    yt_title: 'Tirumala Slotted Darshan New Update | తిరుమల దర్శనం',
    location: 'Tirupati',
    beat: 'Devotional & Tirumala',
    keywords: 'Tirumala Darshan, TTD Update, తిరుమల దర్శనం, Tirupati News',
    virality_angle: 'STRICT_FACTUAL',
    format_target: 'CAROUSEL_ONLY',
    priority: '1-URGENT',
    ab_variant: 'EXP_T2_A',
    created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
  }, {
    _rowNumber: 3,
    headline: 'సాధారణ డెస్క్ నోటీసు అప్‌డేట్',
    full_article: validArticle,
    article_url: 'https://www.eenadu.net/test-filler',
    status: 'READY',
    priority: '4-FILLER',
    format_target: 'REEL_ONLY',
    created_at: new Date(Date.now() - 60000).toISOString()
  }]);

  assert.equal(extStories.length, 2);
  assert.equal(extStories[0].kicker, 'EXCLUSIVE');
  assert.equal(extStories[0].sheetLocation, 'Tirupati');
  assert.equal(extStories[0].priorityRank, 1);
  assert.equal(extStories[0].formatTarget, 'CAROUSEL_ONLY');
  assert.equal(extStories[0].abVariant, 'EXP_T2_A');
  assert.equal(extStories[0].hasExplicitTimestamp, true);

  assert.equal(isPostSubmodeEnabled(teluguCfg, 'carousel', extStories[0]), true);
  assert.equal(isPostSubmodeEnabled(teluguCfg, 'video', extStories[0]), false, 'CAROUSEL_ONLY must disable video mode');
  assert.equal(isPostSubmodeEnabled(teluguCfg, 'carousel', extStories[1]), false, 'REEL_ONLY must disable carousel mode');

  const rankedUrgentFirst = rankStoriesForReach([extStories[1], extStories[0]], { channel: teluguCfg });
  assert.equal(rankedUrgentFirst[0].id, extStories[0].id, '1-URGENT must outrank 4-FILLER');

  const formatted = await formatStoryForPublish(extStories[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfg);
  assert.equal(formatted.toneMode, 'STRICT_FACTUAL');
  assert.equal(formatted.firstComment, '', 'STRICT_FACTUAL virality_angle must suppress firstComment');
  assert.equal(formatted.locationSignals.city, 'Tirupati');
  assert.equal(formatted.locationSignals.beatEn, 'Devotional & Tirumala');
  assert.ok(formatted.platformCaptions.youtubeTitle.includes('Tirumala Slotted Darshan New Update'));
  assert.ok(formatted.platformCaptions.youtubeTitle.includes('#Shorts'));
  assert.ok(!formatted.platformCaptions.facebookReelTitle.includes('#Shorts'), 'FB Reel title must strip #Shorts');
  assert.ok(formatted.platformCaptions.youtubeTags.includes('TTD Update'));
  assert.ok(formatted.socialCaption.includes('Keywords:') && formatted.socialCaption.includes('Tirumala Darshan'));

  assert.equal(
    formatLiveLinks({ instagramId: 'ig1', facebookPermalink: '/reel/999/', youtubeUrl: 'https://youtube.com/shorts/abc' }),
    'IG:id=ig1 | FB:https://www.facebook.com/reel/999/ | YT:https://youtube.com/shorts/abc'
  );

  const metricHist = {
    posts: {
      'telugu:win': {
        channelId: 'telugu',
        storyId: 'win',
        title: 'Winner Post',
        link: 'https://example.com/win',
        publishedAtMs: Date.now() - 48 * 3600 * 1000,
        metrics: { ig_reel: { status: 'ok', views: 1450, likes: 30, saved: 8, shares: 5 } }
      },
      'telugu:unavail': {
        channelId: 'telugu',
        storyId: 'unavail',
        title: 'Unavail Post',
        link: 'https://example.com/unavail',
        publishedAtMs: Date.now() - 48 * 3600 * 1000,
        metrics: { fb_reel: { status: 'unavailable', error: 'perm error' } }
      }
    }
  };
  const winRow = formatSheetMetricRow(metricHist.posts['telugu:win']);
  assert.equal(winRow.totalViews, 1450);
  assert.equal(winRow.perfVerdict, '🔥 WINNER');
  const unavailRow = formatSheetMetricRow(metricHist.posts['telugu:unavail']);
  assert.equal(unavailRow.totalViews, '', 'Unavailable metrics must never become 0');
  assert.equal(unavailRow.perfVerdict, '❌ UNAVAILABLE');

  const syncPayload = buildSheetMetricsPayload(metricHist, 'telugu');
  assert.equal(syncPayload.action, 'syncMetrics');
  assert.equal(syncPayload.items.length, 2);

  const playbookRows = buildGrowthPlaybookRows({}, metricHist, { rules: [{ keyword: 'tirumala', scoreBoost: 10 }] }, [], 'telugu');
  assert.equal(playbookRows[0][0], 'Section');
  assert.ok(playbookRows.some(r => r[0] === 'TOP_WINNER' && r[1].includes('Winner Post')));

  const codeGsSource = fs.readFileSync(path.join(REPO_ROOT, 'src/integrations/relay/Code.gs'), 'utf8');
  for (const colName of ['kicker_title', 'seo_title', 'meta_description', 'slug', 'web_highlights', 'location', 'beat', 'keywords', 'virality_angle', 'format_target', 'priority', 'ab_variant', 'web_status', 'decision_reason', 'posted_at', 'live_links', 'total_views', 'perf_summary', 'perf_verdict']) {
    assert.ok(codeGsSource.includes(`'${colName}'`), `Code.gs must include 32-col curator column ${colName}`);
  }
  assert.ok(codeGsSource.includes('CURATOR_HEADERS_32') && codeGsSource.includes('setupEnrootOneWorkbook') && codeGsSource.includes('setupTeluguWorkbook') && codeGsSource.includes('detectChannelId') && codeGsSource.includes('handleSyncMetrics') && codeGsSource.includes('handleUpdatePlaybook') && codeGsSource.includes('removeBlankGapRows') && codeGsSource.includes('normalizeQueuedRowsUnlocked') && codeGsSource.includes('withScriptLock'));
}

// 35. 32-col SEO fields, IST timestamps, priority TTL shelf-life, WEB_ONLY, & mode-aware run limits
{
  const teluguCfgLive = await loadChannelConfig(REPO_ROOT, 'telugu');
  const indiaCfgLive = await loadChannelConfig(REPO_ROOT, 'india');

  // IST +05:30 parsing for bare "YYYY-MM-DD HH:mm" timestamps
  assert.equal(parseFeedTimestamp('2025-12-01 09:00'), '2025-12-01T03:30:00.000Z');

  // Priority freshness shelf-life TTL (12h filler, 24h normal, 48h high/urgent)
  assert.equal(resolveStoryTtlHours({ hasExplicitTimestamp: true, priorityRank: 1 }, 72), 48);
  assert.equal(resolveStoryTtlHours({ hasExplicitTimestamp: true, priorityRank: 2 }, 72), 48);
  assert.equal(resolveStoryTtlHours({ hasExplicitTimestamp: true, priorityRank: 3 }, 72), 24);
  assert.equal(resolveStoryTtlHours({ hasExplicitTimestamp: true, priorityRank: 4 }, 72), 12);
  assert.equal(resolveStoryTtlHours({ hasExplicitTimestamp: false, priorityRank: 4 }, 72), 72);

  const ageNow = Date.now();
  const staleFiller = {
    id: 'filler-stale',
    title: 'Old routine memo 18h ago',
    priorityRank: 4,
    hasExplicitTimestamp: true,
    publishedAt: new Date(ageNow - 18 * 3600 * 1000).toISOString()
  };
  const activeUrgent = {
    id: 'urgent-active',
    title: 'Major payout GO released 18h ago',
    priorityRank: 1,
    hasExplicitTimestamp: true,
    publishedAt: new Date(ageNow - 18 * 3600 * 1000).toISOString()
  };
  const freshRes = filterFreshCandidates([staleFiller, activeUrgent], { maxAgeHours: 72 });
  assert.deepEqual(freshRes.map(x => x.id), ['urgent-active'], '4-FILLER must expire after 12h while 1-URGENT stays active up to 48h');

  // 32-col SEO fields & WEB_ONLY / ALL routing
  const validArticle32 = 'హైదరాబాద్ మెట్రో రెండో దశ పనులకు కీలక అనుమతులు మంజూరయ్యాయి. ప్రయాణికులకు మెరుగైన రవాణా సౌకర్యాలు అందుబాటులోకి రానున్నాయి.\n\nకొత్త మార్గాల ద్వారా ఐటీ కారిడార్ ప్రయాణ సమయం గణనీయంగా తగ్గనుంది. త్వరలోనే టెండర్ల ప్రక్రియ ప్రారంభం కానుందని అధికారులు తెలిపారు.';
  const webAndSeoStories = sheetRowsToStories([{
    _rowNumber: 2,
    headline: 'హైదరాబాద్ మెట్రో ఫేజ్-2 కొత్త కారిడార్లకు గ్రీన్ సిగ్నల్',
    full_article: validArticle32,
    post_description: 'మెట్రో రెండో దశ అప్‌డేట్!',
    hashtags: '#HyderabadMetro #Telangana #EnrootOne',
    source_name: 'Eenadu',
    article_url: 'https://www.eenadu.net/test-metro-phase2',
    status: 'READY',
    seo_title: 'Hyderabad Metro Phase 2 New Corridors Approved | TS News',
    meta_description: 'Hyderabad Metro Phase 2 corridors receive approval reducing IT corridor travel time across city.',
    slug: 'Hyderabad-Metro Phase 2!',
    web_highlights: '- Phase 2 covers 76 km\n- IT corridor link approved',
    web_status: 'READY',
    format_target: 'WEB_ONLY',
    priority: '2-HIGH',
    created_at: '2025-12-01 09:00'
  }, {
    _rowNumber: 3,
    headline: 'భారత అంతరిక్ష సంస్థ ఇస్రో కొత్త రాకెట్ ప్రయోగం విజయవంతం',
    full_article: validArticle32,
    article_url: 'https://www.eenadu.net/test-isro-all',
    status: 'READY',
    format_target: 'ALL',
    priority: '1-URGENT',
    created_at: '2025-12-01 10:00'
  }]);
  assert.equal(webAndSeoStories.length, 2);
  assert.equal(webAndSeoStories[0].seoTitle, 'Hyderabad Metro Phase 2 New Corridors Approved | TS News');
  assert.equal(webAndSeoStories[0].slug, 'hyderabad-metro-phase-2');
  assert.equal(webAndSeoStories[0].webStatus, 'READY');
  assert.ok(webAndSeoStories[0].webHighlights.includes('76 km'));
  assert.equal(webAndSeoStories[0].formatTarget, 'WEB_ONLY');
  assert.equal(isPostSubmodeEnabled(teluguCfgLive, 'carousel', webAndSeoStories[0]), false, 'WEB_ONLY must skip social carousel');
  assert.equal(isPostSubmodeEnabled(teluguCfgLive, 'video', webAndSeoStories[0]), false, 'WEB_ONLY must skip social video');
  assert.equal(webAndSeoStories[1].formatTarget, 'BOTH', 'ALL must map cleanly to BOTH');
  assert.equal(isPostSubmodeEnabled(teluguCfgLive, 'carousel', webAndSeoStories[1]), true);

  const seoFmt = await formatStoryForPublish(webAndSeoStories[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfgLive);
  assert.ok(seoFmt.platformCaptions.youtubeTitle.includes('Hyderabad Metro Phase 2 New Corridors Approved'));

  // Mode-aware limits: Video unlimited drain (max 25, 60s), Carousel cap 1, Carousel urgent burst (2, 180s)
  const videoLimits = resolveRunLimits([activeUrgent], teluguCfgLive, { postMode: 'video', env: {}, isDryRun: false });
  assert.equal(videoLimits.maxPosts, 25);
  assert.equal(videoLimits.cooldownSeconds, 60);
  assert.equal(videoLimits.postDelayMs, 60000);

  const normalCarouselLimits = resolveRunLimits([activeUrgent, { id: 'high1', priorityRank: 2 }], teluguCfgLive, { postMode: 'carousel', env: {}, isDryRun: false });
  assert.equal(normalCarouselLimits.maxPosts, 1);
  assert.equal(normalCarouselLimits.cooldownSeconds, 15);
  assert.equal(normalCarouselLimits.isUrgentBurst, false);

  const urgentBurstLimits = resolveRunLimits([activeUrgent, { id: 'u2', priorityRank: 1 }], indiaCfgLive, { postMode: 'carousel', env: {}, isDryRun: false });
  assert.equal(urgentBurstLimits.maxPosts, 2);
  assert.equal(urgentBurstLimits.cooldownSeconds, 180);
  assert.equal(urgentBurstLimits.postDelayMs, 180000);
  assert.equal(urgentBurstLimits.isUrgentBurst, true);

  const overriddenLimits = resolveRunLimits([activeUrgent, { id: 'u2', priorityRank: 1 }], teluguCfgLive, { postMode: 'carousel', flagsMaxPosts: 3, env: {}, isDryRun: true });
  assert.equal(overriddenLimits.maxPosts, 3);
  assert.equal(overriddenLimits.postDelayMs, 0);

  // District geo fallback guard: Sircilla/Palnadu/unmapped TS village must never fall back to Tamil Nadu
  const sircillaRows = sheetRowsToStories([{
    _rowNumber: 4,
    headline: 'పదేళ్లలో 10 ప్రభుత్వ ఉద్యోగాలు! సత్తా చాటిన సిరిసిల్ల రైతు బిడ్డ',
    full_article: `${validArticle32}\n\nగతంలో చెన్నై మరియు తమిళనాడు పరీక్షల అనుభవం కూడా సహకరించిందని పేర్కొన్నారు.`,
    article_url: 'https://www.eenadu.net/test-sircilla-geo',
    status: 'READY',
    location: 'Sircilla'
  }]);
  const sircillaFmt = await formatStoryForPublish(sircillaRows[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfgLive);
  assert.equal(sircillaFmt.locationSignals.city, 'Sircilla');
  assert.equal(sircillaFmt.locationSignals.state, 'Telangana');
  assert.equal(sircillaFmt.locationSignals.geoCode, 'sircilla');

  const villageFmt = await formatStoryForPublish({
    ...sircillaRows[0],
    id: 'village-ts',
    sheetLocation: 'Jillella'
  }, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfgLive);
  assert.equal(villageFmt.locationSignals.city, 'Jillella');
  assert.equal(villageFmt.locationSignals.state, 'Telangana', 'Unmapped Telangana village must keep Telangana state even if body mentions Chennai/Tamil Nadu');

  const palnaduFmt = await formatStoryForPublish({
    ...sircillaRows[0],
    id: 'palnadu-ap',
    title: 'పల్నాడు జిల్లాలో కొత్త సాగునీటి ప్రాజెక్టు పనులు ప్రారంభం',
    sheetLocation: 'Palnadu'
  }, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, teluguCfgLive);
  assert.equal(palnaduFmt.locationSignals.city, 'Palnadu');
  assert.equal(palnaduFmt.locationSignals.state, 'Andhra Pradesh');
  assert.equal(palnaduFmt.locationSignals.geoCode, 'palnadu');
}

// 36. Priority 1 fixes: Gemini Drive credit attribution, Cloudinary fail-closed guard, Code.gs Date norm, nightly sync workflow
{
  const teluguCfgP1 = await loadChannelConfig(REPO_ROOT, 'telugu');
  const fakePng = Buffer.alloc(20000);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(fakePng, 0);
  fakePng.writeUInt32BE(1152, 16);
  fakePng.writeUInt32BE(864, 20);

  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const sUrl = String(url);
    if (sUrl.includes('lh3.googleusercontent.com/d/')) {
      return new Response(fakePng, { status: 200, headers: { 'content-type': 'image/png' } });
    }
    throw new Error(`Unexpected fetch URL in Drive credit test: ${sUrl}`);
  };
  try {
    const driveStory = {
      id: 'drive-credit-1',
      title: 'సిద్దిపేటలో కొత్త ఇరిగేషన్ ప్రాజెక్టుకు గ్రీన్ సిగ్నల్',
      publisher: 'Eenadu',
      imageUrl: 'https://lh3.googleusercontent.com/d/TEST_GEMINI_ID',
      imageCandidates: ['https://lh3.googleusercontent.com/d/TEST_GEMINI_ID'],
      rssParagraphs: [
        'సిద్దిపేట జిల్లాలో రైతుల సాగునీటి కష్టాలను తీర్చేందుకు రాష్ట్ర ప్రభుత్వం కీలక నిర్ణయం తీసుకుంది.',
        'రూ.420 కోట్ల వ్యయంతో కొత్త లిఫ్ట్ ఇరిగేషన్ కాలువ పనులను త్వరలోనే ప్రారంభించనున్నట్లు అధికారులు వెల్లడించారు.'
      ]
    };
    const resolvedDrive = await resolveStoryMediaNode(driveStory, { allowAiImage: false });
    assert.equal(resolvedDrive.sourceKind, 'gemini_editorial');
    assert.equal(resolvedDrive.credit, 'Illustrative Visual: EnrootOne Desk');

    const driveFormatted = await formatStoryForPublish(driveStory, resolvedDrive, REPO_ROOT, teluguCfgP1);
    assert.ok(driveFormatted.socialCaption.includes('Illustrative Visual: EnrootOne Desk'), 'Gemini Drive cover must use EnrootOne illustrative credit');
    assert.ok(!driveFormatted.socialCaption.includes('Photo: Eenadu'), 'Gemini Drive cover must never misattribute Photo credit to news publisher');
  } finally {
    globalThis.fetch = prevFetch;
  }

  // Fail-closed incident video guard prevents falling back to static card when videoUrl fails to download
  assert.equal(shouldAbortMissingIncidentVideo('video', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }, null, { skipRender: false }), true);
  assert.equal(shouldAbortMissingIncidentVideo('video', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }, { filePath: '/tmp/clip.mp4' }, { skipRender: false }), false);
  assert.equal(shouldAbortMissingIncidentVideo('carousel', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }, null, { skipRender: false }), false);
  assert.equal(shouldAbortMissingIncidentVideo('video', { videoUrl: 'https://res.cloudinary.com/demo/video/upload/clip.mp4' }, null, { skipRender: true }), false);

  // Code.gs Date cell normalization & nightly sync/archive GitHub workflow contract
  const codeGsP1 = fs.readFileSync(path.join(REPO_ROOT, 'src/integrations/relay/Code.gs'), 'utf8');
  assert.ok(codeGsP1.includes("Utilities.formatDate(rawCell, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm')"), 'Code.gs readReadyRowsBottomUp must format Date cells in IST');

  const insightsYml = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/insights.yml'), 'utf8');
  assert.ok(insightsYml.includes('cron: "0 19 * * *"'), 'insights.yml must run scheduled nightly sync');
  assert.ok(insightsYml.includes('--sync-sheet --archive-sheet'), 'insights.yml must trigger sheet metric sync & archive cleanup');
  assert.ok(insightsYml.includes('--notify-telegram') && insightsYml.includes('resolve_locations'), 'insights.yml must wire Telegram nightly digest & optional location resolver');
}

// 37. Priority 2 #5 & #6: Telegram publish, token/error, and nightly summary alerts
{
  const prevTok = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  assert.equal(await notifyTelegramPublished({ headline: 'Test skipped' }), false, 'Missing Telegram env must fail silently with false');

  process.env.TELEGRAM_BOT_TOKEN = 'bot_tok_test';
  process.env.TELEGRAM_CHAT_ID = '123456';
  const sentMessages = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.telegram.org/bot')) {
      sentMessages.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error(`Unexpected fetch URL ${url}`);
  };
  try {
    const pubOk = await notifyTelegramPublished({
      channel: { id: 'telugu', postingBrand: 'enrootone.telugu.news' },
      mode: 'carousel',
      headline: 'సిరిసిల్లలో కొత్త ఐటీ పార్కు పనులు ప్రారంభం',
      platforms: 'IG+FB',
      liveLinks: 'IG:id=123 | FB:id=456',
      locationDisplay: 'Sircilla, Telangana',
      abVariant: 'EXP_T1_A'
    });
    assert.equal(pubOk, true);
    assert.ok(sentMessages[0].text.includes('CAROUSEL LIVE'));
    assert.ok(sentMessages[0].text.includes('Sircilla, Telangana'));
    assert.ok(sentMessages[0].text.includes('AB:EXP_T1_A'));

    await notifyTelegramError({
      channel: { id: 'india', postingBrand: 'enrootone.india.news' },
      mode: 'video',
      stage: 'Meta Token Pre-Check',
      errorMessage: 'Error validating access token: Session has expired'
    });
    assert.ok(sentMessages[1].text.includes('TOKEN / AUTH ALERT'));

    await notifyTelegramNightlySummary({
      scanMode: 'quick_14d',
      windowDays: 14,
      channels: {
        telugu: {
          postingBrand: 'enrootone.telugu.news',
          accounts: { instagramFollowers: 140, facebookFollowers: 85, youtubeSubscribers: null },
          formats: {
            ig_reel: { count: 4, medianViews: 850, totalSaved: 12, totalShares: 6, zeroViewsCount: 0, unavailableCount: 0 },
            ig_carousel: { count: 3, medianReach: 410, totalSaved: 5, totalShares: 2, zeroReachCount: 0, unavailableCount: 0 },
            fb_reel: { count: 2, medianViews: 520, medianAvgWatchMs: 4200, zeroViewsCount: 0, unavailableCount: 0 },
            yt_short: { count: 0, medianViews: null, zeroViewsCount: 0, unavailableCount: 1 }
          },
          topPost: { title: 'తిరుమల భక్తులకు ముఖ్య సమాచారం', views: 1450 },
          queue: { carouselReadyCount: 2, videoReadyCount: 1, readyCandidates: [{ id: '1' }] },
          meta: { facebook: { errors: [] }, instagram: { errors: [] } },
          youtube: { status: 'unavailable', error: 'invalid_grant' }
        }
      }
    });
    assert.ok(sentMessages[2].text.includes('Daily Growth Report (14d)'));
    assert.ok(sentMessages[2].text.includes('IG <b>140</b>') && sentMessages[2].text.includes('FB <b>85</b>'));
    assert.ok(sentMessages[2].text.includes('IG Reels (4 posts): <b>850</b> median views · 12 saves · 6 shares'));
    assert.ok(sentMessages[2].text.includes('YT Shorts: Unavailable'));
    assert.ok(sentMessages[2].text.includes('<b>2</b> Carousels · <b>1</b> Videos'));
    assert.ok(sentMessages[2].text.includes('telugu YT: invalid_grant'));
  } finally {
    globalThis.fetch = prevFetch;
    if (prevTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = prevTok;
    if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID; else process.env.TELEGRAM_CHAT_ID = prevChat;
  }

  assert.equal(isAuthOrTokenError(new Error('YouTube OAuth refresh failed: invalid_grant')), true);
  assert.equal(isAuthOrTokenError(new Error('HTTP 504 Gateway Timeout')), false);
}

// 38. IG Story cross-post & YouTube Shorts first-comment poll
{
  const metaCalls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    metaCalls.push({ url: sUrl, method: init.method || 'GET', body: init.body ? String(init.body) : '' });
    if (sUrl.endsWith('/ig_story_acct/media')) {
      return new Response(JSON.stringify({ id: 'story_cont_1' }), { status: 200 });
    }
    if (sUrl.includes('/story_cont_1?fields=status_code')) {
      return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
    }
    if (sUrl.endsWith('/ig_story_acct/media_publish')) {
      return new Response(JSON.stringify({ id: 'story_pub_1' }), { status: 200 });
    }
    if (sUrl === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'yt_tok_123' }), { status: 200 });
    }
    if (sUrl.startsWith('https://www.googleapis.com/youtube/v3/commentThreads')) {
      return new Response(JSON.stringify({ id: 'yt_cmt_1' }), { status: 200 });
    }
    throw new Error(`Unexpected fetch URL in Test 38: ${sUrl}`);
  };
  try {
    const storyRes = await publishInstagramStory({
      igUserId: 'ig_story_acct',
      accessToken: 'tok_ig',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/slide1.png'
    });
    assert.equal(storyRes.id, 'story_pub_1');
    const createCall = metaCalls.find(c => c.url.endsWith('/ig_story_acct/media'));
    assert.ok(createCall.body.includes('media_type=STORIES') && createCall.body.includes('image_url='));
    assert.ok(!createCall.body.includes('caption='), 'IG Stories must omit caption parameter');

    const ytCmt = await postYoutubeFirstComment({
      videoId: 'yt_short_99',
      message: 'మీ అభిప్రాయం కామెంట్ చేయండి 👇',
      clientId: 'cid',
      clientSecret: 'csec',
      refreshToken: 'rtok'
    });
    assert.equal(ytCmt.id, 'yt_cmt_1');
    const ytCall = metaCalls.find(c => c.url.includes('commentThreads'));
    const ytPayload = JSON.parse(ytCall.body);
    assert.equal(ytPayload.snippet.videoId, 'yt_short_99');
    assert.equal(ytPayload.snippet.topLevelComment.snippet.textOriginal, 'మీ అభిప్రాయం కామెంట్ చేయండి 👇');
  } finally {
    globalThis.fetch = prevFetch;
  }
}

// 39. Telugu Tofu Box Pixel Gatekeeper, local font isolation, & Telegram Pro Alerts (sendPhoto, buttons, watchdogs, token health)
{
  // Reject tofu boxes where Telugu chars match .notdef hash or collapse to one glyph
  assert.throws(() => evaluateTeluguFontProbe({
    fontChecks: { '800': false, '500': true, '400': true },
    signatures: { ta: { inkPixels: 900, hash: 1 }, ka: { inkPixels: 700, hash: 2 }, ma: { inkPixels: 800, hash: 3 }, notdef: { inkPixels: 369, hash: 9 } }
  }), /unicode-range/);

  assert.throws(() => evaluateTeluguFontProbe({
    fontChecks: { '800': true, '500': true, '400': true },
    signatures: { ta: { inkPixels: 369, hash: 99 }, ka: { inkPixels: 369, hash: 99 }, ma: { inkPixels: 369, hash: 99 }, notdef: { inkPixels: 369, hash: 99 } }
  }), /tofu boxes/);

  assert.throws(() => evaluateTeluguFontProbe({
    fontChecks: { '800': true, '500': true, '400': true },
    signatures: { ta: { inkPixels: 0, hash: 0 }, ka: { inkPixels: 600, hash: 2 }, ma: { inkPixels: 500, hash: 3 }, notdef: { inkPixels: 369, hash: 9 } }
  }), /blank glyphs/);

  assert.equal(evaluateTeluguFontProbe({
    fontChecks: { '800': true, '500': true, '400': true },
    signatures: { ta: { inkPixels: 931, hash: 101 }, ka: { inkPixels: 677, hash: 202 }, ma: { inkPixels: 812, hash: 303 }, notdef: { inkPixels: 369, hash: 999 } }
  }), true);

  const renderCarouselSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/automation/render_carousel.mjs'), 'utf8');
  assert.ok(!renderCarouselSrc.includes('Noto+Sans+Telugu'), 'Google Fonts CDN must not load Noto Sans Telugu subset over local TTF');
  assert.ok(renderCarouselSrc.includes('font-display: block;') && renderCarouselSrc.includes('తెలుగు అఆఇఈ'));

  const prevTok = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  const prevSrv = process.env.GITHUB_SERVER_URL;
  const prevRepo = process.env.GITHUB_REPOSITORY;
  const prevRun = process.env.GITHUB_RUN_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'bot_pro_test';
  process.env.TELEGRAM_CHAT_ID = '987654';
  process.env.GITHUB_SERVER_URL = 'https://github.com';
  process.env.GITHUB_REPOSITORY = 'EggadiRanjith/enrootone';
  process.env.GITHUB_RUN_ID = '555111';

  const tgCalls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const sUrl = String(url);
    if (sUrl.includes('/sendPhoto')) {
      const form = init.body;
      tgCalls.push({ kind: 'photo', caption: String(form.get('caption') || ''), replyMarkup: JSON.parse(String(form.get('reply_markup') || '{}')) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 100 + tgCalls.length } }), { status: 200 });
    }
    if (sUrl.includes('/sendMessage')) {
      tgCalls.push({ kind: 'message', payload: JSON.parse(String(init.body || '{}')) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 200 + tgCalls.length } }), { status: 200 });
    }
    if (sUrl.includes('/editMessageText')) {
      tgCalls.push({ kind: 'edit', payload: JSON.parse(String(init.body || '{}')) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: JSON.parse(String(init.body || '{}')).message_id } }), { status: 200 });
    }
    if (sUrl.includes('/pinChatMessage')) {
      tgCalls.push({ kind: 'pin', payload: JSON.parse(String(init.body || '{}')) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (sUrl.includes('/debug_token')) {
      if (sUrl.includes('soon_tok')) {
        return new Response(JSON.stringify({ data: { is_valid: true, data_access_expires_at: Math.floor((Date.now() + 4 * 86400000) / 1000) } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { is_valid: true, expires_at: 0 } }), { status: 200 });
    }
    if (sUrl.includes('fields=permalink')) {
      return new Response(JSON.stringify({ permalink: 'https://www.instagram.com/p/ABC123/' }), { status: 200 });
    }
    throw new Error(`Unexpected fetch URL in Test 39: ${sUrl}`);
  };
  try {
    const fakeSlidePng = Buffer.alloc(1500, 1);
    await notifyTelegramPublished({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'carousel',
      headline: 'పల్నాడులో కొత్త ఆసుపత్రి సేవలు ప్రారంభం',
      igUrl: 'https://www.instagram.com/p/ABC123/',
      fbUrl: 'https://www.facebook.com/123',
      storyPublished: true,
      commentsPosted: 2,
      locationDisplay: 'Amaravati, Andhra Pradesh, Andhra Pradesh',
      photoBuffer: fakeSlidePng
    });
    assert.equal(tgCalls[0].kind, 'photo');
    assert.ok(tgCalls[0].caption.includes('IG ✓ · Story ✓ · FB ✓ · Comments:2'));
    assert.ok(tgCalls[0].caption.includes('Amaravati, Andhra Pradesh') && !tgCalls[0].caption.includes('Andhra Pradesh, Andhra Pradesh'));
    assert.equal(tgCalls[0].replyMarkup.inline_keyboard[0][0].text, '📸 Instagram');
    assert.equal(tgCalls[0].replyMarkup.inline_keyboard[0][1].text, '📘 Facebook');
    assert.equal(tgCalls[0].replyMarkup.inline_keyboard[0].length, 2, 'Live post button row must stay 2 buttons wide with no clipped Open Sheet button');

    await notifyTelegramError({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'carousel',
      stage: 'Render / Tofu Gatekeeper',
      errorMessage: 'Gatekeeper BLOCKED: Telugu glyphs rendered as missing-glyph tofu boxes'
    });
    assert.equal(tgCalls[1].kind, 'message');
    assert.ok(tgCalls[1].payload.text.includes('RENDER / TOFU GATE BLOCKED'));
    assert.equal(tgCalls[1].payload.reply_markup.inline_keyboard[0][0].url, 'https://github.com/EggadiRanjith/enrootone/actions/runs/555111');
    assert.equal(tgCalls[2].kind, 'pin', 'Critical error alert must auto-pin to top of bot chat');
    assert.equal(tgCalls[2].payload.disable_notification, true, 'Pin action itself must stay silent');

    const err1 = await upsertTelegramErrorAlert({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'video',
      stage: 'Permanent Failure',
      story: { id: 's_11111111', title: 'Story One' },
      storyIds: ['s_11111111'],
      count: 1,
      errorMessage: 'YouTube: YouTube resumable init failed: The user has exceeded the number of videos they may upload.'
    });
    assert.equal(err1.ok, true);
    assert.equal(err1.pinned, true);
    await upsertTelegramErrorAlert({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'video',
      stage: 'Permanent Failure',
      story: { id: 's_22222222', title: 'Story Two' },
      storyIds: ['s_11111111', 's_22222222'],
      count: 2,
      errorMessage: 'YouTube: YouTube resumable init failed: The user has exceeded the number of videos they may upload.',
      editMessageId: err1.messageId
    });
    const editErrCall = tgCalls.find(c => c.kind === 'edit');
    assert.ok(editErrCall && editErrCall.payload.text.includes('(×2)') && editErrCall.payload.text.includes('YouTube daily upload quota exceeded'));
    assert.ok(editErrCall.payload.text.includes('<blockquote expandable>'));
    assert.equal(
      normalizeTelegramErrorKey('Permanent Failure', 'Failed for 1234567890 on https://a.test'),
      normalizeTelegramErrorKey('Permanent Failure', 'Failed for 9876543210 on https://b.test')
    );

    const runCard1 = await upsertTelegramRunSummary({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'video',
      status: 'RUNNING',
      liveCount: 2,
      igCount: 2,
      fbCount: 2,
      ytCount: 1
    });
    assert.equal(runCard1.ok, true);
    const runCard2 = await upsertTelegramRunSummary({
      channel: { id: 'telugu', sheetId: 'sheet_te_1' },
      mode: 'video',
      status: 'DONE',
      liveCount: 3,
      failedCount: 2,
      igCount: 3,
      fbCount: 3,
      ytCount: 1,
      topError: 'YouTube resumable init failed: The user has exceeded the number of videos they may upload.',
      topErrorCount: 2,
      editMessageId: runCard1.messageId
    });
    assert.equal(runCard2.messageId, runCard1.messageId);
    const runDoneEdit = tgCalls.filter(c => c.kind === 'edit').pop();
    assert.ok(runDoneEdit.payload.text.includes('DONE · HAS ERRORS') && runDoneEdit.payload.text.includes('IG✓3 FB✓3 YT✓1'));

    await notifyTelegramEmptyQueue({ channel: { id: 'telugu', sheetId: 'sheet_te_1' }, mode: 'carousel' });
    const emptyCall = tgCalls.filter(c => c.kind === 'message').pop();
    assert.equal(emptyCall.payload.disable_notification, true);
    assert.ok(emptyCall.payload.text.includes('Queue Empty'));

    const soonHealth = await checkMetaTokenHealth({ accessToken: 'soon_tok' });
    assert.equal(soonHealth.ok, true);
    assert.equal(soonHealth.isExpiringSoon, true);

    const permHealth = await checkMetaTokenHealth({ accessToken: 'perm_tok' });
    assert.equal(permHealth.isExpiringSoon, false);

    const igPerma = await getInstagramPermalink({ mediaId: '1789', accessToken: 'perm_tok' });
    assert.equal(igPerma, 'https://www.instagram.com/p/ABC123/');
    assert.equal(formatLiveLinks({ instagramId: '1789', instagramPermalink: igPerma }), 'IG:https://www.instagram.com/p/ABC123/');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = prevTok;
    if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID; else process.env.TELEGRAM_CHAT_ID = prevChat;
    if (prevSrv === undefined) delete process.env.GITHUB_SERVER_URL; else process.env.GITHUB_SERVER_URL = prevSrv;
    if (prevRepo === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = prevRepo;
    if (prevRun === undefined) delete process.env.GITHUB_RUN_ID; else process.env.GITHUB_RUN_ID = prevRun;
  }
}

// 40. Local English webfonts + gate, Drive share URL normalization, Gemini sparkle crop flag, & Cloudinary 502 retry
{
  assert.throws(() => evaluateEnglishFontProbe({
    perandory: true,
    playfair: true,
    inter800: false,
    inter500: true,
    newsreader: true,
    bodoni: true
  }), /Inter 800/);
  assert.equal(evaluateEnglishFontProbe({
    perandory: true,
    playfair: true,
    inter800: true,
    inter500: true,
    newsreader: true,
    bodoni: true
  }), true);

  const renderSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/automation/render_carousel.mjs'), 'utf8');
  assert.ok(renderSrc.includes('/public/fonts/english/fonts.css') && !renderSrc.includes('fonts.googleapis.com'));
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'public/fonts/english/inter.woff2')));

  assert.equal(
    normalizeGoogleDriveImageUrl('https://drive.google.com/file/d/1gxZipCj1A5RmE4HbqjTCdjjHRLDmnoxI/view?usp=sharing'),
    'https://lh3.googleusercontent.com/d/1gxZipCj1A5RmE4HbqjTCdjjHRLDmnoxI'
  );
  assert.equal(
    normalizeGoogleDriveImageUrl('https://drive.google.com/open?id=1gxZipCj1A5RmE4HbqjTCdjjHRLDmnoxI'),
    'https://lh3.googleusercontent.com/d/1gxZipCj1A5RmE4HbqjTCdjjHRLDmnoxI'
  );
  assert.equal(
    normalizeGoogleDriveImageUrl('https://feeds.abplive.com/real-photo.jpg'),
    'https://feeds.abplive.com/real-photo.jpg'
  );

  const teluguCfg40 = await loadChannelConfig(REPO_ROOT, 'telugu');
  const gemFmt = await formatStoryForPublish({
    id: 'gem-crop-1',
    title: 'హైదరాబాద్ మెట్రో విస్తరణ పనులకు వేగం పెంపు',
    snippet: 'మెట్రో ఫేజ్-2 కారిడార్లపై అధికారులు సమీక్ష నిర్వహించారు. ప్రయాణికులకు త్వరలోనే కొత్త రూట్లు అందుబాటులోకి రానున్నాయి.',
    rssParagraphs: [
      'హైదరాబాద్ నగరంలో ట్రాఫిక్ రద్దీని తగ్గించేందుకు మెట్రో రెండో దశ పనులను వేగవంతం చేశారు.',
      'ఐటీ కారిడార్ మరియు పాతబస్తీ మార్గాల్లో స్టేషన్ల నిర్మాణ పనులపై ప్రత్యేక దృష్టి సారించినట్లు అధికారులు తెలిపారు.'
    ]
  }, { imageUrl: 'data:image/png;base64,iVBOR', sourceKind: 'gemini_editorial', credit: 'Illustrative Visual: EnrootOne Desk' }, REPO_ROOT, teluguCfg40);
  assert.equal(gemFmt.cardData.trimCornerWatermark, true, 'Gemini Drive covers must enable corner watermark crop');

  const newsFmt = await formatStoryForPublish({
    id: 'news-nocrop-1',
    title: 'హైదరాబాద్ మెట్రో విస్తరణ పనులకు వేగం పెంపు',
    snippet: 'మెట్రో ఫేజ్-2 కారిడార్లపై అధికారులు సమీక్ష నిర్వహించారు. ప్రయాణికులకు త్వరలోనే కొత్త రూట్లు అందుబాటులోకి రానున్నాయి.',
    rssParagraphs: [
      'హైదరాబాద్ నగరంలో ట్రాఫిక్ రద్దీని తగ్గించేందుకు మెట్రో రెండో దశ పనులను వేగవంతం చేశారు.',
      'ఐటీ కారిడార్ మరియు పాతబస్తీ మార్గాల్లో స్టేషన్ల నిర్మాణ పనులపై ప్రత్యేక దృష్టి సారించినట్లు అధికారులు తెలిపారు.'
    ]
  }, { imageUrl: 'data:image/png;base64,iVBOR', sourceKind: 'news_image', credit: 'Photo: Eenadu' }, REPO_ROOT, teluguCfg40);
  assert.equal(newsFmt.cardData.trimCornerWatermark, false, 'Real publisher photos must never apply AI corner crop');

  // Cloudinary 502 HTML gateway retry recovery
  const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
  const prevKey = process.env.CLOUDINARY_API_KEY;
  const prevSec = process.env.CLOUDINARY_API_SECRET;
  const prevFetch = globalThis.fetch;
  process.env.CLOUDINARY_CLOUD_NAME = 'demo_cloud';
  process.env.CLOUDINARY_API_KEY = 'key_1';
  process.env.CLOUDINARY_API_SECRET = 'sec_1';
  let cloudAttempt = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/video/upload')) {
      cloudAttempt += 1;
      if (cloudAttempt === 1) {
        return new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } });
      }
      return new Response(JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo_cloud/video/upload/v1/ok.mp4', public_id: 'ok' }), { status: 200 });
    }
    throw new Error(`Unexpected URL ${url}`);
  };
  try {
    const upRes = await uploadTempVideoToCloudinary({ buffer: Buffer.alloc(1200, 1), fileName: 'clip.mp4', mimeType: 'video/mp4' }, 'test_folder');
    assert.equal(cloudAttempt, 2, 'Cloudinary transient 502 must retry once automatically');
    assert.equal(upRes[0].url, 'https://res.cloudinary.com/demo_cloud/video/upload/v1/ok.mp4');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevCloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME; else process.env.CLOUDINARY_CLOUD_NAME = prevCloud;
    if (prevKey === undefined) delete process.env.CLOUDINARY_API_KEY; else process.env.CLOUDINARY_API_KEY = prevKey;
    if (prevSec === undefined) delete process.env.CLOUDINARY_API_SECRET; else process.env.CLOUDINARY_API_SECRET = prevSec;
  }
}

// 41. Safety gate hardening (STRICT_FACTUAL, PII, inline hashtags, ellipsis, emoji overload, yt_title) & viral reach scoring
{
  const testTelCfg = await loadChannelConfig(REPO_ROOT, 'telugu');
  const testIndCfg = await loadChannelConfig(REPO_ROOT, 'india');

  // 41a. Expanded SENSITIVE_RE coverage in Telugu and English
  const teSensitive = {
    title: 'పల్నాడులో వైరల్ జ్వర కలకలం: 17 మంది ఆసుపత్రిలో చేరిక',
    description: 'ప్రభుత్వ ఆసుపత్రిలో ప్రత్యేక వార్డు ఏర్పాటు చేసిన అధికారులు.',
    beat: 'Health & Civic',
  };
  const enSensitive = {
    title: '12 hospitalized with viral fever in Palnadu; samples sent to Pune NIV',
    description: 'Health teams deployed for containment.',
    beat: 'Health & Civic',
  };
  assert.equal(classifyTonePolicy(teSensitive, testTelCfg).mode, 'STRICT_FACTUAL', 'Telugu viral fever/hospitalization story must trigger STRICT_FACTUAL');
  assert.equal(classifyTonePolicy(enSensitive, testIndCfg).mode, 'STRICT_FACTUAL', 'English hospitalized/viral fever story must trigger STRICT_FACTUAL');

  // 41b. STRICT_FACTUAL hype emoji scrubbing & empty firstComment + normal mobile fold break & Shorts subscribe CTA
  const sensitiveFormatted = await formatStoryForPublish({
    ...teSensitive,
    source: 'Eenadu',
    url: 'https://www.eenadu.net/test-health',
    customCaption: 'పల్నాడులో వైరల్ జ్వర కలకలం 🔥😱 పరీక్షల కోసం నమూనాలు పంపిన అధికారులు!!👇',
    firstComment: 'మీ ఊర్లో పరిస్థితి ఎలా ఉంది?',
  }, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, testTelCfg);
  assert.equal(sensitiveFormatted.toneMode, 'STRICT_FACTUAL');
  assert.equal(/[🔥😱🎉👇🤯🚨]/u.test(sensitiveFormatted.socialCaption), false, 'STRICT_FACTUAL socialCaption must strip hype emojis');
  assert.equal(sensitiveFormatted.socialCaption.includes('!!'), false, 'STRICT_FACTUAL socialCaption must strip double exclamation marks');
  assert.ok(!sensitiveFormatted.firstComment || sensitiveFormatted.firstComment === 'NONE', 'STRICT_FACTUAL story must suppress comment bait');

  const normalFormatted = await formatStoryForPublish({
    title: 'TSRTC announces new Metro feeder bus deadline and free student pass subsidy',
    description: 'Students can apply online before Friday deadline for subsidized feeder pass.',
    beat: 'Education & Jobs',
    source: 'Telangana Today',
    url: 'https://telanganatoday.com/test-feeder',
    location: 'Hyderabad, Telangana',
    customCaption: 'హైదరాబాద్ విద్యార్థులకు శుభవార్త. మెట్రో ఫీడర్ బస్సు పాస్ సబ్సిడీకి శుక్రవారం వరకు దరఖాస్తు గడువు ఉంది.',
  }, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, testTelCfg);
  assert.ok(normalFormatted.socialCaption.includes('\n\n'), 'Single-block curated copy must gain a mobile fold paragraph break');
  assert.ok(
    Object.values(normalFormatted.platformCaptions || {}).some((v) => String(v || '').toLowerCase().includes('subscribe')),
    'Non-sensitive platformCaptions must include YouTube Subscribe CTA',
  );

  // 41c. runQualityGate safety checks using known-valid baseline payload
  const baseValidStory = items[0];
  const baseCard = {
    ...polishedFallback.cardData,
    headline: 'హైదరాబాద్ మెట్రో రెండో దశకు ప్రభుత్వం నిధులు మంజూరు చేసింది',
  };
  const baseCaption = `${polishedFallback.socialCaption}`;

  const baselineGate = runQualityGate({
    story: baseValidStory,
    cardData: baseCard,
    socialCaption: baseCaption,
    skipRender: true,
    mode: 'carousel',
  });
  assert.equal(baselineGate.passed, true, `Clean baseline carousel payload must pass quality gate: ${baselineGate.reasons.join('; ')}`);

  const gateCases = [
    [
      'STRICT_FACTUAL hype emoji block',
      {
        story: baseValidStory,
        cardData: baseCard,
        socialCaption: `${baseCaption}\n😱🔥`,
        skipRender: true,
        mode: 'carousel',
        toneMode: 'STRICT_FACTUAL',
      },
    ],
    [
      'STRICT_FACTUAL firstComment block',
      {
        story: baseValidStory,
        cardData: baseCard,
        socialCaption: baseCaption,
        skipRender: true,
        mode: 'carousel',
        toneMode: 'STRICT_FACTUAL',
        firstComment: 'What do you think? Comment below!',
      },
    ],
    [
      'PII email block',
      {
        story: baseValidStory,
        cardData: baseCard,
        socialCaption: `${baseCaption}\nContact tip desk at news.desk@example.com for details.`,
        skipRender: true,
        mode: 'carousel',
      },
    ],
    [
      'Inline card hashtag block',
      {
        story: baseValidStory,
        cardData: { ...baseCard, headline: 'హైదరాబాద్ #Metro రెండో దశకు ప్రభుత్వం నిధులు మంజూరు చేసింది' },
        socialCaption: baseCaption,
        skipRender: true,
        mode: 'carousel',
      },
    ],
    [
      'Trailing ellipsis headline block',
      {
        story: baseValidStory,
        cardData: { ...baseCard, headline: 'హైదరాబాద్ మెట్రో రెండో దశకు ప్రభుత్వం నిధులు మంజూరు...' },
        socialCaption: baseCaption,
        skipRender: true,
        mode: 'carousel',
      },
    ],
    [
      'Emoji overload block (>8 emojis)',
      {
        story: baseValidStory,
        cardData: baseCard,
        socialCaption: `${baseCaption} 🚀🎉🔥✅📌💡⚡🌟🎯💪`,
        skipRender: true,
        mode: 'carousel',
      },
    ],
    [
      'YouTube Shorts title >100 chars block in video mode',
      {
        story: baseValidStory,
        cardData: baseCard,
        socialCaption: baseCaption,
        skipRender: true,
        mode: 'video',
        platformCaptions: {
          youtubeTitle: 'A'.repeat(105),
        },
      },
    ],
  ];

  for (const [label, gateArgs] of gateCases) {
    const res = runQualityGate(gateArgs);
    assert.equal(res.passed, false, `${label} must fail runQualityGate`);
  }

  // @handle must NOT false-positive as PII email (even with .in / .news suffix)
  const handleCheckGate = runQualityGate({
    story: baseValidStory,
    cardData: baseCard,
    socialCaption: `${baseCaption}\nFollow @enrootone.in and @enrootone.india.news for verified updates.`,
    skipRender: true,
    mode: 'carousel',
  });
  assert.equal(handleCheckGate.passed, true, `Public @handle must not trigger PII email false positive: ${handleCheckGate.reasons.join('; ')}`);

  // 41d. Reach scoring favors breaking (<3h) + utility deadline + verified photo over stale unillustrated filler
  const nowMs = Date.now();
  const breakingUtility = {
    title: 'TGPSC Group 1 hall ticket download opens today ahead of exam deadline',
    description: 'Check eligibility and apply online steps before Friday last date.',
    beat: 'Education & Jobs',
    priorityRank: 1,
    hasExplicitTimestamp: true,
    publishedAt: new Date(nowMs - 90 * 60 * 1000).toISOString(),
    imageUrl: 'https://example.com/tgpsc.jpg',
    location: 'Hyderabad, Telangana',
  };
  const staleFiller = {
    title: 'Routine speech delivered at local auditorium',
    description: 'Leaders attended an evening cultural program.',
    beat: 'Telangana',
    priorityRank: 4,
    hasExplicitTimestamp: true,
    publishedAt: new Date(nowMs - 40 * 3600 * 1000).toISOString(),
    imageUrl: '',
  };
  const hotScore = scoreStoryReachPotential(breakingUtility, testTelCfg, nowMs);
  const staleScore = scoreStoryReachPotential(staleFiller, testTelCfg, nowMs);
  const hotNum = typeof hotScore === 'number' ? hotScore : Number(hotScore?.score ?? 0);
  const staleNum = typeof staleScore === 'number' ? staleScore : Number(staleScore?.score ?? 0);
  assert.ok(hotNum > staleNum + 20, `Expected breaking utility photo score (${hotNum}) >> stale filler (${staleNum})`);
  const rankedReach = rankStoriesForReach([staleFiller, breakingUtility], testTelCfg);
  assert.equal(rankedReach[0].title, breakingUtility.title, 'rankStoriesForReach must rank fresh breaking utility story first');
}

// 42. Rolling 365-day Web Publisher, AdSense STRICT_FACTUAL guard, Discover schema & static buildPagesBundle
{
  const testTelCfg = await loadChannelConfig(REPO_ROOT, 'telugu');
  const testIndCfg = await loadChannelConfig(REPO_ROOT, 'india');

  // 42a. Eligibility guard blocks RSS, SKIP web_status, and thin articles
  assert.equal(shouldPublishStoryToWeb({ sourceType: 'rss', rssParagraphs: ['Long paragraph '.repeat(40)] }).eligible, false, 'RSS fallback must be blocked from AdSense site');
  assert.equal(shouldPublishStoryToWeb({ sourceType: 'sheet_curator', webStatus: 'SKIP', rssParagraphs: ['Long paragraph '.repeat(40)] }).eligible, false, 'web_status=SKIP must exclude story from web');
  assert.equal(shouldPublishStoryToWeb({ sourceType: 'sheet_curator', snippet: 'Too short for AdSense' }).eligible, false, 'Thin article (<420 chars) must be rejected');

  // 42b. Drive =w1200 optimization & YouTube ID fallback
  assert.equal(
    optimizeWebImageUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing').url,
    'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWx=w1200'
  );
  assert.equal(
    optimizeWebImageUrl('AUTO', 'https://youtube.com/shorts/dQw4w9WgXcQ').url,
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  );

  // 42c. Archive write, 365-day prune keeping SAVABLE_GUIDE, and static site build verification
  const tmpWebRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'enrootone-web-'));
  try {
    await fsPromises.cp(path.join(REPO_ROOT, 'public'), path.join(tmpWebRoot, 'public'), { recursive: true });
    await fsPromises.cp(path.join(REPO_ROOT, 'src'), path.join(tmpWebRoot, 'src'), { recursive: true });
    await fsPromises.cp(path.join(REPO_ROOT, 'config'), path.join(tmpWebRoot, 'config'), { recursive: true });
    await fsPromises.mkdir(path.join(tmpWebRoot, 'data', 'state'), { recursive: true });

    const nowMs = Date.UTC(2026, 11, 25, 11, 0, 0);
    const oldMs = nowMs - 400 * 24 * 60 * 60 * 1000;

    const oldRoutine = buildWebArticleRecord({
      story: {
        id: 'old-routine-1',
        sourceType: 'sheet_curator',
        title: 'Old routine traffic advisory across central roads',
        slug: 'old-routine-traffic-advisory',
        link: 'https://example.com/old-routine',
        rssParagraphs: [
          'Central traffic police announced a two-day diversion plan near major junctions for pipeline maintenance work across the city corridor.',
          'Commuters traveling between Lakdikapul and Khairatabad during peak evening hours are advised to take alternate feeder routes via Necklace Road and Mint Compound.',
          'Traffic marshals and signage boards have been stationed at every diversion point to ensure smooth vehicle movement until repair work concludes.'
        ]
      },
      channel: testIndCfg,
      nowMs: oldMs
    }).record;
    oldRoutine.istDate = '2025-11-20';
    oldRoutine.publishedAt = new Date(oldMs).toISOString();
    await appendStoryToWebArchive({ repoRoot: tmpWebRoot, record: oldRoutine });

    const oldGuide = buildWebArticleRecord({
      story: {
        id: 'old-guide-1',
        sourceType: 'sheet_curator',
        title: 'TGPSC One Time Registration step-by-step guide',
        slug: 'tgpsc-otr-step-by-step-guide',
        link: 'https://example.com/tgpsc-otr',
        viralityAngle: 'SAVABLE_GUIDE',
        rssParagraphs: [
          'Candidates preparing for Telangana Public Service Commission notifications must complete their One Time Registration profile accurately before submitting online applications.',
          'Keep scanned Aadhaar card details, SSC memo roll numbers, community certificates, and passport-size photographs ready in the official dimensions specified by TGPSC.',
          'Verifying mobile OTP and saving the unique TGPSC ID avoids last-minute server errors on closing application deadlines across major recruitment drives.'
        ]
      },
      channel: testTelCfg,
      nowMs: oldMs
    }).record;
    oldGuide.istDate = '2025-11-20';
    oldGuide.publishedAt = new Date(oldMs).toISOString();
    await appendStoryToWebArchive({ repoRoot: tmpWebRoot, record: oldGuide });

    const liveTeVideo = await publishStoryToWebArchive({
      repoRoot: tmpWebRoot,
      story: {
        id: 'live-te-vid-1',
        sourceType: 'sheet_curator',
        title: 'హైదరాబాద్ మెట్రో రెండో దశ కొత్త మార్గాలు మరియు స్టేషన్ల వివరాలు',
        link: 'https://example.com/hyd-metro-2',
        viralityAngle: 'SAVABLE_GUIDE',
        beat: 'Transport',
        location: 'Hyderabad, Telangana',
        imageUrl: 'https://drive.google.com/file/d/1DemoDriveImgId12345/view',
        rssParagraphs: [
          'హైదరాబాద్ మెట్రో రెండో దశ విస్తరణలో భాగంగా రాష్ట్ర ప్రభుత్వం కీలక కారిడార్ల ప్రతిపాదనలకు తుది ఆమోదం తెలిపింది.',
          'శంషాబాద్ విమానాశ్రయం నుంచి నగరంలోని ప్రధాన ఐటీ మరియు నివాస ప్రాంతాలను కలుపుతూ కొత్త స్టేషన్లు అందుబాటులోకి రానున్నాయి.',
          'రోజువారీ ప్రయాణికులకు ట్రాఫిక్ ఇబ్బందులు తగ్గడంతో పాటు ప్రయాణ సమయం గణనీయంగా ఆదా అవుతుందని అధికారులు వెల్లడించారు.'
        ],
        webHighlights: '• 76 కిలోమీటర్ల కొత్త మెట్రో మార్గాలు\n• శంషాబాద్ ఎయిర్‌పోర్ట్‌కు నేరుగా మెట్రో కనెక్టివిటీ\nQ: రెండో దశలో మొత్తం ఎన్ని కారిడార్లు ఉన్నాయి?\nA: ప్రధానంగా ఐటీ, ఓల్డ్ సిటీ మరియు ఎయిర్‌పోర్ట్ మార్గాలను కలుపుతూ కొత్త కారిడార్లు ప్రతిపాదించారు.'
      },
      pubRes: { youtubeId: 'dQw4w9WgXcQ', instagramPermalink: 'https://www.instagram.com/reel/abc123/' },
      channel: testTelCfg,
      mode: 'video',
      nowMs
    });
    assert.equal(liveTeVideo.written, true, 'Curated Telugu video story with full body must write web shard');
    assert.equal(liveTeVideo.record.youtubeId, 'dQw4w9WgXcQ');
    assert.equal(liveTeVideo.record.imageUrl, 'https://lh3.googleusercontent.com/d/1DemoDriveImgId12345=w1200');
    assert.equal(liveTeVideo.record.faqs.length, 1);

    const liveInSensitive = await publishStoryToWebArchive({
      repoRoot: tmpWebRoot,
      story: {
        id: 'live-in-tragic-1',
        sourceType: 'sheet_curator',
        title: 'Four injured in highway pile-up near Vijayawada bypass; rescue teams respond',
        slug: 'vijayawada-bypass-highway-rescue-update',
        link: 'https://example.com/vja-rescue',
        viralityAngle: 'STRICT_FACTUAL',
        beat: 'Health & Civic',
        rssParagraphs: [
          'Emergency response crews cleared traffic near the Vijayawada bypass early Friday after four motorists suffered injuries in a multi-vehicle collision amid dense fog.',
          'All injured passengers were shifted to the government general hospital where doctors confirmed their condition is stable and under close medical supervision.',
          'Highway patrol officials urged early morning drivers to use fog lamps and maintain safe braking distances along stretch intersections.'
        ]
      },
      polished: { toneMode: 'STRICT_FACTUAL' },
      channel: testIndCfg,
      mode: 'carousel',
      nowMs
    });
    assert.equal(liveInSensitive.written, true);
    assert.equal(liveInSensitive.record.isSensitive, true);
    assert.equal(liveInSensitive.record.adSenseAllowed, false);

    // Prune shards > 365 days old: oldRoutine removed, oldGuide migrated to evergreen.telugu.json
    const pruneOut = await pruneExpiredWebShards({ repoRoot: tmpWebRoot, maxAgeDays: 365, keepGuides: true, nowMs });
    assert.ok(pruneOut.removedFiles.includes('2025-11-20.india.json'));
    assert.ok(pruneOut.removedFiles.includes('2025-11-20.telugu.json'));
    assert.equal(pruneOut.preservedGuides, 1, 'SAVABLE_GUIDE from expired day shard must preserve into evergreen file');

    const loaded = await loadAllWebArticles({ repoRoot: tmpWebRoot });
    assert.equal(loaded.articles.some(a => a.id === 'old-routine-1'), false, 'Expired routine news must not load');
    assert.equal(loaded.articles.some(a => a.id === 'old-guide-1'), true, 'Preserved evergreen guide must remain available');
    assert.equal(loaded.articles.length, 3);

    // Build complete static site bundle in temp _site
    const tmpSite = path.join(tmpWebRoot, '_site');
    const buildRes = await buildPagesBundle({
      repoRoot: tmpWebRoot,
      siteDir: tmpSite,
      siteOrigin: 'https://enrootone.podu.dev',
      adsenseClient: 'ca-pub-1234567890123456',
      ga4MeasurementId: 'G-ENROOT1234',
      gscVerification: 'verifyToken_1234567890'
    });
    assert.equal(buildRes.articleCount, 3);

    const [homeHtml, inEditionHtml, teEditionHtml, inAliasHtml, teAliasHtml, jobsHtml, notFoundHtml, manifestJson, adminHtml, robotsTxt, sitemapXml, rssXml, adsTxt, teVidHtml, inSensHtml] = await Promise.all([
      fsPromises.readFile(path.join(tmpSite, 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'in', 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'te', 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'india', 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'telugu', 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'jobs', 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, '404.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'site.webmanifest'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'admin.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'robots.txt'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'sitemap.xml'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'rss.xml'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'ads.txt'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'te', liveTeVideo.record.slug, 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(tmpSite, 'in', 'vijayawada-bypass-highway-rescue-update', 'index.html'), 'utf8')
    ]);

    assert.ok(homeHtml.includes('max-image-preview:large'));
    assert.ok(homeHtml.includes('India, beyond the headlines.') && homeHtml.includes('edition-portal-card'), 'Universal landing page must render edition portal cards');
    assert.ok(homeHtml.includes('G-ENROOT1234') && homeHtml.includes('googletagmanager.com/gtag/js?id=G-ENROOT1234'), 'GA4 tag must render when configured');
    assert.ok(homeHtml.includes('verifyToken_1234567890'), 'Search Console verification meta must render when configured');
    assert.ok(homeHtml.includes('id="theme-toggle-btn"'), 'Responsive Light/Dark theme toggle must render');
    assert.ok(homeHtml.includes('id="menu-toggle-btn"') && homeHtml.includes('id="mobile-nav-drawer"') && homeHtml.includes('nav-mobile-tabs'), 'Proper mobile header menu toggle and tabs must render');
    assert.ok(
      homeHtml.indexOf('href="./in/"') < homeHtml.indexOf('href="./te/"')
      && homeHtml.indexOf('href="./te/"') < homeHtml.indexOf('href="./jobs/"'),
      'Nav links must order Latest -> India (middle) -> Telugu -> Jobs'
    );
    assert.ok(inEditionHtml.includes('vijayawada-bypass-highway-rescue-update') && !inEditionHtml.includes('tgpsc-otr-step-by-step-guide'), 'India edition must scope strictly to India articles');
    assert.ok(teEditionHtml.includes('tgpsc-otr-step-by-step-guide') && !teEditionHtml.includes('vijayawada-bypass-highway-rescue-update'), 'Telugu edition must scope strictly to Telugu articles');
    assert.ok(inAliasHtml.includes('https://enrootone.podu.dev/in/') && teAliasHtml.includes('https://enrootone.podu.dev/te/'), 'Alias redirects /india/ and /telugu/ must point to canonical /in/ and /te/');
    assert.ok(jobsHtml.includes('Dedicated Job Notifications Hub') && jobsHtml.includes('Coming Soon'), 'Jobs hub must render clean empty launch state');
    assert.ok(
      homeHtml.includes('href="./in/headlines/"')
      && homeHtml.includes('href="./in/latest/"')
      && homeHtml.includes('href="./in/swiper/"')
      && homeHtml.includes('href="./in/reels/"'),
      'Bottom navbar must expose Home, Headlines, Latest, Swiper, and Reels'
    );
    assert.ok(
      homeHtml.includes('id="nav-progress-bar"')
      && homeHtml.includes('id="offline-banner"')
      && homeHtml.includes('id="ui-toast"')
      && homeHtml.includes('id="back-to-top"'),
      'Homepage must include nav loader, offline banner, toast, and back-to-top'
    );
    assert.equal(homeHtml.includes('filter-chip'), false, 'Homepage must keep feed uncluttered without category filter chip bar');
    assert.ok(notFoundHtml.includes('ERROR 404') && notFoundHtml.includes('Story or Page Not Found') && notFoundHtml.includes('noindex,follow'), '404.html error page must render cleanly');
    const parsedManifest = JSON.parse(manifestJson);
    assert.equal(parsedManifest.short_name, 'EnrootOne');
    assert.equal(parsedManifest.start_url, '/');
    assert.equal(parsedManifest.scope, '/');
    assert.ok(sitemapXml.includes('https://enrootone.podu.dev/jobs/'), 'Sitemap must include /jobs/ route');
    assert.ok(adminHtml.includes('noindex,nofollow'), '_site/admin.html must have noindex,nofollow meta');
    assert.ok(robotsTxt.includes('Disallow: /admin.html') && robotsTxt.includes('Sitemap: https://enrootone.podu.dev/sitemap.xml'));
    assert.ok(sitemapXml.includes('https://enrootone.podu.dev/in/vijayawada-bypass-highway-rescue-update/'));
    assert.ok(rssXml.includes('<rss version="2.0">'));
    assert.equal(adsTxt.trim(), 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0');

    assert.ok(teVidHtml.includes('NewsArticle') && teVidHtml.includes('FAQPage') && teVidHtml.includes('BreadcrumbList'));
    assert.ok(teVidHtml.includes('id="read-progress-fill"'), 'Video article must render read progress indicator');
    assert.ok(teVidHtml.includes('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'Video article must redirect to YouTube Shorts');
    assert.equal(teVidHtml.includes('youtube-nocookie.com/embed/'), false, 'Video article must not embed YouTube iframe');
    assert.ok(teVidHtml.includes('api.whatsapp.com/send'), 'Article page must render WhatsApp share button');
    assert.ok(teVidHtml.includes('ca-pub-1234567890123456'), 'Non-sensitive article must allow AdSense when configured');

    assert.ok(inSensHtml.includes('data-sensitive="true"'));
    assert.equal(inSensHtml.includes('adsbygoogle'), false, 'STRICT_FACTUAL article must suppress AdSense scripts & slots');
    assert.equal(inSensHtml.includes('ca-pub-1234567890123456'), false, 'STRICT_FACTUAL article must omit AdSense publisher client');
  } finally {
    await fsPromises.rm(tmpWebRoot, { recursive: true, force: true });
  }
}

// 43. Automatic Facebook First Comment & YouTube Description article links (IG kept link-free) + custom domain CNAME resolution
{
  const testTelCfg = await loadChannelConfig(REPO_ROOT, 'telugu');
  const testIndCfg = await loadChannelConfig(REPO_ROOT, 'india');

  assert.equal(DEFAULT_WEB_ORIGIN, 'https://enrootone.podu.dev');
  assert.equal(resolveWebSiteBasePath('https://enrootone.podu.dev'), '/');
  assert.equal(
    await resolveWebSiteOrigin({ repoRoot: REPO_ROOT, env: { GITHUB_REPOSITORY: 'EggadiRanjith/enrootone' } }),
    'https://enrootone.podu.dev',
    'public/CNAME must resolve custom domain https://enrootone.podu.dev automatically'
  );

  const curatedInStory = {
    id: 'art-in-99',
    sourceType: 'sheet_curator',
    slug: 'rbi-repo-rate-cut-guide',
    title: 'RBI Policy Update: Home loan EMIs and FD rates outlook',
    rssParagraphs: [
      'The Reserve Bank of India monetary policy committee reviewed benchmark borrowing costs and inflation trajectory across key urban and rural consumer sectors nationwide.',
      'Economists expect balanced commercial bank liquidity conditions to support affordable housing borrowers, infrastructure investment, and small businesses throughout the fiscal year.',
      'Borrowers on floating-rate repo-linked home and vehicle loans can monitor quarterly interest reset notices via their bank mobile portal directly.'
    ]
  };
  const socialLinksIn = buildSocialWebLinks({
    story: curatedInStory,
    channel: testIndCfg,
    youtubeDescription: 'Full RBI policy briefing.\n\nSource: RBI',
    firstComment: 'Will your home loan EMI drop this quarter?',
    toneMode: 'ENGAGING_HUMAN',
    siteOrigin: 'https://enrootone.podu.dev'
  });
  assert.equal(socialLinksIn.isDirectArticle, true);
  assert.equal(socialLinksIn.articleUrl, 'https://enrootone.podu.dev/in/rbi-repo-rate-cut-guide/');
  assert.equal(socialLinksIn.igFirstComment, 'Will your home loan EMI drop this quarter?', 'Instagram comment must stay URL-free');
  assert.ok(
    socialLinksIn.fbFirstComment.includes('Will your home loan EMI drop this quarter?')
    && socialLinksIn.fbFirstComment.includes('Read full report: https://enrootone.podu.dev/in/rbi-repo-rate-cut-guide/'),
    'Facebook First Comment must include clickable direct article link'
  );
  assert.ok(
    socialLinksIn.youtubeDescription.includes('Read full report: https://enrootone.podu.dev/in/rbi-repo-rate-cut-guide/'),
    'YouTube description must include direct article link'
  );

  // Sensitive STRICT_FACTUAL post keeps neutral factual link and zero engagement bait
  const sensLinks = buildSocialWebLinks({
    story: { ...curatedInStory, viralityAngle: 'STRICT_FACTUAL' },
    channel: testTelCfg,
    youtubeDescription: 'Official safety update.',
    firstComment: '',
    toneMode: 'STRICT_FACTUAL',
    siteOrigin: 'https://enrootone.podu.dev'
  });
  assert.equal(sensLinks.igFirstComment, '');
  assert.equal(sensLinks.fbFirstComment, 'పూర్తి వివరాలు: https://enrootone.podu.dev/te/rbi-repo-rate-cut-guide/');
  assert.equal(/[🔥😱🎉👇🤯🚨]/.test(sensLinks.fbFirstComment), false, 'STRICT_FACTUAL FB link comment must contain zero hype emojis');

  // Thin video without full article falls back safely to edition hub URL (never 404 link)
  const thinVideoTarget = buildWebArticleUrl({
    story: { id: 'vid-short-1', sourceType: 'sheet_curator', title: 'Short clip', snippet: 'Short video update', videoUrl: 'https://res.cloudinary.com/demo/video/upload/v1/a.mp4' },
    channel: testIndCfg,
    siteOrigin: 'https://enrootone.podu.dev'
  });
  assert.equal(thinVideoTarget.isDirectArticle, false);
  assert.equal(thinVideoTarget.url, 'https://enrootone.podu.dev/in/');
}

// 44. Instagram 9:16 Story cross-post frame & Cloudinary padding fallback (prevents 4:5 edge cropping)
{
  assert.equal(
    buildCloudinaryStoryImageUrl('https://res.cloudinary.com/demo/image/upload/v1700/enrootone/india/s1/slide-01.png'),
    'https://res.cloudinary.com/demo/image/upload/c_fit,w_984,h_1230/c_pad,w_1080,h_1920,b_rgb:171917,f_png/v1700/enrootone/india/s1/slide-01.png'
  );
  assert.equal(
    buildCloudinaryStoryImageUrl('https://res.cloudinary.com/demo/image/upload/c_pad,w_1080,h_1920,b_rgb:171917/v1700/a.png'),
    'https://res.cloudinary.com/demo/image/upload/c_pad,w_1080,h_1920,b_rgb:171917/v1700/a.png'
  );
  assert.equal(
    buildCloudinaryStoryImageUrl('https://cdn.example.com/custom.png'),
    'https://cdn.example.com/custom.png'
  );
  assert.equal(buildCloudinaryStoryImageUrl(''), '');

  const autopostSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/autopost.mjs'), 'utf8');
  assert.ok(autopostSrc.includes('buildCloudinaryStoryImageUrl'), 'autopost.mjs must wire Cloudinary 9:16 padding fallback');
  assert.ok(autopostSrc.includes('renderStoryFrame'), 'autopost.mjs must generate 9:16 Story PNG via renderStoryFrame');
  assert.ok(autopostSrc.includes('storyCrosspostMediaUrl'), 'publishInstagramStory must receive 9:16 storyCrosspostMediaUrl');

  const tmpStoryDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'enrootone-story-9x16-'));
  const storyRenderer = await createBatchRenderer(REPO_ROOT);
  try {
    const renderedSlides = await storyRenderer.renderOne({
      presetId: 'alert-brief',
      cardData: {
        kicker: 'ALERT',
        headline: 'FAILED UPI, ATM OR IMPS? RBI ORDERS ₹100 DAILY AUTO-COMPENSATION WITHOUT COMPLAINTS',
        summary: 'Reserve Bank of India has issued new customer protection directions guaranteeing ₹100 per day automatic compensation when failed transactions are not reversed within stipulated timelines.',
        source: 'ENROOTONE.INDIA.NEWS',
        meta: 'NEW DELHI · BANKING DESK',
        cta: 'SWIPE FOR FULL RULES →',
        highlightWords: ['₹100'],
        slides: [
          {
            type: 'point',
            title: 'Key Rule',
            body: 'Banks must credit failed ATM, UPI, or IMPS reversal funds automatically within T+1 to T+5 working days depending on payment rail.',
            textOnly: true
          }
        ]
      },
      outDir: tmpStoryDir
    });
    assert.ok(renderedSlides.length >= 2);
    const coverDims = getImageDimensions(renderedSlides[0].buffer);
    assert.deepEqual(coverDims, { width: 1080, height: 1350 }, 'Feed carousel slide must keep exact 4:5 (1080x1350) layout');

    const storyFrame = await storyRenderer.renderStoryFrame({
      coverBuffer: renderedSlides[0].buffer,
      outDir: tmpStoryDir,
      footerLabel: 'FULL CAROUSEL BRIEFING ON OUR FEED'
    });
    assert.equal(storyFrame.fileName, 'story-9x16.png');
    assert.ok(storyFrame.buffer.length > 20000);
    const storyDims = getImageDimensions(storyFrame.buffer);
    assert.deepEqual(storyDims, { width: 1080, height: 1920 }, 'IG Story frame must output exact 9:16 (1080x1920) dimensions');
  } finally {
    await storyRenderer.close();
    await fsPromises.rm(tmpStoryDir, { recursive: true, force: true });
  }
}

// 45. Website article photo preservation: data:image URIs never overwrite Drive/resolved URLs, plus local video poster save & orphan pruning
{
  const testIndCfg45 = await loadChannelConfig(REPO_ROOT, 'india');
  const curatedDriveStory = {
    id: 'art-drive-1',
    sourceType: 'sheet_curator',
    title: 'RBI Orders ₹100 Daily Auto-Compensation For Failed UPI',
    imageUrl: 'https://lh3.googleusercontent.com/d/16sX201wIxbSUsSthBXjQ1kGTBUI4czc_',
    rssParagraphs: [
      'The Reserve Bank of India issued digital payment protection directions mandating ₹100 automatic daily compensation for delayed failed UPI, ATM, and IMPS reversals nationwide.',
      'Failed peer-to-peer transfers must reverse within T+1 working day while merchant and ATM failures carry strict settlement windows enforced across all commercial banks.',
      'Customers do not need to file complaints manually because banks must credit delayed settlement compensation automatically and provide in-app dispute reference tracking numbers.'
    ]
  };
  const builtFromDataUri = buildWebArticleRecord({
    story: curatedDriveStory,
    cardData: { headline: curatedDriveStory.title, imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' },
    polished: { locationSignals: { locationDisplay: 'Mumbai, Maharashtra' } },
    channel: testIndCfg45,
    mode: 'carousel'
  });
  assert.equal(builtFromDataUri.eligible, true);
  assert.equal(
    builtFromDataUri.record.imageUrl,
    'https://lh3.googleusercontent.com/d/16sX201wIxbSUsSthBXjQ1kGTBUI4czc_=w1200',
    'data:image URI in cardData must never shadow story.imageUrl Google Drive link'
  );
  assert.equal(builtFromDataUri.record.isDriveHosted, true);

  const builtFromResolved = buildWebArticleRecord({
    story: { ...curatedDriveStory, id: 'art-scraped-2', imageUrl: '' },
    cardData: { headline: curatedDriveStory.title, imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' },
    polished: { media: { resolvedImageUrl: 'https://example.com/news-photo.jpg' } },
    channel: testIndCfg45,
    mode: 'carousel'
  });
  assert.equal(builtFromResolved.record.imageUrl, 'https://example.com/news-photo.jpg');

  // Local video poster saving + relative prefix resolution + Reel link rendering + orphan cleanup
  const tmpPosterRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'enrootone-poster-'));
  try {
    await Promise.all([
      fsPromises.cp(path.join(REPO_ROOT, 'public'), path.join(tmpPosterRoot, 'public'), { recursive: true }),
      fsPromises.cp(path.join(REPO_ROOT, 'src'), path.join(tmpPosterRoot, 'src'), { recursive: true }),
      fsPromises.cp(path.join(REPO_ROOT, 'config'), path.join(tmpPosterRoot, 'config'), { recursive: true })
    ]);
    const fakeJpg = Buffer.alloc(6000, 0xff);
    fakeJpg[0] = 0xff;
    fakeJpg[1] = 0xd8;
    const savedPosterRel = await saveWebArticlePosterFile({
      repoRoot: tmpPosterRoot,
      storyId: 'vid_poster_99',
      imageBuffer: fakeJpg,
      ext: 'jpg'
    });
    assert.equal(savedPosterRel, 'data/web/media/vid_poster_99.jpg');

    const nowMs45 = Date.UTC(2026, 11, 25, 18, 0, 0);
    const oldMs45 = nowMs45 - 400 * 86400000;
    const oldOrphanPoster = await saveWebArticlePosterFile({
      repoRoot: tmpPosterRoot,
      storyId: 'vid_orphan_1',
      imageBuffer: fakeJpg,
      ext: 'jpg'
    });
    await publishStoryToWebArchive({
      repoRoot: tmpPosterRoot,
      story: {
        id: 'vid_orphan_1',
        sourceType: 'sheet_curator',
        title: 'Old routine video story from last year',
        rssParagraphs: curatedDriveStory.rssParagraphs,
        publishedAt: new Date(oldMs45).toISOString()
      },
      pubRes: { webPosterPath: oldOrphanPoster },
      channel: testIndCfg45,
      mode: 'video',
      nowMs: oldMs45
    });
    const vidRes45 = await publishStoryToWebArchive({
      repoRoot: tmpPosterRoot,
      story: {
        id: 'vid_poster_99',
        sourceType: 'sheet_curator',
        title: 'India Freight Rail Record Video Report',
        rssParagraphs: curatedDriveStory.rssParagraphs,
        publishedAt: new Date(nowMs45).toISOString()
      },
      pubRes: {
        webPosterPath: savedPosterRel,
        instagramPermalink: 'https://www.instagram.com/reel/DemoReel123/',
        facebookPermalink: '/reel/999888777/'
      },
      channel: testIndCfg45,
      mode: 'video',
      nowMs: nowMs45
    });

    await pruneExpiredWebShards({ repoRoot: tmpPosterRoot, maxAgeDays: 365, nowMs: nowMs45 });
    assert.equal(fs.existsSync(path.join(tmpPosterRoot, 'data/web/media/vid_orphan_1.jpg')), false, 'Orphaned poster for pruned shard must be deleted');
    assert.equal(fs.existsSync(path.join(tmpPosterRoot, 'data/web/media/vid_poster_99.jpg')), true, 'Active poster must remain');

    const siteOut45 = path.join(tmpPosterRoot, '_site');
    await buildPagesBundle({ repoRoot: tmpPosterRoot, siteDir: siteOut45, siteOrigin: 'https://enrootone.podu.dev' });
    const [homeP45, inHubP45, artP45, robotsP45] = await Promise.all([
      fsPromises.readFile(path.join(siteOut45, 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(siteOut45, 'in/index.html'), 'utf8'),
      fsPromises.readFile(path.join(siteOut45, 'in', vidRes45.record.slug, 'index.html'), 'utf8'),
      fsPromises.readFile(path.join(siteOut45, 'robots.txt'), 'utf8')
    ]);
    assert.ok(homeP45.includes('src="./data/web/media/vid_poster_99.jpg"') && homeP45.includes('badge video">REEL<'));
    assert.ok(inHubP45.includes('src="../data/web/media/vid_poster_99.jpg"'));
    assert.ok(artP45.includes('src="../../data/web/media/vid_poster_99.jpg"'));
    assert.ok(artP45.includes('https://enrootone.podu.dev/data/web/media/vid_poster_99.jpg'));
    assert.ok(artP45.includes('id="play-ig-reel-btn"') && artP45.includes('https://www.instagram.com/reel/DemoReel123/embed/'));
    assert.ok(artP45.includes('Watch on Instagram Reels'));
    assert.ok(robotsP45.includes('Allow: /data/web/media/'));
  } finally {
    await fsPromises.rm(tmpPosterRoot, { recursive: true, force: true });
  }
}

console.log('All automation collector, gatekeeper, failure-check, timestamp, tone-policy, fact-validator, sheet, and reach tests passed.');
