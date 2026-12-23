import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import '../engine/design_tokens.js';
import { fitCompactHook } from './layout_policy.mjs';
import perandoryFontUrl from '../../public/fonts/Perandory-Condensed.ttf';
import playfairFontUrl from '../../public/fonts/PlayfairDisplay-VariableFont_wght.ttf';

const GOOGLE_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Bodoni+Moda:opsz,wght@6..96,700;6..96,900&family=Inter:wght@400;500;600;700;800&family=Newsreader:wght@600;700;800&family=Noto+Sans+Telugu:wght@400;500;600;700;800&family=Oswald:wght@700&family=Playfair+Display:wght@700;800&display=swap';
let fontsLoadPromise = null;

function ensureEditorialFontsLoaded() {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!document.querySelector('style[data-enrootone-legacy-fonts="1"]')) {
    const style = document.createElement('style');
    style.setAttribute('data-enrootone-legacy-fonts', '1');
    style.textContent = `
      @font-face {
        font-family: 'Perandory';
        src: url('${perandoryFontUrl}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: 'Playfair Display';
        src: url('${playfairFontUrl}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
        font-display: swap;
      }
    `;
    document.head?.appendChild(style);
  }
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
          document.fonts.load('400 180px "Perandory"'),
          document.fonts.load('900 120px "Bodoni Moda"'),
          document.fonts.load('400 120px "Bebas Neue"'),
          document.fonts.load('700 120px "Playfair Display"'),
          document.fonts.load('700 56px "Playfair Display"'),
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

const SAFE_L = 96; // Leaves ~50px visible margin even after 20:9 phone Reels side crop
const SAFE_R = 136; // Clears both 20:9 phone crop and IG Reels right-side action icons
const CONTENT_W = 1080 - SAFE_L - SAFE_R; // 848px
const TOP_SAFE = 156; // Clears Instagram Reels top "Reels" header & phone status bar
const BOTTOM_SAFE = 276; // Clears Instagram Reels bottom caption & action bar cleanly

/**
 * Preserved export mapped directly to the 3-category palette engine.
 */
