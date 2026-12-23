import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import '../engine/design_tokens.js';
import {
  computeCenterFocusTransform,
  interpolateFocusX,
  resolveVideoMastheadVisibility
} from './layout_policy.mjs';
import { LegacyBoxedReelComposition } from './LegacyBoxedReelComposition.jsx';
import perandoryFontUrl from '../../public/fonts/Perandory-Condensed.ttf';
import playfairFontUrl from '../../public/fonts/PlayfairDisplay-VariableFont_wght.ttf';
import anekTeluguFontUrl from '../../public/fonts/AnekTelugu-VariableFont_wdth,wght.ttf';
import notoSansTeluguFontUrl from '../../public/fonts/NotoSansTelugu-VariableFont_wdth,wght.ttf';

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
      @font-face {
        font-family: 'Anek Telugu';
        src: url('${anekTeluguFontUrl}') format('truetype');
        font-weight: 100 800;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: 'Noto Sans Telugu';
        src: url('${notoSansTeluguFontUrl}') format('truetype');
        font-weight: 100 900;
        font-style: normal;
        font-display: swap;
      }
    `;
    document.head?.appendChild(style);
  }
  if (!fontsLoadPromise) {
    fontsLoadPromise = (async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      if (document.fonts?.load) {
        await Promise.allSettled([
          document.fonts.load('400 152px "Perandory"'),
          document.fonts.load('800 54px "Playfair Display"'),
          document.fonts.load('700 54px "Anek Telugu"'),
          document.fonts.load('800 52px "Noto Sans Telugu"')
        ]);
      }
    })();
  }
  return fontsLoadPromise;
}

// Strict IG/FB Reels safe margins (clears top status bar, 20:9 side crop, right icons, bottom caption bar)
const SAFE_L = 84;
const SAFE_R = 124;
const CONTENT_W = 1080 - SAFE_L - SAFE_R; // 872px
const TOP_SAFE = 164;
const BOTTOM_SAFE = 298;

const CINEMA_THEMES = {
  BREAKING: { accent: '#ff5247', mastTail: 3 },
  ALERT: { accent: '#ff5247', mastTail: 2 },
  'BIG STORY': { accent: '#f97316', mastTail: 5 },
  TRENDING: { accent: '#60a5fa', mastTail: 3 },
  POLICY: { accent: '#60a5fa', mastTail: 3 },
  EXCLUSIVE: { accent: '#f5c451', mastTail: 3 },
  SPOTLIGHT: { accent: '#c084fc', mastTail: 5 }
};

/**
 * Preserved export mapped to the EnrootOne editorial category palette.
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
      id: 'trending-cinema',
      category: 'TRENDING',
      bg: '#06090f',
      surface: '#0f172a',
      ink: '#ffffff',
      mastheadColor: '#f8fafc',
      accent: '#60a5fa',
      muted: '#cbd5e1',
      border: '#1e293b',
      dark: true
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

const CinemaReelComposition = ({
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
  hasIncidentAudio = true,
  focusKeyframes = null,
  showCategoryMasthead = null
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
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

  const typo = DESIGN?.resolveTypographyTokens
    ? DESIGN.resolveTypographyTokens(resolvedCategory, headline, `${summary} ${fullBody}`)
    : {
      category: resolvedCategory,
      script: /[\u0C00-\u0C7F]/.test(headline) ? 'telugu' : 'english',
      masthead: { family: '"Perandory", "Playfair Display", Georgia, serif', weight: 400, letterSpacingEm: -0.02, stretchToFit: true, highlightTailChars: 3 },
      headline: { family: '"Playfair Display", Georgia, serif', weight: 800, lineHeight: 1.15 },
      supporting: { family: '"Anek Telugu", "Noto Sans Telugu", sans-serif', weight: 600, lineHeight: 1.32 },
      number: { family: '"Oswald", "Playfair Display", sans-serif', weight: 700 }
    };

  const theme = CINEMA_THEMES[resolvedCategory] || CINEMA_THEMES.TRENDING;
  const accentColor = theme.accent;
  const mastTailChars = theme.mastTail ?? (typo.masthead?.highlightTailChars ?? 3);

  const hasVideo = Boolean(incidentVideoUrl && String(incidentVideoUrl).trim());
  const hasPhoto = hasVideo || Boolean(imageUrl && String(imageUrl).trim());
  const srcW = (hasVideo ? Number(videoWidth) : Number(imageWidth)) || 1280;
  const srcH = (hasVideo ? Number(videoHeight) : Number(imageHeight)) || 720;

  const currentSec = frame / Math.max(1, Number(fps) || 24);
  const focusX = hasVideo ? interpolateFocusX(currentSec, focusKeyframes) : 0.50;
  const mediaBox = computeCenterFocusTransform({
    srcWidth: srcW,
    srcHeight: srcH,
    outWidth: 1080,
    outHeight: 1920,
    focusX
  });

  const cleanHead = String(headline || '').replace(/\s+/g, ' ').trim();
  const displayMasthead = resolveVideoMastheadVisibility({
    category: resolvedCategory,
    headline: cleanHead,
    summary,
    fullBody,
    hasVideo: true,
    showCategoryMasthead
  });

  const isTeluguOrMixed = typo.script !== 'english';
  const headLineHeight = isTeluguOrMixed ? 1.32 : 1.15;
  const maxHeadLines = 3;
  const availHeadH = 360;
  let headSize = isTeluguOrMixed ? (cleanHead.length <= 54 ? 54 : 50) : (cleanHead.length <= 58 ? 52 : 48);
  while (headSize > 38) {
    const ln = estimateWrappedLines(cleanHead, CONTENT_W, headSize, isTeluguOrMixed);
    if (ln <= maxHeadLines && ln * Math.round(headSize * headLineHeight) <= availHeadH) break;
    headSize -= 2;
  }

  const editionLabel = String(kicker || (String(brandSuffix || '').includes('india') ? 'INDIA' : 'TELUGU')).trim().toUpperCase();
  const mastheadChars = resolvedCategory.split('');
  const tailStart = Math.max(0, mastheadChars.length - mastTailChars);
  const mastSize = resolvedCategory.length >= 9 ? 142 : 152;
  const mastOpticalH = Math.round(mastSize * 0.74);

  const runs = DESIGN?.tokenizeHeadlineRuns
    ? DESIGN.tokenizeHeadlineRuns(cleanHead)
    : cleanHead.split(/\s+/).filter(Boolean).map(text => ({ text, highlighted: false }));

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#06090f',
        color: '#ffffff',
        fontFamily: '"Anek Telugu", "Noto Sans Telugu", sans-serif',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Full-bleed 9:16 center-focused media layer */}
      {hasPhoto ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            backgroundColor: '#06090f'
          }}
        >
          {hasVideo ? (
            <OffthreadVideo
              src={incidentVideoUrl}
              volume={hasIncidentAudio ? 1 : 0}
              muted={!hasIncidentAudio}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: mediaBox.scaledW,
                height: mediaBox.scaledH,
                maxWidth: 'none',
                objectFit: 'cover',
                objectPosition: '50% 46%',
                transform: `translate3d(${mediaBox.translateX}px, ${mediaBox.translateY}px, 0)`
              }}
            />
          ) : (
            <Img
              src={imageUrl}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: mediaBox.scaledW,
                height: mediaBox.scaledH,
                maxWidth: 'none',
                objectFit: 'cover',
                objectPosition: '50% 44%',
                transform: `translate3d(${mediaBox.translateX}px, ${mediaBox.translateY}px, 0)`
              }}
            />
          )}
        </div>
      ) : null}

      {/* Top & bottom cinema scrims leaving center open visual stage clear */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(180deg, rgba(6,9,15,${displayMasthead ? 0.84 : 0.62}) 0%, rgba(6,9,15,${displayMasthead ? 0.24 : 0.08}) 26%, rgba(6,9,15,0.02) 50%, rgba(6,9,15,0.89) 79%, rgba(6,9,15,0.97) 100%)`,
          pointerEvents: 'none'
        }}
      />

      {/* Safe-zone content container */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: 1080,
          height: 1920,
          paddingTop: TOP_SAFE,
          paddingRight: SAFE_R,
          paddingBottom: BOTTOM_SAFE,
          paddingLeft: SAFE_L,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxSizing: 'border-box'
        }}
      >
        {/* Top brand bar + 68px airy gap above optional Perandory masthead */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 68 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ fontSize: 25, fontWeight: 700, fontFamily: 'Georgia, "Times New Roman", serif' }}>
              <span style={{ color: '#ffffff' }}>enrootone</span>
              {brandSuffix ? (
                <>
                  <span style={{ color: accentColor }}>.</span>
                  <span
                    style={{
                      fontFamily: '"Anek Telugu", "Noto Sans Telugu", sans-serif',
                      fontSize: 20,
                      fontWeight: 600,
                      color: 'rgba(248, 250, 252, 0.86)'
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
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: 'rgba(226, 232, 240, 0.78)'
                }}
              >
                {editionLabel}
              </span>
            ) : null}
          </div>

          {displayMasthead ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                height: mastOpticalH,
                fontFamily: '"Perandory", "Playfair Display", Georgia, serif',
                fontWeight: 400,
                fontSize: mastSize,
                lineHeight: 0.74,
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                textShadow: '0 8px 28px rgba(0, 0, 0, 0.72)'
              }}
            >
              {mastheadChars.map((ch, idx) => (
                <span
                  key={idx}
                  style={{
                    color: idx >= tailStart ? accentColor : '#f8fafc'
                  }}
                >
                  {ch}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Pure full-width lower-third headline (no borders, no CTA noise, zero lines) */}
        <div style={{ width: '100%' }}>
          <h1
            style={{
              margin: 0,
              width: '100%',
              fontFamily: isTeluguOrMixed
                ? '"Anek Telugu", "Noto Sans Telugu", sans-serif'
                : '"Playfair Display", Georgia, serif',
              fontWeight: isTeluguOrMixed ? 700 : 800,
              fontVariationSettings: isTeluguOrMixed ? '"wght" 760, "wdth" 102' : undefined,
              fontSize: headSize,
              lineHeight: headLineHeight,
              letterSpacing: isTeluguOrMixed ? '0.004em' : '-0.005em',
              color: '#ffffff',
              textTransform: typo.script === 'english' ? 'uppercase' : 'none',
              wordBreak: 'normal',
              overflowWrap: 'break-word',
              textShadow: '0 4px 20px rgba(0, 0, 0, 0.92)'
            }}
          >
            {runs.map((tok, idx) => {
              const hasTe = /[\u0C00-\u0C7F]/.test(tok.text);
              const isLatinInMixed = isTeluguOrMixed && !hasTe && /[A-Za-z0-9]/.test(tok.text);
              const tokFamily = hasTe
                ? '"Anek Telugu", "Noto Sans Telugu", sans-serif'
                : (isLatinInMixed
                  ? '"Playfair Display", Georgia, serif'
                  : '"Playfair Display", Georgia, serif');
              const tokText = typo.script === 'english' ? tok.text.toUpperCase() : tok.text;
              return (
                <React.Fragment key={idx}>
                  {idx > 0 ? ' ' : ''}
                  <span
                    style={{
                      fontFamily: tokFamily,
                      fontWeight: hasTe ? 700 : 800,
                      color: tok.highlighted ? accentColor : '#ffffff'
                    }}
                  >
                    {tokText}
                  </span>
                </React.Fragment>
              );
            })}
          </h1>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const NewsReelComposition = (props) => {
  const styleMode = String(props?.videoLayoutStyle || 'cinema-9x16').trim().toLowerCase();
  if (styleMode === 'legacy-boxed' || styleMode === 'boxed' || styleMode === 'old') {
    return <LegacyBoxedReelComposition {...props} />;
  }
  return <CinemaReelComposition {...props} />;
};
