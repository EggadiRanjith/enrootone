const INFO_DEEP_RE = /\b(?:scheme|welfare|pension|job|jobs|recruitment|dsc|tgpsc|appsc|tgprb|answer key|prelims|budget|cabinet|crore|investment|mou|aiims|subsidy|bonus|guidelines|helpline|exam|notification|policy|verdict)\b|పథకం|మహాలక్ష్మి|ఉద్యోగాలు|నోటిఫికేషన్|ప్రిలిమ్స్|కీ విడుదల|కేబినెట్|కోట్లు|పెట్టుబడులు|రాయితీ|బోనస్|సబ్సిడీ|హెల్ప్‌లైన్|నిబంధనలు|తీర్పు/i;

const VISUAL_ACTION_RE = /\b(?:kohli|virat|rohit|dhoni|cricket|ipl|srh|fans|airport|autograph|viral|crowd|spotted|cinema|actor|hero|trailer|rescue|snake|flood|waterlog|heavy rain|fire|flames|traffic jam|cctv|stunt|rally|accident|crash|protest|dashcam)\b|కోహ్లీ|క్రికెట్|ఫ్యాన్స్|అభిమాని|ఆటోగ్రాఫ్|వైరల్|ఎయిర్‌పోర్ట్|సినిమా|రెస్క్యూ|వరద|భారీ వర్ష|అగ్ని|ట్రాఫిక్|సీసీటీవీ|ప్రమాదం|నిరసన|ఘటన/i;

/**
 * Picks optimal vertical video layout:
 * - 'BIG_VIDEO_HERO': ALL real video clips (incident/viral/news) -> huge full-focus player + minimal headline & 1-2 line cue
 * - 'FULL_STORY_READER': static 3.1s photo/text cards -> full readable story card
 */
export function resolveVideoShowcaseMode({ hasVideo = false } = {}) {
  return hasVideo ? 'BIG_VIDEO_HERO' : 'FULL_STORY_READER';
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
