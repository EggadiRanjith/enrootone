import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { fitCompactHook, resolveVideoShowcaseMode } from './layout_policy.mjs';

const GOOGLE_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Anek+Telugu:wght@600;700;800&family=Hind+Guntur:wght@400;500;600;700&family=Inter:wght@600;700;800&family=Mandali&family=Newsreader:wght@600;700&family=Noto+Sans+Telugu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap';
let fontsLoadPromise = null;

function ensureTeluguFontsLoaded() {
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
          document.fonts.load('800 48px "Anek Telugu"'),
          document.fonts.load('600 48px "Hind Guntur"'),
          document.fonts.load('700 48px "Hind Guntur"'),
          document.fonts.load('400 48px "Mandali"'),
          document.fonts.load('700 48px "Inter"'),
          document.fonts.load('700 48px "Newsreader"'),
          document.fonts.load('600 48px "Noto Sans Telugu"')
        ]);
      }
    })();
  }
  return fontsLoadPromise;
}

const SAFE_L = 80;
const SAFE_R = 80;
const CONTENT_W = 1080 - SAFE_L - SAFE_R; // 920px

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#b91c1c').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

// Emotion-aware palette system: keeps clean gallery readability while matching story emotion
export function resolveEmotionPalette(text = '', fallbackStyle = {}) {
  const src = String(text || '').toLowerCase();

  if (/\b(?:accident|crash|dead|death|killed|murder|suicide|arrest|raid|court|verdict|bail|scam|fraud)\b|ప్రమాదం|మృతి|మరణ|హత్య|ఆత్మహత్య|అరెస్ట్|కోర్టు|తీర్పు|బెయిల్|విషాదం|నేరం/i.test(src)) {
    return {
      mood: 'SERIOUS',
      badgeText: 'VERIFIED REPORT',
      bg: '#f3f5f8',
      surface: '#ffffff',
      ink: '#0f172a',
      muted: '#475569',
      accent: '#1e3a8a',
      accentInk: '#ffffff',
      line: '#d6dde8',
      font: 'serif'
    };
  }

  if (/\b(?:alert|warning|heavy rain|monsoon|cyclone|flood|virus|nipah|outbreak|fire|curfew|breaking|traffic|outage)\b|హెచ్చరిక|అలర్ట్|భారీ వర్ష|తుఫాను|వరద|నిపా|అగ్ని|బంద్|అత్యవసర/i.test(src)) {
    return {
      mood: 'URGENT',
      badgeText: 'BREAKING UPDATE',
      bg: '#fffaf8',
      surface: '#ffffff',
      ink: '#18181b',
      muted: '#52525b',
      accent: '#dc2626',
      accentInk: '#ffffff',
      line: '#f0dada',
      font: 'sans'
    };
  }

  if (/\b(?:scheme|welfare|mahalakshmi|job|recruitment|dsc|tgpsc|appsc|scholarship|inaugurat|launch|startup|innovation|metro|good news|bonus|farmer|paddy)\b|పథకం|మహాలక్ష్మి|ఉద్యోగాలు|నోటిఫికేషన్|గుడ్‌న్యూస్|శుభవార్త|ఆవిష్కరణ|మెట్రో|రైతు|బోనస్|పెట్టుబడులు/i.test(src)) {
    return {
      mood: 'POSITIVE',
      badgeText: 'FULL STORY',
      bg: '#f7faf8',
      surface: '#ffffff',
      ink: '#0d211b',
      muted: '#476359',
      accent: '#0f766e',
      accentInk: '#ffffff',
      line: '#cfe3dc',
      font: 'serif'
    };
  }

  if (/\b(?:cricket|ipl|srh|match|win|medal|festival|bonalu|bathukamma|temple|tirupati|tirumala|heritage|cinema)\b|క్రికెట్|మ్యాచ్|విజయం|పండుగ|బోనాలు|బతుకమ్మ|ఆలయం|తిరుమల|సినిమా/i.test(src)) {
    return {
      mood: 'CELEBRATION',
      badgeText: 'SPECIAL STORY',
      bg: '#fcf8f0',
      surface: '#ffffff',
      ink: '#1f160d',
      muted: '#6b5744',
      accent: '#b45309',
      accentInk: '#ffffff',
      line: '#ebdcc7',
      font: 'serif'
    };
  }

  return {
    mood: 'EDITORIAL',
    badgeText: 'FULL STORY',
    bg: '#faf7f0',
    surface: '#ffffff',
    ink: '#141619',
    muted: '#525866',
    accent: fallbackStyle?.accent || '#b91c1c',
    accentInk: '#ffffff',
    line: '#e4ded2',
    font: fallbackStyle?.font || 'serif'
  };
}

