import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Loads key=value pairs from a local .env file without overriding variables
 * already supplied by the shell or CI environment.
 */
export async function loadLocalEnv(envPath = path.resolve(process.cwd(), '.env')) {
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
    return true;
  } catch (_) {
    return false;
  }
}

export function resolveChannelCredentials(channel, env = process.env) {
  const prefix = String(channel?.envPrefix || 'TELUGU').trim().toUpperCase();
  const isTeluguDefault = !channel || channel?.id === 'telugu' || channel?.id === 'ts-ap';
  const legacyPrefix = isTeluguDefault ? 'TSAP' : '';
  return {
    accessToken: String(
      env[`META_PAGE_ACCESS_TOKEN_${prefix}`]
      || (legacyPrefix ? env[`META_PAGE_ACCESS_TOKEN_${legacyPrefix}`] : '')
      || (isTeluguDefault ? env.META_PAGE_ACCESS_TOKEN : '')
      || ''
    ).trim(),
    igUserId: String(
      env[`META_IG_USER_ID_${prefix}`]
      || (legacyPrefix ? env[`META_IG_USER_ID_${legacyPrefix}`] : '')
      || (isTeluguDefault ? env.META_IG_USER_ID : '')
      || ''
    ).trim(),
    fbPageId: String(
      env[`META_FB_PAGE_ID_${prefix}`]
      || (legacyPrefix ? env[`META_FB_PAGE_ID_${legacyPrefix}`] : '')
      || (isTeluguDefault ? env.META_FB_PAGE_ID : '')
      || ''
    ).trim()
  };
}

export function resolveChannelSheetSource(channel, env = process.env) {
  const prefix = String(channel?.envPrefix || 'TELUGU').trim().toUpperCase();
  const isTeluguDefault = !channel || channel?.id === 'telugu' || channel?.id === 'ts-ap';
  const legacyPrefix = isTeluguDefault ? 'TSAP' : '';
  return {
    sheetId: String(
      channel?.sheetId
      || env[`SHEET_ID_${prefix}`]
      || (legacyPrefix ? env[`SHEET_ID_${legacyPrefix}`] : '')
      || (isTeluguDefault ? env.SHEET_ID : '')
      || ''
    ).trim(),
    webhookUrl: String(
      env[`SHEET_WEBHOOK_URL_${prefix}`]
      || (legacyPrefix ? env[`SHEET_WEBHOOK_URL_${legacyPrefix}`] : '')
      || (isTeluguDefault ? env.SHEET_WEBHOOK_URL : '')
      || ''
    ).trim()
  };
}
