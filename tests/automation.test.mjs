import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { buildCloudStockQuery, buildOpenAiImagePrompt, canonicalizeStoryUrl, decodeHtmlEntities, extractArticleFromHtml, extractCloudinaryPosterUrl, filterFreshCandidates, getImageDimensions, isPostSubmodeEnabled, isSimilarTitle, isTsApRelevantStory, loadChannelConfig, parseCsvRows, parseFeedTimestamp, parseHashtagList, pickBalancedBatch, rankStoriesByImportance, resolveStoryMediaNode, sheetRowsToStories } from '../src/automation/collect.mjs';
import { classifyTonePolicy, loadBrowserMatcherContext, polishStoryWithSafeAI } from '../src/automation/ai_polish.mjs';
import { assessCoverInfo, runQualityGate, shouldHoldForHumanApproval } from '../src/automation/gatekeeper.mjs';
import { postFacebookFirstComment, postInstagramFirstComment, publishFacebookReel, publishFacebookSinglePhoto, resolvePageAccessToken, verifyMetaAccessToken } from '../src/automation/meta_publisher.mjs';
import { extractCloudinaryAssetFromUrl } from '../src/automation/storage_host.mjs';
import { buildYoutubeShortTitle, isYoutubeConfigured, publishYoutubeShort } from '../src/automation/youtube_publisher.mjs';
import { computeAdaptiveVideoMediaBox, computeCenterFocusTransform, fitCompactHook, interpolateFocusX, resolveVideoMastheadVisibility, resolveVideoShowcaseMode } from '../src/video/layout_policy.mjs';
import { computeCenterFocusKeyframesFromRgb } from '../src/automation/render_video.mjs';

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

