/**
 * EnrootOne Meta Location Page ID Resolver
 *
 * Uses your local .env Meta token to look up verified Facebook Place Page IDs
 * for cities in GEO_PLACES (required by IG location_id & FB place tagging).
 *
 * Usage:
 *   npm run locations              # Preview resolved Place IDs (dry preview, no file edits)
 *   npm run locations -- --write   # Write verified locationPageIds into config/channels/*.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv, resolveChannelCredentials } from '../src/automation/env_loader.mjs';
import { loadChannelConfig } from '../src/automation/sheet_collector.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

export const TARGET_CITIES_BY_CHANNEL = {
  telugu: [
    { code: 'hyderabad', query: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
    { code: 'sircilla', query: 'Sircilla', state: 'Telangana', lat: 18.3895, lng: 78.8091 },
    { code: 'warangal', query: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941 },
    { code: 'karimnagar', query: 'Karimnagar', state: 'Telangana', lat: 18.4386, lng: 79.1288 },
    { code: 'nizamabad', query: 'Nizamabad', state: 'Telangana', lat: 18.6725, lng: 78.0941 },
    { code: 'khammam', query: 'Khammam', state: 'Telangana', lat: 17.2473, lng: 80.1514 },
    { code: 'nalgonda', query: 'Nalgonda', state: 'Telangana', lat: 17.0575, lng: 79.269 },
    { code: 'siddipet', query: 'Siddipet', state: 'Telangana', lat: 18.1019, lng: 78.852 },
    { code: 'tirupati', query: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192 },
    { code: 'palnadu', query: 'Narasaraopet Palnadu', state: 'Andhra Pradesh', lat: 16.2351, lng: 80.0493 },
    { code: 'amaravati', query: 'Amaravati Andhra Pradesh', state: 'Andhra Pradesh', lat: 16.573, lng: 80.3575 },
    { code: 'vijayawada', query: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648 },
    { code: 'visakhapatnam', query: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
    { code: 'guntur', query: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365 },
    { code: 'kurnool', query: 'Kurnool', state: 'Andhra Pradesh', lat: 15.8281, lng: 78.0373 },
    { code: 'nellore', query: 'Nellore', state: 'Andhra Pradesh', lat: 14.4426, lng: 79.9865 },
    { code: 'rajahmundry', query: 'Rajahmundry', state: 'Andhra Pradesh', lat: 17.0005, lng: 81.804 },
    { code: 'kadapa', query: 'Kadapa', state: 'Andhra Pradesh', lat: 14.4673, lng: 78.8242 }
  ],
  india: [
    { code: 'delhi-ncr', query: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
    { code: 'mumbai', query: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
    { code: 'bengaluru', query: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
    { code: 'chennai', query: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
    { code: 'kolkata', query: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
    { code: 'hyderabad', query: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
    { code: 'amaravati', query: 'Amaravati Andhra Pradesh', state: 'Andhra Pradesh', lat: 16.573, lng: 80.3575 },
    { code: 'ahmedabad', query: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
    { code: 'kochi', query: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
    { code: 'lucknow', query: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
    { code: 'jaipur', query: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
    { code: 'bhubaneswar', query: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
    { code: 'patna', query: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
    { code: 'chandigarh', query: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 }
  ]
};

export function pickBestPlaceMatch(places = [], target) {
  if (!Array.isArray(places) || !places.length) return null;
  const cityLow = String(target.query || '').toLowerCase().split(' ')[0];
  const stateLow = String(target.state || '').toLowerCase();

  const scored = places.map(p => {
    const name = String(p?.name || '').toLowerCase();
    const locCity = String(p?.location?.city || '').toLowerCase();
    const locState = String(p?.location?.state || '').toLowerCase();
    const locCountry = String(p?.location?.country || '').toLowerCase();
    let s = 0;
    if (name === cityLow || locCity === cityLow) s += 40;
    else if (name.includes(cityLow)) s += 20;
    if (stateLow && (locState.includes(stateLow) || name.includes(stateLow))) s += 18;
    if (locCountry === 'india' || p?.location?.country_code === 'IN') s += 15;
    if (Number(p?.checkins) > 0) s += Math.min(20, Math.log10(Number(p.checkins) + 1) * 5);
    return { p, s };
  }).sort((a, b) => b.s - a.s);

  return scored[0]?.p || null;
}

async function searchMetaPlace(citySpec, accessToken) {
  const qs = new URLSearchParams({
    type: 'place',
    q: citySpec.query,
    center: `${citySpec.lat},${citySpec.lng}`,
    distance: '15000',
    fields: 'id,name,location,checkins',
    limit: '8',
    access_token: accessToken
  });
  const res = await fetch(`${GRAPH_BASE}/search?${qs.toString()}`, { signal: AbortSignal.timeout(12000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
  return pickBestPlaceMatch(data?.data || [], citySpec);
}

async function main() {
  await loadLocalEnv(path.join(REPO_ROOT, '.env'));
  const writeMode = process.argv.includes('--write');

  for (const chId of ['telugu', 'india']) {
    const cfg = await loadChannelConfig(REPO_ROOT, chId);
    const { accessToken } = resolveChannelCredentials(cfg);
    if (!accessToken) {
      console.log(`[${chId}] Skipped: missing Meta token in .env`);
      continue;
    }

    const targets = TARGET_CITIES_BY_CHANNEL[chId] || [];
    const resolved = { ...(cfg.locationPageIds || {}) };
    let newCount = 0;

    for (const target of targets) {
      try {
        const match = await searchMetaPlace(target, accessToken);
        if (match?.id) {
          resolved[target.code] = String(match.id);
          newCount += 1;
          console.log(`[${chId}] ${target.code} -> ${match.id} (${match.name})`);
        } else {
          console.log(`[${chId}] ${target.code} -> no match returned`);
        }
      } catch (err) {
        console.warn(`[${chId}] ${target.code} error: ${err.message}`);
      }
    }

    if (writeMode && newCount > 0) {
      const cfgPath = path.join(REPO_ROOT, 'config', 'channels', `${chId}.json`);
      cfg.locationPageIds = resolved;
      await fs.writeFile(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
      console.log(`[${chId}] Saved ${Object.keys(resolved).length} locationPageIds to ${cfgPath}`);
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(err => {
    console.error('Meta location resolution failed:', err.message);
    process.exit(1);
  });
}
