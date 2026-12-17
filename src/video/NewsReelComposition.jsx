import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import '../engine/design_tokens.js';
import { computeAdaptiveVideoMediaBox, fitCompactHook } from './layout_policy.mjs';

const GOOGLE_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Bodoni+Moda:opsz,wght@6..96,700;6..96,900&family=Inter:wght@400;500;600;700;800&family=Newsreader:wght@600;700;800&family=Noto+Sans+Telugu:wght@400;500;600;700;800&family=Oswald:wght@700&family=Playfair+Display:wght@700;800&display=swap';
let fontsLoadPromise = null;

function ensureEditorialFontsLoaded() {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!document.querySelector('link[data-enrootone-fonts="1"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = GOOGLE_FONTS_HREF;
    link.setAttribute('data-enrootone-fonts', '1');
    document.head?.appendChild(link);
  }
  if (!fontsLoadPromise) {
    fontsLoadPromise = (async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      if (document.fonts?.load) {
        await Promise.allSettled([
          document.fonts.load('900 120px "Bodoni Moda"'),
          document.fonts.load('400 120px "Bebas Neue"'),
          document.fonts.load('700 120px "Playfair Display"'),
          document.fonts.load('700 48px "Oswald"'),
          document.fonts.load('700 56px "Newsreader"'),
          document.fonts.load('400 32px "Inter"'),
          document.fonts.load('800 56px "Noto Sans Telugu"'),
          document.fonts.load('400 32px "Noto Sans Telugu"')
        ]);
      }
    })();
  }
  return fontsLoadPromise;
}

const SAFE_L = 68;
const SAFE_R = 68;
const CONTENT_W = 1080 - SAFE_L - SAFE_R; // 944px
const TOP_SAFE = 138;
const BOTTOM_SAFE = 258; // Clears Instagram Reels bottom caption & action bar cleanly

/**
 * Preserved export mapped directly to the 3-category palette engine.
 */
export function resolveEmotionPalette(text = '', fallbackStyle = {}, opts = {}) {
  const DESIGN = globalThis.ENROOTONE_DESIGN;
  const cat = DESIGN?.classifyEditorialCategory
    ? DESIGN.classifyEditorialCategory({
      category: opts.category || fallbackStyle?.category || '',
      kicker: opts.kicker || '',
      headline: opts.headline || text,
      summary: opts.summary || '',
      body: text
    })
    : 'TRENDING';
  const pal = DESIGN?.resolveCategoryPalette
    ? DESIGN.resolveCategoryPalette(cat, opts.seed || text)
    : {
      id: 'trending-white',
      category: 'TRENDING',
      bg: '#ffffff',
      surface: '#f5f8ff',
      ink: '#071224',
      mastheadColor: '#1d4ed8',
      accent: '#1d4ed8',
      muted: '#475569',
      border: '#dbeafe',
      dark: false
    };
  return {
    ...pal,
    mood: pal.category,
    line: pal.border
  };
}

function estimateWrappedLines(text, maxWidthPx, fontSize, isTelugu) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 1;
  const avgGlyphFactor = isTelugu ? 0.56 : 0.49;
  const charsPerLine = Math.max(10, Math.floor(maxWidthPx / (fontSize * avgGlyphFactor)));
  const words = clean.split(' ');
  let lines = 1;
  let col = 0;
  for (const w of words) {
    const add = col === 0 ? w.length : w.length + 1;
    if (col + add > charsPerLine && col > 0) {
      lines += 1;
      col = w.length;
    } else {
      col += add;
    }
  }
  return lines;
}