// 4. Deterministic card context & safe editorial polish (0 external AI calls)
const { ENGINE, TEMPLATES } = await loadBrowserMatcherContext(REPO_ROOT);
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
  const polishedDirect = await polishStoryWithSafeAI(items[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);
  assert.equal(calledExternalAi, false, 'Must use 0 external AI HTTP calls');
  assert.equal(polishedDirect.aiUsed, false);
  assert.equal(1 + polishedDirect.cardData.slides.length, 2);
  assert.ok(polishedDirect.socialCaption.includes('Credits: Source ABP Desam'));

  const metroDirect = await polishStoryWithSafeAI(medakStory, { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);
  assert.equal(calledExternalAi, false);
  assert.ok(metroDirect.cardData.slides[0].body.includes('45 km'), 'Must preserve full verified matcher.js slide body');
  assert.ok(metroDirect.socialCaption.includes('#EnrootOne'));
  assert.ok(metroDirect.socialCaption.includes('#Hyderabad') || metroDirect.socialCaption.includes('#Telangana'));
} finally {
  globalThis.fetch = origFetch;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
}
const polishedFallback = await polishStoryWithSafeAI(items[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT);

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

// 6. Verify TS & AP Sheet-driven channel configuration loads cleanly
const tsapCfg = await loadChannelConfig(REPO_ROOT, 'ts-ap');
assert.ok(tsapCfg.sheetId && tsapCfg.drainAllReady === true);
assert.ok(tsapCfg.constraints.maxPostsPerRun >= 1 && tsapCfg.constraints.maxStoryAgeHours === 72);
assert.equal(tsapCfg.postingBrand, 'enrootone.telugu.news');

const customPolished = await polishStoryWithSafeAI(
  {
    id: 'tsap-metro-1',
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
  tsapCfg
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
assert.equal(isTsApRelevantStory({ title: 'US to halt religious worker visas', snippet: 'Washington: State Department stops EB-4 visas.' }), false);
assert.equal(isTsApRelevantStory({ title: 'Lokesh speaks in Assembly', snippet: 'Amaravati: Andhra Pradesh Assembly discussed delimitation.' }), true);

const initialCard = (await loadBrowserMatcherContext(REPO_ROOT)).MATCHER.buildCardDataForStory({
  title: 'Leaders debate Telangana river water allocation',
  publisher: 'Telangana Today',
  rssParagraphs: ['Hyderabad: Former Minister and Suryapet MLA G. Jagadish Reddy stated on Monday that regional irrigation projects require strict legal protection across every basin.']
}, {}, tsapCfg);
assert.ok(initialCard.summary.includes('Jagadish Reddy'), 'Initial "G." must not truncate summary mid-name');

const lokeshApCard = (await loadBrowserMatcherContext(REPO_ROOT)).MATCHER.buildCardDataForStory({
  title: 'Lokesh pans Congress double standards on delimitation',
  publisher: 'The Hans India',
  regionHint: 'andhra-pradesh',
  rssParagraphs: [
    'IT and HRD Minister Nara Lokesh with women legislators in the Assembly on Monday',
    'Amaravati: Minister for IT and HRD Nara Lokesh on Monday accused the Congress party of creating political divisions over the Delimitation Bills.'
  ]
}, {}, tsapCfg);
assert.equal(lokeshApCard.kicker, 'ANDHRA PRADESH', 'AP feed story should keep ANDHRA PRADESH kicker');
assert.ok(lokeshApCard.summary.startsWith('Amaravati:'), `Should skip photo caption for summary, got: ${lokeshApCard.summary}`);

// 6d. When no suitable photo exists (hasPhoto=false), matcher MUST choose text-first layout even for sports/weather/launch stories
const { MATCHER: M, TEMPLATES: T } = await loadBrowserMatcherContext(REPO_ROOT);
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
}, {}, tsapCfg);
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
}, {}, tsapCfg);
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
}, { imageUrl: 'https://cdn.example.test/hyderabad-innovation.jpg', sourceKind: 'news_image' }, tsapCfg);
assert.ok(visualContinuityCard.slides.length >= 1, 'Image-led story should have content slides');
assert.ok(visualContinuityCard.slides.every(slide => slide.imageUrl), 'Every content slide should carry a visual image URL');
assert.ok(visualContinuityCard.slides.every(slide => slide.imageTreatment === 'continuity'), 'Inherited story imagery should be marked as continuity');
assert.ok(visualContinuityCard.slides.every(slide => slide.textOnly === false), 'Image-led content slides should not be text-only');

// 6f. Unconditional single fixed template lock across every news category
assert.equal(T.length, 1, 'Registry should hold only the single fixed template');
assert.equal(T[0].id, 'post-001');
const cricketMatch = M.explainPresetMatch({ title: 'Kohli hits 56th ODI century in Mumbai win', snippet: 'India chase down target comfortably.' }, T, true, tsapCfg);
assert.equal(cricketMatch.preset.id, 'post-001');
const weatherNoPhoto = M.explainPresetMatch({ title: 'IMD issues coastal rain and fog alert', snippet: 'Heavy showers forecast over next 2 days.' }, T, false, tsapCfg);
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
assert.equal(typeof tsapCfg.automationEnabled, 'boolean');
assert.equal(typeof tsapCfg.autoPostEnabled, 'boolean');
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }, { id: 'ts-ap', autoPostEnabled: false }).hold, true);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }, { id: 'ts-ap', autoPostEnabled: true }).hold, false);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'STRICT_FACTUAL' }, { id: 'ts-ap', autoPostEnabled: true, constraints: { holdSensitive: true } }).hold, true);

process.env.HOLD_SENSITIVE = 'true';
assert.equal(shouldHoldForHumanApproval({ toneMode: 'STRICT_FACTUAL' }).hold, true);
assert.equal(shouldHoldForHumanApproval({ toneMode: 'ENGAGING_HUMAN' }).hold, false);
delete process.env.HOLD_SENSITIVE;

