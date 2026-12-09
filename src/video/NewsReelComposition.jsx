import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig
} from 'remotion';

const SAFE_L = 74;
const SAFE_R = 58;

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#b3342a').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

// Compute adaptive font sizes cleanly based on character density & image presence so full info fits without overflow
function computeSizes({ headlineLen, bodyLen, hasPhoto }) {
  if (hasPhoto) {
    const headSize = headlineLen <= 46 ? 48 : (headlineLen <= 72 ? 42 : 36);
    let bodySize = 26;
    if (bodyLen <= 360) bodySize = 31;
    else if (bodyLen <= 540) bodySize = 27;
    else if (bodyLen <= 760) bodySize = 24;
    else if (bodyLen <= 980) bodySize = 22;
    else bodySize = 20;
    return { headSize, leadSize: Math.min(33, bodySize + 3), bodySize };
  }
  const headSize = headlineLen <= 46 ? 60 : (headlineLen <= 72 ? 52 : 44);
  let bodySize = 30;
  if (bodyLen <= 360) bodySize = 38;
  else if (bodyLen <= 540) bodySize = 33;
  else if (bodyLen <= 760) bodySize = 29;
  else if (bodyLen <= 980) bodySize = 26;
  else bodySize = 23;
  return { headSize, leadSize: Math.min(40, bodySize + 4), bodySize };
}