// Fast deterministic Telugu line-count estimator for 9:16 adaptive stage sizing
function estimateTextLines(text, maxWidthPx, fontSize) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 1;
  const charsPerLine = Math.max(8, Math.floor(maxWidthPx / (fontSize * 0.50)));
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
  return Math.max(1, lines);
}

// Height-adaptive typography & spacing solver so every 9:16 story fills the stage with zero blank gap below
function computeAdaptiveReaderLayout({
  headline,
  leadPara,
  restParas,
  photoMode,
  topUsedH,
  stageAvailH = 1512
}) {
  const hasRest = restParas.length > 0;
  const bodyParas = restParas.slice(0, 3);
  const availCardH = photoMode === 'none'
    ? stageAvailH - 32
    : Math.max(440, stageAvailH - topUsedH - 22);

  if (photoMode === 'none') {
    const headLen = headline.length;
    const headSize = headLen <= 46 ? 70 : (headLen <= 72 ? 60 : 52);
    const headLines = estimateTextLines(headline, CONTENT_W - 88, headSize);
    const headerBlockH = 44 + headLines * Math.round(headSize * 1.22) + 54;
    const bodyBudgetH = Math.max(420, availCardH - headerBlockH - 92);

    for (let bodySize = 52; bodySize >= 28; bodySize -= 2) {
      const leadSize = Math.min(58, bodySize + 5);
      const leadH = estimateTextLines(leadPara, CONTENT_W - 116, leadSize) * Math.round(leadSize * 1.45);
      const parasH = hasRest
        ? 30 + bodyParas.reduce((sum, p) => sum + estimateTextLines(p, CONTENT_W - 88, bodySize) * Math.round(bodySize * 1.54) + 24, 0)
        : 0;
      if (leadH + parasH <= bodyBudgetH || bodySize === 28) {
        return { headSize, leadSize, bodySize, cardLineH: 1.56, cardGap: 28, cardPadY: 44 };
      }
    }
  }

  const headSize = photoMode === 'portrait'
    ? (headline.length <= 42 ? 44 : (headline.length <= 68 ? 39 : 35))
    : (headline.length <= 46 ? 56 : (headline.length <= 72 ? 47 : 40));

  const cardInnerW = CONTENT_W - 76;
  const bodyBudgetH = Math.max(300, availCardH - 72);

  for (let bodySize = 48; bodySize >= 24; bodySize -= 1) {
    const leadSize = Math.min(52, bodySize + 4);
    const leadH = estimateTextLines(leadPara, cardInnerW - 28, leadSize) * Math.round(leadSize * 1.45);
    const parasH = hasRest
      ? 28 + bodyParas.reduce((sum, p) => sum + estimateTextLines(p, cardInnerW, bodySize) * Math.round(bodySize * 1.55) + 22, 0)
      : 0;
    const totalNeeded = leadH + parasH;
    if (totalNeeded <= bodyBudgetH || bodySize === 24) {
      const slack = Math.max(0, bodyBudgetH - totalNeeded);
      const cardLineH = slack > 140 ? 1.64 : (slack > 70 ? 1.60 : 1.55);
      const cardGap = slack > 140 ? 32 : (slack > 70 ? 28 : 24);
      const cardPadY = slack > 120 ? 44 : 36;
      return { headSize, leadSize, bodySize, cardLineH, cardGap, cardPadY };
    }
  }

  return { headSize, leadSize: 28, bodySize: 24, cardLineH: 1.52, cardGap: 20, cardPadY: 32 };
}