// 7. Parse all browser scripts cleanly so syntax regressions (e.g. illegal continue) fail fast
for (const relScript of [
  'src/engine/design_tokens.js',
  'src/engine/renderer.js',
  'src/engine/registry.js',
  'src/engine/matcher.js',
  'src/studio/admin.js',
  'src/studio/single.js'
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

const sheetPolished = await polishStoryWithSafeAI(sheetStories[0], { imageUrl: '', sourceKind: 'backdrop_only', credit: '' }, REPO_ROOT, tsapCfg);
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
assert.equal(tsapCfg.postMode, 'carousel');
assert.equal(tsapCfg.imageStatusColumn, 'status');
assert.equal(tsapCfg.videoStatusColumn, 'video_status');
assert.equal(tsapCfg.videoDurationSeconds, 3.1);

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
assert.equal(tsapCfg.aiImagePrimary, false);
assert.equal(tsapCfg.aiImageModel, 'gpt-image-2.5-flare');
assert.equal(tsapCfg.aiImageQuality, 'low');
assert.equal(tsapCfg.aiImageSize, '1024x1024');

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
      aiImageModel: tsapCfg.aiImageModel,
      aiImageQuality: tsapCfg.aiImageQuality,
      aiImageSize: tsapCfg.aiImageSize,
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
const minimalPolished = await polishStoryWithSafeAI(
  minimalSheetStories[0],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'cloudinary_video', credit: 'Video: Citizen Clip' },
  REPO_ROOT,
  tsapCfg
);
const minimalVideoGate = runQualityGate({
  story: minimalSheetStories[0],
  cardData: minimalPolished.cardData,
  socialCaption: minimalPolished.socialCaption,
  files: [{ fileName: 'clip.mp4', buffer: validMp4, durationSeconds: 12.5 }],
  constraints: tsapCfg.constraints,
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

// 21. All real video clips use BIG_VIDEO_HERO (huge video + minimal text); static 3.1s cards use FULL_STORY_READER
assert.equal(
  resolveVideoShowcaseMode({
    hasVideo: true,
    mood: 'CELEBRATION',
    text: 'విశాఖ వన్డేకు ముందు కోహ్లీ క్రేజ్: ఎయిర్‌పోర్టులో ఆటోగ్రాఫ్',
    bodyLen: 820
  }),
  'BIG_VIDEO_HERO'
);
assert.equal(
  resolveVideoShowcaseMode({
    hasVideo: true,
    mood: 'POSITIVE',
    text: 'ఏపీ క్యాబినెట్ వరాలు: విశాఖలో ఐటీ సిటీ, హౌసింగ్ లబ్ధిదారులకు రిజిస్ట్రేషన్ మాఫీ',
    bodyLen: 880
  }),
  'BIG_VIDEO_HERO'
);
assert.equal(
  resolveVideoShowcaseMode({
    hasVideo: false,
    mood: 'POSITIVE',
    text: 'ఏపీ క్యాబినెట్ వరాలు: విశాఖలో ఐటీ సిటీ',
    bodyLen: 880
  }),
  'FULL_STORY_READER'
);
const clippedHook = fitCompactHook(
  'శ్రీలంకతో వన్డే సిరీస్ కోసం విశాఖపట్నం బయలుదేరిన టీమిండియా స్టార్ విరాట్ కోహ్లీ ముంబై ఎయిర్‌పోర్టులో అభిమానికి ఆటోగ్రాఫ్ ఇచ్చి మనసులు గెలుచుకున్నాడు. ' + 'మరిన్ని వివరాలు '.repeat(12),
  190
);
assert.ok(clippedHook.length <= 192);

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

const metroPolished = await polishStoryWithSafeAI(
  commentRows[0],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  tsapCfg
);
assert.equal(metroPolished.firstComment, 'మీ రూట్‌లో మెట్రో స్టేషన్ ఎక్కడ వస్తే బాగుంటుంది? 👇');
assert.ok(!metroPolished.socialCaption.startsWith('📍 TELANGANA:'), 'Fallback caption must lead with punchy hook without TELANGANA: prefix');

const tragicPolished = await polishStoryWithSafeAI(
  commentRows[1],
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  tsapCfg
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
assert.equal(tsapCfg.fixedTemplate, 'post-001');

// YouTube Shorts credential isolation: ts-ap tokens must NEVER leak to india
assert.equal(
  isYoutubeConfigured({ YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'csec', YOUTUBE_REFRESH_TOKEN: 'tsap_ref' }, indiaCfg),
  false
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
const indiaPolished = await polishStoryWithSafeAI(
  indiaStory,
  { imageUrl: '', secondaryImageUrl: '', sourceKind: 'none', credit: '' },
  REPO_ROOT,
  indiaCfg
);
assert.ok(indiaPolished.firstComment.includes('markets'), 'English RBI story should get finance/markets beat question');
assert.ok(indiaPolished.socialCaption.includes('@enrootone.india.news'), 'India caption should use @enrootone.india.news');

// 25. Restrained EnrootOne Red phrase highlight & removed templates gallery verification
await import('../src/engine/design_tokens.js');
const D = globalThis.ENROOTONE_DESIGN;
assert.ok(D && typeof D.tokenizeHeadlineRuns === 'function');
const rainTeRuns = D.tokenizeHeadlineRuns('కోస్తా ఆంధ్రకు 2 రోజులు వర్షం సూచన! రాయలసీమ, ఏజెన్సీలో పొగమంచు అలర్ట్!');
assert.deepEqual(rainTeRuns.filter(t => t.highlighted).map(t => t.text), ['2', 'రోజులు', 'వర్షం', 'సూచన!']);
const kohliEnRuns = D.tokenizeHeadlineRuns('Record-Breaker Kohli Smashes 56th ODI Century as India Clinch Victory');
assert.deepEqual(kohliEnRuns.filter(t => t.highlighted).map(t => t.text), ['56th', 'ODI', 'Century']);
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/templates.html')), false, 'templates.html must be removed');
assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src/studio/gallery.js')), false, 'gallery.js must be removed');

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
const polishedExcl = await polishStoryWithSafeAI(sheetExclusive, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, indiaCfg);
assert.equal(polishedExcl.cardData.category, 'EXCLUSIVE');

const box16x9 = computeAdaptiveVideoMediaBox({ width: 1280, height: 720, hasMedia: true });
const box1x1 = computeAdaptiveVideoMediaBox({ width: 900, height: 900, hasMedia: true });
const box9x16 = computeAdaptiveVideoMediaBox({ width: 720, height: 1280, hasMedia: true });
const boxNone = computeAdaptiveVideoMediaBox({ hasMedia: false });
assert.equal(box16x9.mode, 'landscape');
assert.equal(box16x9.boxW, 944);
assert.equal(box1x1.mode, 'square');
assert.equal(box1x1.boxW, box1x1.boxH);
assert.equal(box9x16.mode, 'portrait');
assert.ok(box9x16.boxH > box9x16.boxW);
assert.equal(boxNone.mode, 'none');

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
  const tirupatiPolished = await polishStoryWithSafeAI(tirupatiStory, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, tsapCfg);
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
  const kolkataPolished = await polishStoryWithSafeAI(kolkataStory, { imageUrl: '', sourceKind: 'none', credit: '' }, REPO_ROOT, indiaCfg);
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

  // Instant fallback preservation: LegacyBoxedReelComposition & channel videoLayoutStyle switch
  assert.equal(tsapCfg.videoLayoutStyle, 'cinema-9x16');
  assert.equal(indiaCfg.videoLayoutStyle, 'cinema-9x16');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'src/video/LegacyBoxedReelComposition.jsx')), 'Legacy boxed fallback composition must stay preserved');
  assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'src/video/NewsReelComposition.jsx'), 'utf8').includes('legacy-boxed'));
  assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'src/studio/admin.js'), 'utf8').includes('videoLayoutStyle'));
}

console.log('All automation collector, gatekeeper, failure-check, timestamp, tone-policy, fact-validator, sheet, and reach tests passed.');