export const NewsReelComposition = ({
  brandSuffix = 'telugu.news',
  kicker = 'TELANGANA',
  headline = 'Breaking Editorial Update',
  summary = '',
  fullBody = '',
  source = 'EnrootOne Desk',
  imageUrl = '',
  style = {},
  photoPalette = []
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const accent = style?.accent || '#dc2626';
  const accentInk = style?.accentInk || '#ffffff';
  const dark = Boolean(style?.dark);
  const bg = style?.bg || (dark ? '#0b0d14' : '#faf7f0');
  const surface = style?.surface || (dark ? '#161a26' : '#ffffff');
  const ink = style?.ink || (dark ? '#f8fafc' : '#141619');
  const muted = style?.muted || (dark ? '#a3adc2' : '#525866');
  const borderCol = style?.line || (dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,24,20,0.12)');
  const useSerif = style?.font === 'serif';

  const hasPhoto = Boolean(imageUrl && String(imageUrl).trim());
  const textFont = useSerif
    ? '"Newsreader", "Noto Sans Telugu", "Nirmala UI", Georgia, serif'
    : '"Noto Sans Telugu", "Plus Jakarta Sans", "Nirmala UI", sans-serif';
  const uiFont = '"Plus Jakarta Sans", "Noto Sans Telugu", "Nirmala UI", sans-serif';

  // Split full info cleanly into Bold Lead + Detailed Context without losing paragraphs
  const rawParas = [summary, ...String(fullBody || '').split(/\n+/)]
    .map(p => String(p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const dedupedParas = [];
  for (const p of rawParas) {
    if (!dedupedParas.some(prev => prev === p || (prev.length > 25 && (prev.includes(p) || p.includes(prev))))) {
      dedupedParas.push(p);
    }
  }
  const leadPara = dedupedParas[0] || summary || headline;
  const restParas = dedupedParas.slice(1);
  const combinedLen = leadPara.length + restParas.join(' ').length;

  const { headSize, leadSize, bodySize } = computeSizes({
    headlineLen: headline.length,
    bodyLen: combinedLen,
    hasPhoto
  });

  // Smooth kinetic motion over 3.1s (93 frames @ 30fps)
  const photoScale = interpolate(frame, [0, durationInFrames], [1.0, 1.075], { extrapolateRight: 'clamp' });
  const headSpring = spring({ frame, fps, config: { damping: 16, stiffness: 130 } });
  const bodySpring = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 18, stiffness: 120 } });
  const progressPct = interpolate(frame, [0, durationInFrames - 1], [0, 100], { extrapolateRight: 'clamp' });

  const headerTextColor = hasPhoto || dark ? 'rgba(255,255,255,0.94)' : '#141619';
  const headerSubColor = hasPhoto || dark ? 'rgba(255,255,255,0.72)' : '#525866';
  const badgeBg = hasPhoto || dark ? 'rgba(255,255,255,0.16)' : 'rgba(20,24,20,0.07)';
  const pal0 = photoPalette?.[0] || accent;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bg,
        color: ink,
        fontFamily: uiFont,
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Font imports */}
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Newsreader:wght@600;700&family=Noto+Sans+Telugu:wght@400;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap');`}</style>

      {/* Subtle ambient corner radial glow & architectural grid (PNG style continuity) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            radial-gradient(circle at 90% 10%, ${hexToRgba(accent, dark ? 0.2 : 0.1)} 0%, transparent 55%),
            radial-gradient(circle at 12% 92%, ${hexToRgba(pal0, dark ? 0.16 : 0.08)} 0%, transparent 50%),
            linear-gradient(to right, ${dark ? 'rgba(255,255,255,0.035)' : 'rgba(20,24,20,0.035)'} 1px, transparent 1px),
            linear-gradient(to bottom, ${dark ? 'rgba(255,255,255,0.035)' : 'rgba(20,24,20,0.035)'} 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 100% 100%, 96px 96px, 96px 96px',
          pointerEvents: 'none'
        }}
      />

      {/* Top 6px accent stripe */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6, backgroundColor: accent, zIndex: 20 }} />

      {/* Top Hero Photo Band (if verified image exists) */}
      {hasPhoto ? (
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 410,
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          <Img
            src={imageUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${photoScale})`,
              transformOrigin: 'center center'
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: `linear-gradient(180deg, rgba(8,10,14,0.62) 0%, rgba(8,10,14,0.06) 35%, rgba(8,10,14,0.12) 68%, ${bg} 100%)`
            }}
          />
        </div>
      ) : null}

      {/* Top Studio Watermark Header */}
      <div
        style={{
          position: 'absolute',
          top: 24,
          left: SAFE_L,
          right: SAFE_R,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 15
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 21, fontWeight: 700, fontFamily: '"Newsreader", Georgia, serif' }}>
          <span style={{ color: headerTextColor }}>enrootone</span>
          {brandSuffix ? (
            <>
              <span style={{ color: accent }}>.</span>
              <span style={{ color: headerSubColor, fontFamily: uiFont, fontSize: 17, fontWeight: 600 }}>{brandSuffix}</span>
            </>
          ) : null}
        </div>
        <div
          style={{
            backgroundColor: badgeBg,
            color: headerTextColor,
            padding: '7px 16px',
            borderRadius: 999,
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: '0.06em'
          }}
        >
          FULL STORY
        </div>
      </div>

      {/* Main Editorial Content Canvas (matches PNG safe margins & crisp hierarchy) */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          paddingTop: hasPhoto ? 6 : 96,
          paddingLeft: SAFE_L,
          paddingRight: SAFE_R,
          paddingBottom: 86,
          zIndex: 10
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: hasPhoto ? 14 : 20, height: '100%' }}>
          {/* Kicker Badge */}
          <div
            style={{
              transform: `translateY(${(1 - headSpring) * 14}px)`,
              opacity: headSpring,
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <div style={{ width: 54, height: 5, backgroundColor: accent, borderRadius: 3 }} />
            <span
              style={{
                backgroundColor: accent,
                color: accentInk,
                padding: '6px 16px',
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

          {/* Max Bold Headline */}
          <h1
            style={{
              margin: 0,
              fontFamily: textFont,
              fontSize: headSize,
              lineHeight: 1.18,
              fontWeight: 800,
              color: ink,
              transform: `translateY(${(1 - headSpring) * 18}px)`,
              opacity: headSpring
            }}
          >
            {headline}
          </h1>

          {/* Full Info Body Card (Lead with left accent bar + hairline + detailed context) */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              backgroundColor: hasPhoto ? (dark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.78)') : surface,
              border: `1.5px solid ${borderCol}`,
              borderRadius: 16,
              padding: hasPhoto ? '22px 28px' : '30px 34px',
              gap: hasPhoto ? 14 : 20,
              transform: `translateY(${(1 - bodySpring) * 14}px)`,
              opacity: bodySpring,
              overflow: 'hidden'
            }}
          >
            {/* Bold Lead Summary with Vertical Accent Bar */}
            <div style={{ display: 'flex', gap: 18, alignItems: 'stretch' }}>
              <div style={{ width: 6, flexShrink: 0, backgroundColor: accent, borderRadius: 4 }} />
              <p
                style={{
                  margin: 0,
                  fontFamily: textFont,
                  fontSize: leadSize,
                  lineHeight: 1.38,
                  fontWeight: 700,
                  color: ink
                }}
              >
                {leadPara}
              </p>
            </div>

            {restParas.length ? (
              <>
                <div style={{ height: 1.5, width: '100%', backgroundColor: borderCol }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: hasPhoto ? 10 : 14 }}>
                  {restParas.slice(0, 3).map((para, idx) => (
                    <p
                      key={idx}
                      style={{
                        margin: 0,
                        fontFamily: textFont,
                        fontSize: bodySize,
                        lineHeight: 1.44,
                        fontWeight: 500,
                        color: dark ? 'rgba(255,255,255,0.88)' : '#252824'
                      }}
                    >
                      {para}
                    </p>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Bottom Source Chrome + Smooth 3.1s Reading Progress Bar */}
      <div
        style={{
          position: 'absolute',
          bottom: 24,
          left: SAFE_L,
          right: SAFE_R,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 15
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 4, backgroundColor: accent }} />
          <span style={{ fontSize: 15, fontWeight: 700, color: muted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {kicker}
          </span>
        </div>
        {source ? (
          <span style={{ fontSize: 15, fontWeight: 600, color: muted }}>Source: {source}</span>
        ) : null}
      </div>

      {/* Bottom Motion Progress Strip */}
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 6, backgroundColor: borderCol, zIndex: 20 }}>
        <div style={{ height: '100%', width: `${progressPct}%`, backgroundColor: accent }} />
      </div>
    </AbsoluteFill>
  );
};
