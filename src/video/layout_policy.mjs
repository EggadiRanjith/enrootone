const INFO_DEEP_RE = /\b(?:scheme|welfare|pension|job|jobs|recruitment|dsc|tgpsc|appsc|tgprb|answer key|prelims|budget|cabinet|crore|investment|mou|aiims|subsidy|bonus|guidelines|helpline|exam|notification|policy|verdict)\b|పథకం|మహాలక్ష్మి|ఉద్యోగాలు|నోటిఫికేషన్|ప్రిలిమ్స్|కీ విడుదల|కేబినెట్|కోట్లు|పెట్టుబడులు|రాయితీ|బోనస్|సబ్సిడీ|హెల్ప్‌లైన్|నిబంధనలు|తీర్పు/i;

const VISUAL_ACTION_RE = /\b(?:kohli|virat|rohit|dhoni|cricket|ipl|srh|fans|airport|autograph|viral|crowd|spotted|cinema|actor|hero|trailer|rescue|snake|flood|waterlog|heavy rain|fire|flames|traffic jam|cctv|stunt|rally|accident|crash|protest|dashcam)\b|కోహ్లీ|క్రికెట్|ఫ్యాన్స్|అభిమాని|ఆటోగ్రాఫ్|వైరల్|ఎయిర్‌పోర్ట్|సినిమా|రెస్క్యూ|వరద|భారీ వర్ష|అగ్ని|ట్రాఫిక్|సీసీటీవీ|ప్రమాదం|నిరసన|ఘటన/i;

const RAW_VISUAL_VIRAL_RE = /\b(?:cctv|dashcam|viral|caught on|stunt|rescue|temple|darshan|vaikuntha|sabarimala|cinema|movie|trailer|actor|singer|concert|wedding|celebration|bride|groom|dance|stage|lioness|cow|elephant|snake|crowd|welcome|airport|spotted)\b|సీసీటీవీ|వైరల్|ఆలయం|దర్శనం|వైకుంఠ|శబరిమల|సినిమా|ట్రైలర్|హీరో|సింగర్|పెళ్లి|డ్యాన్స్|స్టేజ్|సింహం|ఆవు|పాము|ఎయిర్‌పోర్ట్|స్వాగతం|ఊరేగింపు/i;

const POLICY_ALERT_RE = /\b(?:alert|warning|breaking|exclusive|rbi|sebi|parliament|cabinet|bill|tax|scheme|budget|scam|fake|cancelled|exam|jobs|evacuation|red alert)\b|హెచ్చరిక|అలర్ట్|రద్దు|జీవో|కేబినెట్|బడ్జెట్|ఉద్యోగాలు|పరీక్ష|మోసం/i;

/**
 * Picks optimal vertical video layout:
 * - 'BIG_VIDEO_HERO': ALL real video clips -> full-screen 9:16 center-focused cinema presentation
 * - 'FULL_STORY_READER': static 3.1s photo/text cards -> crisp editorial layout
 */
export function resolveVideoShowcaseMode({ hasVideo = false } = {}) {
  return hasVideo ? 'BIG_VIDEO_HERO' : 'FULL_STORY_READER';
}

/**
 * Shows editorial masthead on high-authority Breaking/Exclusive/Policy/Alert clips,
 * and omits it automatically on raw viral/CCTV/devotional/cinema clips so the viewer's eyes
 * lock directly onto the full-screen center action.
 */
export function resolveVideoMastheadVisibility({
  category = '',
  headline = '',
  summary = '',
  fullBody = '',
  hasVideo = true,
  showCategoryMasthead = null
} = {}) {
  if (typeof showCategoryMasthead === 'boolean') return showCategoryMasthead;
  if (!hasVideo) return true;
  const cat = String(category || '').toUpperCase().trim();
  const src = `${headline || ''} ${summary || ''} ${String(fullBody || '').slice(0, 400)}`;
  if (cat === 'BREAKING' || cat === 'EXCLUSIVE' || cat === 'ALERT' || POLICY_ALERT_RE.test(src)) {
    return true;
  }
  if (RAW_VISUAL_VIRAL_RE.test(src)) {
    return false;
  }
  return true;
}

/**
 * Computes exact edge-to-edge 9:16 cover dimensions and horizontal translateX pan
 * anchored on center-biased subject focus without clipping or black bars.
 */
