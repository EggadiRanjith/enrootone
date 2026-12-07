import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectUnseenStories,
  enrichStoryFromArticlePage,
  loadChannelConfig,
  loadChannelRegistry,
  loadState,
  rankStoriesByImportance,
  resolveStoryMediaNode
} from '../lib/collect.mjs';
import { loadBrowserMatcherContext } from '../lib/ai_polish.mjs';
import { createBatchRenderer } from '../lib/render_carousel.mjs';
import { runQualityGate } from '../lib/gatekeeper.mjs';
import { resolveChannelCredentials } from './autopost.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTOMATION_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(AUTOMATION_ROOT, '..');

async function loadLocalEnv(envPath) {
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch (_) {}
}

function parseArgs(argv) {
  const opts = {
    live: argv.includes('--live'),
    save: argv.includes('--save'),
    channel: 'all',
    limit: 5
  };
  for (const a of argv) {
    if (a.startsWith('--channel=')) opts.channel = a.slice(10).trim();
    if (a.startsWith('--limit=')) opts.limit = Math.max(1, Math.min(12, Number(a.slice(8)) || 5));
  }
  return opts;
}

async function main() {
  await loadLocalEnv(path.join(AUTOMATION_ROOT, '.env'));
  const opts = parseArgs(process.argv.slice(2));
  const registry = await loadChannelRegistry(REPO_ROOT);
  const activeChannels = Array.isArray(registry.activeChannels) && registry.activeChannels.length
    ? registry.activeChannels
    : ['ts-ap', 'india', 'usa', 'world'];
  const targetChannels = opts.channel === 'all' ? activeChannels : [opts.channel];
  const { MATCHER, TEMPLATES } = await loadBrowserMatcherContext(REPO_ROOT);

  console.log('=== EnrootOne Automation & Template Diagnostic ===');
  console.log(`AI Keys: OpenAI=${process.env.OPENAI_API_KEY ? 'SET' : 'unset'} | Gemini=${process.env.GEMINI_API_KEY ? 'SET' : 'unset'} | Cloudinary=${process.env.CLOUDINARY_CLOUD_NAME ? 'SET' : 'unset'}`);
  console.log(`Templates loaded: ${TEMPLATES.length} (${TEMPLATES.map(t => t.id).join(', ')})`);

  const report = { generatedAt: new Date().toISOString(), channels: {} };
  const renderer = opts.live ? await createBatchRenderer(REPO_ROOT) : null;

  try {
    for (const chId of targetChannels) {
      const ch = await loadChannelConfig(REPO_ROOT, chId);
      const state = await loadState(path.join(REPO_ROOT, 'data', 'state', `${ch.id}.json`), 168);
      let pending = [];
      try {
        pending = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'data', 'pending', `${ch.id}.json`), 'utf8'));
      } catch (_) {}

      const creds = resolveChannelCredentials(ch);
      const tplUsage = {};
      for (const p of state.published || []) {
        if (p?.presetId) tplUsage[p.presetId] = (tplUsage[p.presetId] || 0) + 1;
      }

      console.log(`\n--- Channel: ${ch.id} (${ch.postingBrand}) ---`);
      console.log(`  Feeds: ${ch.feeds.length} | Creds: Token=${creds.accessToken ? 'SET' : 'MISSING'}, IG=${creds.igUserId ? 'SET' : 'MISSING'}, FB=${creds.fbPageId ? 'SET' : 'MISSING'}`);
      console.log(`  Ledger: published=${state.published.length}, seen=${Object.keys(state.seen).length}, pending=${pending.length}, blocked=${state.blocked.length}, failed=${state.failed.length}`);
      if (Object.keys(tplUsage).length) {
        console.log(`  Template usage: ${Object.entries(tplUsage).map(([k, v]) => `${k}:${v}`).join(', ')}`);
      }
      if (state.blocked.length) {
        console.log(`  Recent skips/blocks: ${state.blocked.slice(0, 3).map(b => `[${b.id}] ${(b.reasons || []).join('; ')}`).join(' | ')}`);
      }

      const liveFindings = [];
      if (opts.live) {
        const { stories, warnings } = await collectUnseenStories({
          feeds: ch.feeds,
          includeEnglish: true,
          seen: state.seen,
          recentPublished: state.published
        });
        const ranked = rankStoriesByImportance(stories).slice(0, opts.limit);
        console.log(`  Live RSS pool: ${stories.length} unseen (inspecting top ${ranked.length})${warnings.length ? ` | warnings: ${warnings.length}` : ''}`);

        for (const rawStory of ranked) {
          const story = await enrichStoryFromArticlePage(rawStory);
          const media = await resolveStoryMediaNode(story);
          let imgNote = media.imageUrl ? 'ok' : 'none';
          if (renderer && media.imageUrl) {
            const audit = await renderer.inspectImageSuitability(media.imageUrl);
            if (!audit.suitable) {
              imgNote = `REJECTED (${audit.reason})`;
              media.imageUrl = '';
            } else {
              imgNote = `SUITABLE (${audit.width}x${audit.height})`;
            }
          }
          const match = MATCHER.explainPresetMatch(story, TEMPLATES, Boolean(media.imageUrl));
          const cardData = MATCHER.buildCardDataForStory(story, media, ch);
          const slideLengths = cardData.slides.map(s => s.body.length);
          const gate = runQualityGate({
            story,
            cardData,
            socialCaption: `${cardData.headline}\n\n${cardData.summary}\n\nCredits: Source ${story.publisher}\n#${ch.id}`,
            skipRender: true
          });
          console.log(`    [${story.id}] ${match.preset.id} (${match.reason}) | Img: ${imgNote} | Slides: [${slideLengths.join(', ')}] chars | Gate: ${gate.passed ? 'PASS' : 'SKIP: ' + gate.reasons[0]}`);
          liveFindings.push({
            id: story.id,
            title: story.title,
            publisher: story.publisher,
            imageUrl: story.imageUrl || '',
            storyText: (story.rssParagraphs || []).join('\n\n'),
            presetId: match.preset.id,
            matchReason: match.reason,
            imageStatus: imgNote,
            slideCharCounts: slideLengths,
            gatePassed: gate.passed,
            gateReasons: gate.reasons
          });
        }
      }

      report.channels[ch.id] = {
        postingBrand: ch.postingBrand,
        feeds: ch.feeds.length,
        credentialsConfigured: Boolean(creds.accessToken && (creds.igUserId || creds.fbPageId)),
        counts: {
          published: state.published.length,
          seen: Object.keys(state.seen).length,
          pending: pending.length,
          blocked: state.blocked.length,
          failed: state.failed.length
        },
        templateUsage: tplUsage,
        liveFindings
      };
    }

    if (opts.save) {
      const outPath = path.join(AUTOMATION_ROOT, 'out', 'inspect-report.json');
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
      console.log(`\nSaved live inspection report -> ${outPath}`);
    }
  } finally {
    if (renderer) await renderer.close();
  }
}

main().catch(err => {
  console.error('Inspect failed:', err.message);
  process.exit(1);
});