export function resolveLegacyEmotionPalette(text = '', fallbackStyle = {}, opts = {}) {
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

export const LegacyBoxedReelComposition = ({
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
      masthead: { family: '"Perandory", "Bodoni Moda", Georgia, serif', weight: 400, letterSpacingEm: -0.02, stretchToFit: true, highlightTailChars: 3 },
      headline: { family: '"Playfair Display", Georgia, serif', weight: 700, lineHeight: 1.08 },
      supporting: { family: '"Inter", sans-serif', weight: 400, lineHeight: 1.48 },
      number: { family: '"Oswald", "Inter", sans-serif', weight: 700 }
    };

  const hasVideo = Boolean(incidentVideoUrl && String(incidentVideoUrl).trim());
  const hasPhoto = hasVideo || Boolean(imageUrl && String(imageUrl).trim());
  const mediaW = hasVideo ? videoWidth : imageWidth;
  const mediaH = hasVideo ? videoHeight : imageHeight;
  const safeMediaW = Number(mediaW) > 0 ? Number(mediaW) : 1200;
  const safeMediaH = Number(mediaH) > 0 ? Number(mediaH) : 900;
  const mediaRatio = Math.max(0.45, Math.min(2.4, safeMediaW / safeMediaH));
  const isLandscapeMedia = hasPhoto && mediaRatio > 1.18;
  const isPortraitMedia = hasPhoto && mediaRatio < 0.88;
  const isSquareMedia = hasPhoto && !isLandscapeMedia && !isPortraitMedia;

  const isTeluguOrMixed = typo.script !== 'english';
  const headLineHeight = typo.headline?.lineHeight || (isTeluguOrMixed ? 1.24 : 1.08);
  const videoTitleInk = palette.ink || '#0f172a';
  const videoMutedInk = palette.muted || '#475569';
  const videoAccent = palette.accent || '#c62828';
  const canvasBg = palette.bg || '#ffffff';

  // Exact same Perandory category masthead proportions as Slide 1 Cover, sized cleanly for 848px column
  const mastheadSize = resolvedCategory.length >= 9 ? 174 : (resolvedCategory.length <= 6 ? 196 : 188);
  const mastheadOpticalH = Math.round(mastheadSize * 0.72);
  const gapAboveMasthead = 48; // Generous breathing room between brand row & masthead
  const gapBelowMasthead = 26; // Balanced visual gap below masthead to video
  const mastheadBlockH = 26 + gapAboveMasthead + mastheadOpticalH;
  const stageAvailH = 1920 - TOP_SAFE - BOTTOM_SAFE; // 1488px

  const cleanHead = String(headline || '').replace(/\s+/g, ' ').trim();
  const rawLead = [summary, ...String(fullBody || '').split(/\n+/)]
    .map(p => String(p || '').replace(/\s+/g, ' ').trim())
    .find(p => p && p.length >= 24 && p !== cleanHead && !p.includes(cleanHead) && !cleanHead.includes(p)) || '';
  const leadDeck = fitCompactHook(rawLead, isLandscapeMedia ? 135 : 105);
  const deckSize = isTeluguOrMixed ? 27 : 26;
  const deckEstLines = leadDeck ? Math.min(2, estimateWrappedLines(leadDeck, CONTENT_W, deckSize, isTeluguOrMixed)) : 0;
  const deckBlockH = deckEstLines > 0 ? 14 + deckEstLines * Math.round(deckSize * 1.42) : 0;

  const baseHeadSize = !hasPhoto
    ? (cleanHead.length <= 55 ? 68 : 58)
    : (cleanHead.length <= 46 ? 58 : (cleanHead.length <= 74 ? 50 : 44));

  // Symmetric 888px video box (96px left & right margins) while text stays inside 848px icon-safe column
  const slotW = 888;
  let slotH = 500;
  if (hasPhoto) {
    if (isLandscapeMedia) {
      slotH = Math.max(420, Math.min(680, Math.round(slotW / mediaRatio)));
    } else if (isSquareMedia) {
      slotH = 810;
    } else {
      slotH = 880;
    }
  }

  const headGapTop = 32;
  const maxHeadLines = 4;
  const availHeadBudgetH = hasPhoto
    ? Math.max(180, stageAvailH - mastheadBlockH - gapBelowMasthead - slotH - headGapTop - deckBlockH)
    : 640;

  let headSize = baseHeadSize;
  while (headSize > 36) {
    const ln = estimateWrappedLines(cleanHead, CONTENT_W, headSize, isTeluguOrMixed);
    const needed = ln * Math.round(headSize * headLineHeight);
    if (needed <= availHeadBudgetH && ln <= maxHeadLines) break;
    headSize -= 2;
  }

  const editionLabel = String(kicker || (String(brandSuffix || '').includes('india') ? 'INDIA DESK' : 'TELUGU DESK')).trim().toUpperCase();
  const tailChars = Math.max(0, Math.min(resolvedCategory.length, typo.masthead?.highlightTailChars ?? 3));
  const mastheadChars = resolvedCategory.split('');

  const runs = DESIGN?.tokenizeHeadlineRuns
    ? DESIGN.tokenizeHeadlineRuns(cleanHead)
    : cleanHead.split(/\s+/).filter(Boolean).map(text => ({ text, highlighted: false }));

  const playbackProgressPct = hasVideo
    ? Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100))
    : 0;

  const renderBrandAndMasthead = () => (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          width: '100%'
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
          <span style={{ color: videoTitleInk }}>enrootone</span>
          {brandSuffix ? (
            <>
              <span style={{ color: videoAccent }}>.</span>
              <span
                style={{
                  color: videoMutedInk,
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
        {editionLabel ? (
          <span
            style={{
              color: videoMutedInk,
              fontFamily: typo.supporting.family,
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.09em',
              textTransform: 'uppercase'
            }}
          >
            {editionLabel}
          </span>
        ) : null}
      </div>

      <div
        style={{
          display: typo.masthead?.stretchToFit ? 'flex' : 'block',
          justifyContent: typo.masthead?.stretchToFit ? 'space-between' : undefined,
          alignItems: 'center',
          width: '100%',
          height: mastheadOpticalH,
          fontFamily: typo.masthead.family,
          fontWeight: typo.masthead.weight,
          fontSize: mastheadSize,
          lineHeight: 0.72,
          letterSpacing: typo.masthead?.stretchToFit ? '-0.015em' : `${typo.masthead.letterSpacingEm}em`,
          textAlign: resolvedCategory === 'TRENDING' ? 'center' : 'left',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap'
        }}
      >
        {mastheadChars.map((ch, idx) => {
          const isTailAccent = tailChars > 0 && idx >= mastheadChars.length - tailChars;
          return (
            <span
              key={idx}
              style={{
                color: isTailAccent ? videoAccent : (palette.mastheadColor || videoTitleInk)
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
    </>
  );

  const renderHeadlineNode = () => (
    <h1
      style={{
        margin: 0,
        fontFamily: typo.headline.family,
        fontWeight: typo.headline.weight,
        fontSize: headSize,
        lineHeight: headLineHeight,
        color: videoTitleInk,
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
                color: tok.highlighted ? videoAccent : videoTitleInk
              }}
            >
              {tokText}
            </span>
          </React.Fragment>
        );
      })}
    </h1>
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: canvasBg,
        color: videoTitleInk,
        fontFamily: typo.supporting.family,
        overflow: 'hidden',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        paddingTop: TOP_SAFE,
        paddingLeft: SAFE_L,
        paddingRight: SAFE_R,
        paddingBottom: BOTTOM_SAFE
      }}
    >
      {/* 1. Top brand row + centered Perandory category masthead (equal gap above & below) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: gapAboveMasthead,
          flexShrink: 0
        }}
      >
        {renderBrandAndMasthead()}
      </div>

      {/* 2. Symmetric 888px Video/Image slot (96px left/right margins) */}
      {hasPhoto ? (
        <div
          style={{
            width: slotW,
            height: slotH,
            marginTop: gapBelowMasthead,
            backgroundColor: '#05070c',
            overflow: 'hidden',
            flexShrink: 0,
            position: 'relative',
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
                objectFit: 'cover'
              }}
            />
          ) : (
            <Img
              src={imageUrl}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: isPortraitMedia ? 'center 24%' : 'center center'
              }}
            />
          )}
        </div>
      ) : null}

      {/* 3. Bold Headline + concise 1-2 line lead deck below Media */}
      <div
        style={{
          marginTop: hasPhoto ? headGapTop : 42,
          paddingLeft: hasPhoto ? 0 : 26,
          borderLeft: hasPhoto ? 'none' : `6px solid ${videoAccent}`,
          flexShrink: 0
        }}
      >
        {renderHeadlineNode()}
        {leadDeck ? (
          <p
            style={{
              margin: 0,
              marginTop: 14,
              fontFamily: typo.supporting.family,
              fontWeight: 500,
              fontSize: deckSize,
              lineHeight: 1.42,
              color: videoMutedInk,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}
          >
            {leadDeck}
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
            backgroundColor: videoAccent,
            zIndex: 20
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