export function computeCenterFocusTransform({
  srcWidth = 1280,
  srcHeight = 720,
  outWidth = 1080,
  outHeight = 1920,
  focusX = 0.50
} = {}) {
  const safeW = Number(srcWidth) > 0 ? Number(srcWidth) : 1280;
  const safeH = Number(srcHeight) > 0 ? Number(srcHeight) : 720;
  const scale = Math.max(outWidth / safeW, outHeight / safeH);
  const scaledW = Math.round(safeW * scale);
  const scaledH = Math.round(safeH * scale);
  const maxPanX = Math.max(0, scaledW - outWidth);
  const clampedFocusX = Math.max(0.0, Math.min(1.0, Number.isFinite(Number(focusX)) ? Number(focusX) : 0.50));
  const rawShift = clampedFocusX * scaledW - outWidth / 2;
  const shiftedX = Math.round(Math.max(0, Math.min(maxPanX, rawShift)));
  const translateX = maxPanX > 0 && shiftedX > 0 ? -shiftedX : 0;
  const maxPanY = Math.max(0, scaledH - outHeight);
  const shiftedY = Math.round(maxPanY * 0.45);
  const translateY = maxPanY > 0 && shiftedY > 0 ? -shiftedY : 0;
  return { scaledW, scaledH, maxPanX, translateX, translateY, focusX: clampedFocusX };
}

export function interpolateFocusX(timeSec = 0, focusKeyframes = null) {
  if (!Array.isArray(focusKeyframes) || focusKeyframes.length === 0) return 0.50;
  const sorted = focusKeyframes
    .filter(k => k && Number.isFinite(Number(k.tSec)) && Number.isFinite(Number(k.xFrac)))
    .sort((a, b) => a.tSec - b.tSec);
  if (!sorted.length) return 0.50;
  if (timeSec <= sorted[0].tSec) return sorted[0].xFrac;
  const last = sorted[sorted.length - 1];
  if (timeSec >= last.tSec) return last.xFrac;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (timeSec >= a.tSec && timeSec <= b.tSec) {
      const span = Math.max(0.0001, b.tSec - a.tSec);
      const u = (timeSec - a.tSec) / span;
      return a.xFrac + (b.xFrac - a.xFrac) * u;
    }
  }
  return 0.50;
}

/**
 * Computes exact middle media slot dimensions inside 1080x1920 safe margins
 * so landscape, square, and portrait source media render cleanly without distortion.
 */
export function computeAdaptiveVideoMediaBox({
  width = 0,
  height = 0,
  hasMedia = true,
  maxWidth = 944,
  availableVerticalBudget = 920
} = {}) {
  if (!hasMedia) {
    return { mode: 'none', boxW: 0, boxH: 0, ratio: 1 };
  }
  const safeW = Number(width) > 0 ? Number(width) : 1200;
  const safeH = Number(height) > 0 ? Number(height) : 900;
  const ratio = Math.max(0.45, Math.min(2.4, safeW / safeH));

  if (ratio < 0.85) {
    const boxH = Math.max(540, Math.min(820, Math.round(availableVerticalBudget)));
    const boxW = Math.max(360, Math.min(maxWidth, Math.round(boxH * ratio)));
    return { mode: 'portrait', boxW, boxH, ratio };
  }
  if (ratio <= 1.18) {
    const targetSide = Math.max(520, Math.min(720, Math.round(availableVerticalBudget)));
    const boxW = ratio >= 1 ? Math.min(maxWidth, targetSide) : Math.round(targetSide * ratio);
    const boxH = Math.min(targetSide, Math.round(boxW / ratio));
    return { mode: 'square', boxW, boxH, ratio };
  }
  const naturalH = Math.round(maxWidth / ratio);
  const boxH = Math.max(390, Math.min(Math.min(680, availableVerticalBudget), naturalH));
  return { mode: 'landscape', boxW: maxWidth, boxH, ratio };
}

export function fitCompactHook(text = '', maxChars = 195) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars + 1);
  const sentEnd = slice.match(/^([\s\S]{85,}?[.!?।॥])\s/);
  if (sentEnd) return sentEnd[1].trim();
  const wordEnd = slice.slice(0, maxChars).replace(/\s+\S*$/, '').trim();
  return wordEnd ? `${wordEnd}…` : `${clean.slice(0, maxChars - 1)}…`;
}
