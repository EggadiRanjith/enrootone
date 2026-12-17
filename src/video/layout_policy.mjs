const INFO_DEEP_RE = /\b(?:scheme|welfare|pension|job|jobs|recruitment|dsc|tgpsc|appsc|tgprb|answer key|prelims|budget|cabinet|crore|investment|mou|aiims|subsidy|bonus|guidelines|helpline|exam|notification|policy|verdict)\b|పథకం|మహాలక్ష్మి|ఉద్యోగాలు|నోటిఫికేషన్|ప్రిలిమ్స్|కీ విడుదల|కేబినెట్|కోట్లు|పెట్టుబడులు|రాయితీ|బోనస్|సబ్సిడీ|హెల్ప్‌లైన్|నిబంధనలు|తీర్పు/i;

const VISUAL_ACTION_RE = /\b(?:kohli|virat|rohit|dhoni|cricket|ipl|srh|fans|airport|autograph|viral|crowd|spotted|cinema|actor|hero|trailer|rescue|snake|flood|waterlog|heavy rain|fire|flames|traffic jam|cctv|stunt|rally|accident|crash|protest|dashcam)\b|కోహ్లీ|క్రికెట్|ఫ్యాన్స్|అభిమాని|ఆటోగ్రాఫ్|వైరల్|ఎయిర్‌పోర్ట్|సినిమా|రెస్క్యూ|వరద|భారీ వర్ష|అగ్ని|ట్రాఫిక్|సీసీటీవీ|ప్రమాదం|నిరసన|ఘటన/i;

/**
 * Picks optimal vertical video layout:
 * - 'BIG_VIDEO_HERO': ALL real video clips (incident/viral/news) -> crisp unobstructed media + headline & hook
 * - 'FULL_STORY_READER': static 3.1s photo/text cards -> crisp editorial layout with concise lead hook
 */
export function resolveVideoShowcaseMode({ hasVideo = false } = {}) {
  return hasVideo ? 'BIG_VIDEO_HERO' : 'FULL_STORY_READER';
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
