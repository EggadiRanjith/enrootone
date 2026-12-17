import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import '../engine/design_tokens.js';
import perandoryFontUrl from '../../public/fonts/Perandory-Condensed.ttf';
import playfairFontUrl from '../../public/fonts/PlayfairDisplay-VariableFont_wght.ttf';

const GOOGLE_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Bodoni+Moda:opsz,wght@6..96,700;6..96,900&family=Inter:wght@400;500;600;700;800&family=Newsreader:wght@600;700;800&family=Noto+Sans+Telugu:wght@400;500;600;700;800&family=Oswald:wght@700&family=Playfair+Display:wght@700;800&display=swap';
let fontsLoadPromise = null;

function ensureEditorialFontsLoaded() {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!document.querySelector('style[data-enrootone-local-fonts="1"]')) {
    const style = document.createElement('style');
    style.setAttribute('data-enrootone-local-fonts', '1');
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

const SAFE_L = 56;
const SAFE_R = 56;
const CONTENT_W = 1080 - SAFE_L - SAFE_R; // 968px
const TOP_SAFE = 104;
const BOTTOM_SAFE = 252; // Clears Instagram Reels bottom caption & action bar cleanly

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
  const hexMatch = String(canvasBg).trim().match(/^#([0-9a-f]{6})$/i);
  const canvasZero = hexMatch
    ? `rgba(${parseInt(hexMatch[1].slice(0, 2), 16)},${parseInt(hexMatch[1].slice(2, 4), 16)},${parseInt(hexMatch[1].slice(4, 6), 16)},0)`
    : 'rgba(255,255,255,0)';

  // Exact same Perandory category masthead proportions as Slide 1 Cover
  const mastheadSize = resolvedCategory === 'EXCLUSIVE' ? 204 : 218;
  const mastheadBlockH = 36 + Math.round(mastheadSize * 0.88);
  const stageAvailH = 1920 - TOP_SAFE - BOTTOM_SAFE; // 1564px

  const cleanHead = String(headline || '').replace(/\s+/g, ' ').trim();
  const baseHeadSize = !hasPhoto
    ? (cleanHead.length <= 55 ? 72 : 60)
    : (cleanHead.length <= 46 ? 64 : (cleanHead.length <= 74 ? 56 : 48));

  // Framed 968px width matching Slide 1 Cover (never stretched to 0..1080 ends)
  const slotMaxW = CONTENT_W; // 968px
  let slotW = slotMaxW;
  let slotH = 560;
  if (hasPhoto) {
    if (isLandscapeMedia) {
      slotH = Math.max(460, Math.min(760, Math.round(slotW / mediaRatio)));
    } else if (isSquareMedia) {
      slotH = 860;
    } else {
      slotH = 960;
    }
  }

  const maxHeadLines = 4;
  const availHeadBudgetH = hasPhoto
    ? Math.max(200, stageAvailH - mastheadBlockH - slotH - 68)
    : 680;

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
          width: '100%',
          fontFamily: typo.masthead.family,
          fontWeight: typo.masthead.weight,
          fontSize: mastheadSize,
          lineHeight: 0.88,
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
      {/* 1. Same top brand row + Perandory category masthead as Slide 1 Cover */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          flexShrink: 0
        }}
      >
        {renderBrandAndMasthead()}
      </div>

      {/* 2. Framed Video/Image in exact Slide 1 middle slot (968px aligned width, never stretched 0..1080) */}
      {hasPhoto ? (
        <div
          style={{
            width: slotW,
            height: slotH,
            marginTop: 26,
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
                objectFit: isLandscapeMedia ? 'contain' : 'cover'
              }}
            />
          ) : (
            <>
              <Img
                src={imageUrl}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: isLandscapeMedia ? 'contain' : 'cover',
                  objectPosition: isPortraitMedia ? 'center 24%' : 'center center'
                }}
              />
              {/* Subtle 22% bottom mist matching Slide 1 Cover on still photos */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: Math.round(slotH * 0.22),
                  background: `linear-gradient(180deg, ${canvasZero} 0%, ${canvasBg} 100%)`,
                  pointerEvents: 'none'
                }}
              />
            </>
          )}
        </div>
      ) : null}

      {/* 3. Bold Headline directly below Media matching Slide 1 Cover (no description clutter) */}
      <div
        style={{
          marginTop: hasPhoto ? 34 : 42,
          paddingLeft: hasPhoto ? 0 : 26,
          borderLeft: hasPhoto ? 'none' : `6px solid ${videoAccent}`,
          flexShrink: 0
        }}
      >
        {renderHeadlineNode()}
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