export const NewsReelComposition = ({
  storyId = '',
  category = '',
  brandSuffix = 'telugu.news',
  kicker = 'TELANGANA',
  headline = 'Breaking Editorial Update',
  summary = '',
  fullBody = '',
  imageUrl = '',
  imageWidth = 0,
  imageHeight = 0,
  incidentVideoUrl = '',
  videoWidth = 0,
  videoHeight = 0,
  hasIncidentAudio = true
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const [fontHandle] = useState(() => (typeof window !== 'undefined' ? delayRender('Waiting for editorial fonts') : null));

  useEffect(() => {
    if (fontHandle === null) return undefined;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      continueRender(fontHandle);
    };
    const timer = setTimeout(finish, 8000);
    ensureEditorialFontsLoaded().finally(() => {
      clearTimeout(timer);
      finish();
    });
    return () => {
      clearTimeout(timer);
      finish();
    };
  }, [fontHandle]);

  const DESIGN = globalThis.ENROOTONE_DESIGN;
  const resolvedCategory = DESIGN?.classifyEditorialCategory
    ? DESIGN.classifyEditorialCategory({
      category,
      kicker,
      headline,
      summary,
      body: fullBody
    })
    : 'TRENDING';

  const palette = DESIGN?.resolveCategoryPalette
    ? DESIGN.resolveCategoryPalette(resolvedCategory, `${storyId}|${headline}`)
    : resolveEmotionPalette(`${headline} ${summary}`, {}, { category: resolvedCategory, seed: `${storyId}|${headline}` });

  const typo = DESIGN?.resolveTypographyTokens
    ? DESIGN.resolveTypographyTokens(resolvedCategory, headline, `${summary} ${fullBody}`)
    : {
      category: resolvedCategory,
      script: /[\u0C00-\u0C7F]/.test(headline) ? 'telugu' : 'english',
      masthead: { family: '"Bodoni Moda", Georgia, serif', weight: 900, letterSpacingEm: -0.025 },
      headline: { family: '"Newsreader", Georgia, serif', weight: 700, lineHeight: 1.2 },
      supporting: { family: '"Inter", sans-serif', weight: 400, lineHeight: 1.48 },
      number: { family: '"Oswald", "Inter", sans-serif', weight: 700 }
    };

  const hasVideo = Boolean(incidentVideoUrl && String(incidentVideoUrl).trim());
  const hasPhoto = hasVideo || Boolean(imageUrl && String(imageUrl).trim());
  const mediaW = hasVideo ? videoWidth : imageWidth;
  const mediaH = hasVideo ? videoHeight : imageHeight;

  const rawParas = [summary, ...String(fullBody || '').split(/\n+/)]
    .map(p => String(p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const dedupedParas = [];
  for (const p of rawParas) {
    if (!dedupedParas.some(prev => prev === p || (prev.length > 25 && (prev.includes(p) || p.includes(prev))))) {
      dedupedParas.push(p);
    }
  }
  const hookSource = dedupedParas[0] || '';
  const hasSupportingHook = Boolean(hookSource && hookSource !== headline.trim() && hookSource.length >= 24);
  const supportingHook = hasSupportingHook ? fitCompactHook(hookSource, hasPhoto ? 155 : 320) : '';

  const isTeluguOrMixed = typo.script !== 'english';
  const isSupportTelugu = (typo.supportingScript || typo.script) !== 'english';
  const stageAvailH = 1920 - TOP_SAFE - BOTTOM_SAFE; // 1524px

  // Natural category masthead sizing (zero distortion / zero forced scaling)
  const mastheadSize = resolvedCategory === 'TRENDING' ? 228 : (resolvedCategory === 'BREAKING' ? 168 : 148);
  const mastheadH = resolvedCategory === 'TRENDING' ? 214 : 172;
  const topHeaderH = 44 + mastheadH; // ~216-258px

  // Calculate headline + supporting hook vertical budget first so media NEVER pushes text into Reels bottom bar
  const cleanHead = String(headline || '').replace(/\s+/g, ' ').trim();
  const baseHeadSize = !hasPhoto
    ? (cleanHead.length <= 55 ? 66 : 56)
    : (cleanHead.length <= 46 ? 54 : (cleanHead.length <= 74 ? 46 : 40));
  const estHeadLines = Math.min(4, estimateWrappedLines(cleanHead, CONTENT_W, baseHeadSize, isTeluguOrMixed));
  const headBlockH = estHeadLines * Math.round(baseHeadSize * (isTeluguOrMixed ? 1.24 : 1.18));
  const hookFontSize = !hasPhoto ? 34 : (isSupportTelugu ? 29 : 28);
  const estHookLines = supportingHook ? Math.min(4, estimateWrappedLines(supportingHook, CONTENT_W, hookFontSize, isSupportTelugu)) : 0;
  const hookBlockH = estHookLines > 0 ? 22 + estHookLines * Math.round(hookFontSize * 1.46) : 0;
  const bottomTextReservedH = headBlockH + hookBlockH + 46;

  const mediaBudgetH = Math.max(420, stageAvailH - topHeaderH - bottomTextReservedH);
  const mediaBox = computeAdaptiveVideoMediaBox({
    width: mediaW,
    height: mediaH,
    hasMedia: hasPhoto,
    maxWidth: CONTENT_W,
    availableVerticalBudget: mediaBudgetH
  });

  // Final safeguard: if calculated media + header still leaves tighter room, gently step down headline size cleanly
  const leftoverTextH = Math.max(180, stageAvailH - topHeaderH - (mediaBox.boxH > 0 ? mediaBox.boxH + 34 : 0));
  let headSize = baseHeadSize;
  while (headSize > 32) {
    const ln = estimateWrappedLines(cleanHead, CONTENT_W, headSize, isTeluguOrMixed);
    const needed = ln * Math.round(headSize * (isTeluguOrMixed ? 1.24 : 1.18)) + hookBlockH + 20;
    if (needed <= leftoverTextH && ln <= 4) break;
    headSize -= 2;
  }

  const runs = DESIGN?.tokenizeHeadlineRuns
    ? DESIGN.tokenizeHeadlineRuns(cleanHead)
    : cleanHead.split(/\s+/).filter(Boolean).map(text => ({ text, highlighted: false }));

  const playbackProgressPct = hasVideo
    ? Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100))
    : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        color: palette.ink,
        fontFamily: typo.supporting.family,
        overflow: 'hidden',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: hasPhoto ? 'flex-start' : 'center',
        paddingTop: TOP_SAFE,
        paddingLeft: SAFE_L,
        paddingRight: SAFE_R,
        paddingBottom: BOTTOM_SAFE
      }}
    >
      {/* 1. Small EnrootOne brand masthead + Oversized natural category typography */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          flexShrink: 0
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            fontSize: 22,
            fontWeight: 700,
            fontFamily: 'Georgia, "Times New Roman", serif'
          }}
        >
          <span style={{ color: palette.dark ? 'rgba(250,246,238,0.92)' : palette.ink }}>enrootone</span>
          {brandSuffix ? (
            <>
              <span style={{ color: palette.accent }}>.</span>
              <span
                style={{
                  color: palette.muted,
                  fontFamily: typo.supporting.family,
                  fontSize: 17,
                  fontWeight: 600
                }}
              >
                {brandSuffix}
              </span>
            </>
          ) : null}
        </div>

        <div
          style={{
            fontFamily: typo.masthead.family,
            fontWeight: typo.masthead.weight,
            fontSize: mastheadSize,
            lineHeight: 0.94,
            letterSpacing: `${typo.masthead.letterSpacingEm}em`,
            color: palette.mastheadColor,
            textAlign: resolvedCategory === 'TRENDING' ? 'center' : 'left',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap'
          }}
        >
          {resolvedCategory}
        </div>
      </div>

      {/* 2. Unobstructed Adaptive Middle Media Frame (zero fog, zero pills, zero distortion) */}
      {hasPhoto ? (
        <div
          style={{
            width: mediaBox.boxW,
            height: mediaBox.boxH,
            marginTop: 22,
            marginLeft: 'auto',
            marginRight: 'auto',
            backgroundColor: palette.dark ? '#05080f' : '#0f172a',
            overflow: 'hidden',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {hasVideo ? (
            <OffthreadVideo
              src={incidentVideoUrl}
              volume={hasIncidentAudio ? 1 : 0}
              muted={!hasIncidentAudio}
              style={{
                width: '100%',
                height: '100%',
                objectFit: mediaBox.mode === 'portrait' ? 'contain' : 'cover'
              }}
            />
          ) : (
            <Img
              src={imageUrl}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: mediaBox.mode === 'portrait' ? 'center 22%' : 'center center'
              }}
            />
          )}
        </div>
      ) : null}

      {/* 3. Strong Headline + Concise Hook cleanly below Media inside safe zone */}
      <div
        style={{
          marginTop: hasPhoto ? 34 : 56,
          marginBottom: hasPhoto ? 'auto' : 0,
          display: 'flex',
          flexDirection: 'column',
          gap: hasPhoto ? 18 : 28,
          flexShrink: 0
        }}
      >
        <h1
          style={{
            margin: 0,
            fontFamily: typo.headline.family,
            fontWeight: typo.headline.weight,
            fontSize: headSize,
            lineHeight: isTeluguOrMixed ? 1.24 : 1.16,
            color: palette.ink,
            textTransform: typo.script === 'english' ? 'uppercase' : 'none',
            wordBreak: 'normal',
            overflowWrap: 'break-word'
          }}
        >
          {runs.map((tok, idx) => {
            const isNum = /^(?:₹|Rs\.?)?\d[\d,.]*(?:%|Cr|Crore|Lakh|K|M|B|st|nd|rd|th)?[!?,.:;]?$/i.test(tok.text);
            const hasTe = /[\u0C00-\u0C7F]/.test(tok.text);
            const tokFamily = hasTe
              ? '"Noto Sans Telugu", "Nirmala UI", sans-serif'
              : (isNum
                ? typo.number.family
                : (typo.script === 'mixed' ? '"Inter", "Noto Sans Telugu", sans-serif' : typo.headline.family));
            const tokText = typo.script === 'english' ? tok.text.toUpperCase() : tok.text;
            return (
              <React.Fragment key={idx}>
                {idx > 0 ? ' ' : ''}
                <span
                  style={{
                    fontFamily: tokFamily,
                    fontWeight: hasTe ? 800 : (isNum ? 700 : typo.headline.weight),
                    color: tok.highlighted ? palette.accent : palette.ink
                  }}
                >
                  {tokText}
                </span>
              </React.Fragment>
            );
          })}
        </h1>

        {supportingHook ? (
          <p
            style={{
              margin: 0,
              fontFamily: typo.supporting.family,
              fontWeight: typo.supporting.weight,
              fontSize: hookFontSize,
              lineHeight: isSupportTelugu ? 1.52 : 1.46,
              color: palette.muted,
              paddingLeft: hasPhoto ? 0 : 24,
              borderLeft: hasPhoto ? 'none' : `4px solid ${palette.accent}`
            }}
          >
            {supportingHook}
          </p>
        ) : null}
      </div>

      {/* Thin bottom playback bar ONLY for moving incident videos */}
      {hasVideo ? (
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            width: `${playbackProgressPct}%`,
            height: 6,
            backgroundColor: palette.accent,
            zIndex: 20
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