export const NewsReelComposition = ({
  brandSuffix = 'telugu.news',
  kicker = 'TELANGANA',
  headline = 'Breaking Editorial Update',
  summary = '',
  fullBody = '',
  source = 'EnrootOne Desk',
  imageUrl = '',
  imageWidth = 0,
  imageHeight = 0,
  incidentVideoUrl = '',
  videoWidth = 0,
  videoHeight = 0,
  hasIncidentAudio = true,
  style = {}
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const [fontHandle] = useState(() => (typeof window !== 'undefined' ? delayRender('Waiting for Telugu webfonts') : null));

  useEffect(() => {
    if (fontHandle === null) return undefined;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      continueRender(fontHandle);
    };
    const timer = setTimeout(finish, 8000);
    ensureTeluguFontsLoaded().finally(() => {
      clearTimeout(timer);
      finish();
    });
    return () => {
      clearTimeout(timer);
      finish();
    };
  }, [fontHandle]);

  const emotionTheme = resolveEmotionPalette(`${kicker} ${headline} ${summary} ${fullBody}`, style);
  const accent = emotionTheme.accent;
  const accentInk = emotionTheme.accentInk;
  const bg = emotionTheme.bg;
  const surface = emotionTheme.surface;
  const ink = emotionTheme.ink;
  const muted = emotionTheme.muted;
  const borderCol = emotionTheme.line;
  const useSerif = emotionTheme.font === 'serif';

  const hasVideo = Boolean(incidentVideoUrl && String(incidentVideoUrl).trim());
  const hasPhoto = hasVideo || Boolean(imageUrl && String(imageUrl).trim());
  const mediaW = hasVideo ? videoWidth : imageWidth;
  const mediaH = hasVideo ? videoHeight : imageHeight;
  const ratio = (mediaW > 0 && mediaH > 0) ? (mediaW / mediaH) : 1.5;
  const isPortraitOrSquare = hasPhoto && ratio < 1.15;
  const photoMode = !hasPhoto ? 'none' : (isPortraitOrSquare ? 'portrait' : 'landscape');

  // Subtle broadcast motion graphics ONLY when incidentVideoUrl plays (keep opacity=1 on frame 0 so cover thumbnails never look washed out)
  const enterProgress = hasVideo
    ? spring({ frame, fps, config: { damping: 18, stiffness: 120 } })
    : 1;
  const cardSlideY = hasVideo ? interpolate(enterProgress, [0, 1], [10, 0]) : 0;
  const cardOpacity = 1;
  const livePulse = hasVideo ? (0.4 + 0.6 * (0.5 + 0.5 * Math.sin((frame / Math.max(1, fps)) * Math.PI * 2.5))) : 1;
  const playbackProgressPct = hasVideo
    ? Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100))
    : 100;

  const renderVisualMedia = (objPos = 'center 22%') => (
    hasVideo ? (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <OffthreadVideo
          src={incidentVideoUrl}
          volume={hasIncidentAudio ? 1 : 0}
          muted={!hasIncidentAudio}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            backgroundColor: 'rgba(15, 23, 42, 0.78)',
            color: '#ffffff',
            padding: '6px 14px',
            borderRadius: 999,
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: '0.06em'
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              backgroundColor: '#ef4444',
              opacity: livePulse
            }}
          />
          <span>VIDEO</span>
        </div>
      </div>
    ) : (
      <Img
        src={imageUrl}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: objPos
        }}
      />
    )
  );

  const rawParas = [summary, ...String(fullBody || '').split(/\n+/)]
    .map(p => String(p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const dedupedParas = [];
  for (const p of rawParas) {
    if (!dedupedParas.some(prev => prev === p || (prev.length > 25 && (prev.includes(p) || p.includes(prev))))) {
      dedupedParas.push(p);
    }
  }
  const cleanCombinedBody = dedupedParas.join(' ').trim();
  const hasReadingText = !hasVideo || (
    Boolean(cleanCombinedBody)
    && cleanCombinedBody !== headline.trim()
    && cleanCombinedBody.length >= 45
  );
  const leadPara = dedupedParas[0] || summary || headline;
  const restParas = dedupedParas.slice(1);
  const combinedLen = leadPara.length + restParas.join(' ').length;

  // Dynamic media box sizing across every resolution and story length so lower stage stays balanced
  const maxLandscapeH = combinedLen <= 520 ? 760 : (combinedLen <= 820 ? 640 : 530);
  const landscapeBoxH = hasPhoto && !isPortraitOrSquare
    ? Math.max(440, Math.min(maxLandscapeH, Math.round(CONTENT_W / Math.max(1.2, Math.min(2.25, ratio)))))
    : 0;
  const portraitBoxW = isPortraitOrSquare
    ? (combinedLen <= 620 ? (ratio < 0.72 ? 400 : 460) : (ratio < 0.72 ? 360 : 426))
    : 0;
  const portraitBoxH = isPortraitOrSquare
    ? Math.max(440, Math.min(640, Math.round(portraitBoxW / Math.max(0.55, ratio))))
    : 0;

  const headFont = '"Anek Telugu", "Inter", "Hind Guntur", "Noto Sans Telugu", sans-serif';
  const leadFont = '"Hind Guntur", "Inter", "Noto Sans Telugu", "Nirmala UI", sans-serif';
  const bodyFont = '"Mandali", "Hind Guntur", "Noto Sans Telugu", "Nirmala UI", sans-serif';
  const textFont = headFont;
  const uiFont = '"Inter", "Plus Jakarta Sans", "Hind Guntur", "Noto Sans Telugu", sans-serif';

  const showcaseMode = resolveVideoShowcaseMode({
    hasVideo,
    mood: emotionTheme.mood,
    text: `${kicker} ${headline} ${cleanCombinedBody}`,
    bodyLen: hasReadingText ? combinedLen : 0
  });
  const isBigVideoHero = hasVideo && showcaseMode === 'BIG_VIDEO_HERO';
  const compactHookText = fitCompactHook(leadPara, 190);
  const heroPortraitW = isPortraitOrSquare
    ? Math.round(Math.min(CONTENT_W, Math.max(480, Math.min(680, 780 * Math.max(0.56, ratio)))))
    : CONTENT_W;
  const heroHeadSize = headline.length <= 44 ? 54 : (headline.length <= 72 ? 46 : 39);

  // When a Cloudinary incident video has tiny/no description, center the frame & give the player generous size
  const effectiveLandscapeH = (hasVideo && !hasReadingText && !isPortraitOrSquare)
    ? Math.max(580, Math.min(880, Math.round(CONTENT_W / Math.max(1.15, Math.min(2.1, ratio)))))
    : landscapeBoxH;
  const effectivePortraitW = (hasVideo && !hasReadingText && isPortraitOrSquare)
    ? (ratio < 0.72 ? 450 : 510)
    : portraitBoxW;
  const effectivePortraitH = (hasVideo && !hasReadingText && isPortraitOrSquare)
    ? Math.max(520, Math.min(820, Math.round(effectivePortraitW / Math.max(0.55, ratio))))
    : portraitBoxH;

  // Estimate height occupied by top section (kicker + headline + media) to size reading typography cleanly
  const approxHeadSize = photoMode === 'portrait' ? 38 : 46;
  const approxHeadW = photoMode === 'portrait' ? Math.max(360, CONTENT_W - effectivePortraitW - 28) : CONTENT_W;
  const approxHeadH = 44 + estimateTextLines(headline, approxHeadW, approxHeadSize) * Math.round(approxHeadSize * 1.24);
  const topUsedH = photoMode === 'portrait'
    ? Math.max(effectivePortraitH, approxHeadH)
    : (approxHeadH + 22 + effectiveLandscapeH);

  const { headSize, leadSize, bodySize, cardLineH, cardGap, cardPadY } = computeAdaptiveReaderLayout({
    headline,
    leadPara,
    restParas,
    photoMode,
    topUsedH,
    stageAvailH: 1512
  });

  const renderReadingBody = (airy = false) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: airy ? cardGap + 6 : cardGap
      }}
    >
      <div style={{ display: 'flex', gap: 22, alignItems: 'stretch' }}>
        <div style={{ width: 6, flexShrink: 0, backgroundColor: accent, borderRadius: 4 }} />
        <p
          style={{
            margin: 0,
            fontFamily: leadFont,
            fontSize: leadSize,
            lineHeight: 1.45,
            fontWeight: 600,
            color: ink
          }}
        >
          {leadPara}
        </p>
      </div>

      {restParas.length ? (
        <>
          <div style={{ height: 1.5, width: '100%', backgroundColor: borderCol }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: airy ? cardGap : Math.max(18, cardGap - 4) }}>
            {restParas.slice(0, 3).map((para, idx) => (
              <p
                key={idx}
                style={{
                  margin: 0,
                  fontFamily: bodyFont,
                  fontSize: bodySize,
                  lineHeight: cardLineH,
                  fontWeight: 400,
                  color: '#252824'
                }}
              >
                {para}
              </p>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bg,
        color: ink,
        fontFamily: uiFont,
        overflow: 'hidden',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Soft static editorial wash & wide architectural grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            radial-gradient(circle at 88% 12%, ${hexToRgba(accent, 0.08)} 0%, transparent 55%),
            radial-gradient(circle at 12% 88%, ${hexToRgba(accent, 0.05)} 0%, transparent 52%),
            linear-gradient(to right, rgba(20,24,20,0.03) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(20,24,20,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 100% 100%, 96px 96px, 96px 96px',
          pointerEvents: 'none'
        }}
      />

      {/* Top 8px solid brand stripe */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, backgroundColor: accent, zIndex: 20 }} />

      {/* Main Container: fills full 9:16 editorial stage adaptively with zero dead space below */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 22,
          paddingTop: 158,
          paddingLeft: SAFE_L,
          paddingRight: SAFE_R,
          paddingBottom: hasPhoto ? 190 : 210,
          zIndex: 10
        }}
      >
        {photoMode === 'none' ? (
          <>
            {/* 1. Studio Watermark Bar fixed at safe top */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 24, fontWeight: 700, fontFamily: '"Newsreader", Georgia, serif' }}>
                <span style={{ color: '#141619' }}>enrootone</span>
                {brandSuffix ? (
                  <>
                    <span style={{ color: accent }}>.</span>
                    <span style={{ color: muted, fontFamily: uiFont, fontSize: 19, fontWeight: 600 }}>{brandSuffix}</span>
                  </>
                ) : null}
              </div>
              <div
                style={{
                  backgroundColor: 'rgba(20,24,20,0.065)',
                  color: '#141619',
                  padding: '7px 17px',
                  borderRadius: 999,
                  fontSize: 14,
                  fontWeight: 700,
                  letterSpacing: '0.06em'
                }}
              >
                {emotionTheme.badgeText}
              </div>
            </div>

            {/* 2. Balanced Editorial Card for Text-Only Stories: fills center stage cleanly with zero bottom gap */}
            <div
              style={{
                flex: 1,
                backgroundColor: surface,
                border: `1.5px solid ${borderCol}`,
                borderRadius: 22,
                padding: '44px 44px',
                boxShadow: '0 10px 28px rgba(15, 20, 30, 0.05)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 32
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 68, height: 6, backgroundColor: accent, borderRadius: 3 }} />
                  <span
                    style={{
                      backgroundColor: accent,
                      color: accentInk,
                      padding: '7px 18px',
                      borderRadius: 999,
                      fontSize: 16,
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase'
                    }}
                  >
                    {kicker}
                  </span>
                </div>

                <h1
                  style={{
                    margin: 0,
                    fontFamily: textFont,
                    fontSize: headSize,
                    lineHeight: 1.22,
                    fontWeight: 800,
                    color: ink
                  }}
                >
                  {headline}
                </h1>
              </div>

              <div style={{ height: 2, width: 120, backgroundColor: accent, borderRadius: 2 }} />

              {renderReadingBody(true)}
            </div>
          </>
        ) : (
          <>
            {/* Top Block: Studio Watermark + Header/Photo (expands smoothly for BIG_VIDEO_HERO) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 24,
                flex: isBigVideoHero || !hasReadingText ? 1 : '0 0 auto',
                minHeight: 0
              }}
            >
              {/* 1. Studio Watermark Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 24, fontWeight: 700, fontFamily: '"Newsreader", Georgia, serif' }}>
                  <span style={{ color: '#141619' }}>enrootone</span>
                  {brandSuffix ? (
                    <>
                      <span style={{ color: accent }}>.</span>
                      <span style={{ color: muted, fontFamily: uiFont, fontSize: 19, fontWeight: 600 }}>{brandSuffix}</span>
                    </>
                  ) : null}
                </div>
                <div
                  style={{
                    backgroundColor: hasVideo ? accent : 'rgba(20,24,20,0.065)',
                    color: hasVideo ? accentInk : '#141619',
                    padding: '7px 17px',
                    borderRadius: 999,
                    fontSize: 14,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  {hasVideo ? (
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        backgroundColor: '#ffffff',
                        opacity: livePulse
                      }}
                    />
                  ) : null}
                  <span>{hasVideo ? 'WATCH REPORT' : emotionTheme.badgeText}</span>
                </div>
              </div>

              {/* 2. Switch cleanly between BIG_VIDEO_HERO (viral/action clips) and FULL_STORY_READER */}
              {isBigVideoHero ? (
                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
                    <div style={{ width: 64, height: 6, backgroundColor: accent, borderRadius: 3 }} />
                    <span
                      style={{
                        backgroundColor: accent,
                        color: accentInk,
                        padding: '7px 18px',
                        borderRadius: 999,
                        fontSize: 16,
                        fontWeight: 800,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase'
                      }}
                    >
                      {kicker}
                    </span>
                  </div>

                  <h1
                    style={{
                      margin: 0,
                      flexShrink: 0,
                      fontFamily: textFont,
                      fontSize: heroHeadSize,
                      lineHeight: 1.22,
                      fontWeight: 800,
                      color: ink,
                      opacity: cardOpacity,
                      transform: `translateY(${Math.round(cardSlideY * 0.6)}px)`
                    }}
                  >
                    {headline}
                  </h1>

                  {/* Adaptive centered hero stage that grows to fill remaining height with zero empty bottom gap */}
                  <div
                    style={{
                      flex: 1,
                      width: '100%',
                      minHeight: 540,
                      borderRadius: 20,
                      overflow: 'hidden',
                      border: `1.5px solid ${borderCol}`,
                      background: isPortraitOrSquare
                        ? `radial-gradient(circle at center, rgba(30,41,59,0.92) 0%, #090d16 100%)`
                        : '#0f172a',
                      marginTop: 4,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 14px 32px rgba(15, 20, 30, 0.14)'
                    }}
                  >
                    <div
                      style={{
                        width: isPortraitOrSquare ? heroPortraitW : '100%',
                        height: '100%',
                        overflow: 'hidden'
                      }}
                    >
                      {renderVisualMedia('center 20%')}
                    </div>
                  </div>
                </div>
              ) : photoMode === 'portrait' ? (
                <div style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 52, height: 6, backgroundColor: accent, borderRadius: 3 }} />
                      <span
                        style={{
                          backgroundColor: accent,
                          color: accentInk,
                          padding: '6px 16px',
                          borderRadius: 999,
                          fontSize: 15,
                          fontWeight: 800,
                          letterSpacing: '0.05em',
                          textTransform: 'uppercase'
                        }}
                      >
                        {kicker}
                      </span>
                    </div>
                    <h1
                      style={{
                        margin: 0,
                        fontFamily: textFont,
                        fontSize: headSize,
                        lineHeight: 1.24,
                        fontWeight: 800,
                        color: ink
                      }}
                    >
                      {headline}
                    </h1>
                  </div>

                  <div
                    style={{
                      width: effectivePortraitW,
                      height: effectivePortraitH,
                      borderRadius: 18,
                      overflow: 'hidden',
                      border: `1.5px solid ${borderCol}`,
                      backgroundColor: surface,
                      flexShrink: 0,
                      boxShadow: '0 10px 26px rgba(15, 20, 30, 0.08)'
                    }}
                  >
                    {renderVisualMedia('center 20%')}
                  </div>
                </div>
              ) : (
                /* 2B. LANDSCAPE PHOTO / VIDEO -> Open Kicker + Headline + full-aspect slot */
                <div style={{ display: 'flex', flexDirection: 'column', gap: hasReadingText ? 20 : 28, marginTop: hasReadingText ? 0 : 'auto', marginBottom: hasReadingText ? 0 : 'auto' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 64, height: 6, backgroundColor: accent, borderRadius: 3 }} />
                    <span
                      style={{
                        backgroundColor: accent,
                        color: accentInk,
                        padding: '7px 18px',
                        borderRadius: 999,
                        fontSize: 16,
                        fontWeight: 800,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase'
                      }}
                    >
                      {kicker}
                    </span>
                  </div>

                  <h1
                    style={{
                      margin: 0,
                      fontFamily: textFont,
                      fontSize: hasReadingText ? headSize : Math.min(62, headSize + 6),
                      lineHeight: 1.22,
                      fontWeight: 800,
                      color: ink,
                      opacity: cardOpacity,
                      transform: `translateY(${Math.round(cardSlideY * 0.6)}px)`
                    }}
                  >
                    {headline}
                  </h1>

                  <div
                    style={{
                      width: '100%',
                      height: effectiveLandscapeH,
                      borderRadius: 18,
                      overflow: 'hidden',
                      border: `1.5px solid ${borderCol}`,
                      backgroundColor: '#0f172a',
                      marginTop: 6,
                      boxShadow: '0 10px 26px rgba(15, 20, 30, 0.08)'
                    }}
                  >
                    {renderVisualMedia('center 22%')}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Story card: compact 2-3 line hook on BIG_VIDEO_HERO, or adaptive full-stage story card */}
            {isBigVideoHero ? (
              hasReadingText && compactHookText ? (
                <div
                  style={{
                    backgroundColor: surface,
                    border: `1.5px solid ${borderCol}`,
                    borderRadius: 18,
                    padding: '22px 28px',
                    boxShadow: '0 8px 22px rgba(15, 20, 30, 0.05)',
                    flexShrink: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    opacity: cardOpacity,
                    transform: `translateY(${Math.round(cardSlideY)}px)`
                  }}
                >
                  <div style={{ display: 'flex', gap: 18, alignItems: 'stretch' }}>
                    <div style={{ width: 6, flexShrink: 0, backgroundColor: accent, borderRadius: 4 }} />
                    <p
                      style={{
                        margin: 0,
                        fontFamily: leadFont,
                        fontSize: 31,
                        lineHeight: 1.42,
                        fontWeight: 600,
                        color: ink
                      }}
                    >
                      {compactHookText}
                    </p>
                  </div>
                  {combinedLen > compactHookText.length + 20 ? (
                    <span style={{ fontSize: 15, fontWeight: 700, color: accent, paddingLeft: 24 }}>
                      పూర్తి వివరాలు క్యాప్షన్‌లో చదవండి ↓
                    </span>
                  ) : null}
                </div>
              ) : null
            ) : hasReadingText ? (
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  backgroundColor: surface,
                  border: `1.5px solid ${borderCol}`,
                  borderRadius: 20,
                  padding: `${cardPadY}px 38px`,
                  boxShadow: '0 10px 28px rgba(15, 20, 30, 0.045)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  opacity: cardOpacity,
                  transform: `translateY(${Math.round(cardSlideY)}px)`
                }}
              >
                {renderReadingBody(false)}
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Bottom Source Chrome (cleanly above IG/FB Reels bottom caption zone) */}
      <div
        style={{
          position: 'absolute',
          bottom: 132,
          left: SAFE_L,
          right: SAFE_R,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 15
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 38, height: 4, backgroundColor: accent }} />
          <span style={{ fontSize: 16, fontWeight: 700, color: muted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {kicker}
          </span>
        </div>
        {source ? (
          <span style={{ fontSize: 16, fontWeight: 600, color: muted }}>Source: {source}</span>
        ) : null}
      </div>

      {/* Static bottom editorial bar (progress bar when incident video plays) */}
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 8, backgroundColor: borderCol, zIndex: 19 }} />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          width: `${playbackProgressPct}%`,
          height: 8,
          backgroundColor: accent,
          zIndex: 20
        }}
      />
    </AbsoluteFill>
  );
};
