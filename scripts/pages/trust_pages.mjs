import { escapeHtml, resolveCanonicalUrl } from './utils.mjs';
import { iconSvg } from './icons.mjs';
import { renderHtmlShell } from './chrome.mjs';

const TRUST_NAV = [
  ['about.html', 'about', 'About EnrootOne'],
  ['editorial-policy.html', 'policy', 'Editorial Policy'],
  ['corrections.html', 'corrections', 'Corrections'],
  ['contact.html', 'contact', 'Contact Desk'],
  ['privacy.html', 'privacy', 'Privacy Policy'],
  ['terms.html', 'terms', 'Terms of Use'],
  ['data-deletion.html', 'data-deletion', 'Data Deletion']
];

function renderNav(activeKey, prefix = './') {
  return `<aside class="policy-nav" aria-label="Editorial &amp; Trust Navigation">
    <h3>Standards</h3>
    ${TRUST_NAV.map(([file, key, label]) => `<a class="policy-nav-link${activeKey === key ? ' active' : ''}" href="${prefix}${file}">${label}</a>`).join('\n')}
  </aside>`;
}

function accordion(title, desc, bodyHtml) {
  return `<details class="trust-accordion">
    <summary><span><strong style="display:block;">${escapeHtml(title)}</strong><span style="display:block;font-size:12px;font-weight:500;color:var(--muted);margin-top:2px;">${escapeHtml(desc)}</span></span>${iconSvg('chevronDown', 17)}</summary>
    <div class="trust-accordion-body">${bodyHtml}</div>
  </details>`;
}

function infoCard(icon, title, desc) {
  return `<div class="trust-info-card">
    <div style="color:var(--accent);margin-bottom:8px;">${iconSvg(icon, 19)}</div>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(desc)}</p>
  </div>`;
}

function pageContent(pageKey, prefix) {
  if (pageKey === 'about') {
    return `<section class="prose-card">
      <p class="eyebrow-red">About EnrootOne</p>
      <div class="trust-hero-split">
        <div style="display:flex;flex-direction:column;justify-content:space-between;">
          <h1 style="margin:0;">India deserves more than headlines.</h1>
          <p style="margin:12px 0 0;font-size:10px;font-weight:700;letter-spacing:0.14em;color:var(--subtle);">ENROOTONE MEDIA</p>
        </div>
        <div class="card-thumb-fallback cover-art theme-brand" style="border-radius:var(--radius-sm);min-height:172px;">
          <div class="cover-art-shape" aria-hidden="true"></div>
          <div class="cover-art-watermark" aria-hidden="true">${iconSvg('newspaper', 96)}</div>
          <div class="cover-art-icon" aria-hidden="true">${iconSvg('newspaper', 24)}</div>
          <div class="cover-art-meta">
            <div class="fallback-title">Independent Newsroom</div>
            <div class="fallback-foot">enrootone.podu.dev</div>
          </div>
        </div>
      </div>
      <p>An independent bilingual digital newsroom covering the developments, decisions and verified civic stories shaping India, Telangana and Andhra Pradesh.</p>

      <div class="trust-dark-band">
        <p style="margin:0;font-size:10px;font-weight:700;letter-spacing:0.14em;color:#a8a8a8;">THE ENROOTONE APPROACH</p>
        <h2>Clarity over noise.</h2>
        <div class="trust-pillars-3">
          <div class="trust-pillar">Context</div>
          <div class="trust-pillar">Evidence</div>
          <div class="trust-pillar">Impact</div>
        </div>
      </div>

      <h2>A country in motion.</h2>
      <div class="trust-card-grid">
        ${infoCard('landmark', 'Governance', 'Policy, GOs & public affairs')}
        ${infoCard('fileText', 'Economy', 'RBI, schemes & money updates')}
        ${infoCard('globe', 'People', 'Jobs, exams & education alerts')}
        ${infoCard('compass', 'Progress', 'Transit, tech & infrastructure')}
      </div>

      <h2>Trust is built into the details.</h2>
      <div style="border-top:1px solid var(--line);margin-bottom:22px;">
        <div style="padding:14px 0;border-bottom:1px solid var(--line);"><strong>Evidence-led</strong><p style="margin:4px 0 0;color:var(--muted);">Claims supported by recognized outlets, statutory circulars and primary sources.</p></div>
        <div style="padding:14px 0;border-bottom:1px solid var(--line);"><strong>STRICT_FACTUAL safeguards</strong><p style="margin:4px 0 0;color:var(--muted);">Zero sensationalism, zero hype emojis and ads automatically suppressed on sensitive reports.</p></div>
        <div style="padding:14px 0;border-bottom:1px solid var(--line);"><strong>Accountability</strong><p style="margin:4px 0 0;color:var(--muted);">Corrections reviewed transparently within 24&ndash;48 hours.</p></div>
      </div>

      <h2>One identity. Two editions.</h2>
      <div style="background:var(--surface);border-radius:var(--radius-sm);padding:6px 16px;">
        <a href="${prefix}in/" style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink);"><strong>India &middot; English</strong><span style="font-weight:800;color:var(--accent);">EN</span></a>
        <a href="${prefix}te/" lang="te" style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;text-decoration:none;color:var(--ink);"><strong>తెలుగు (TS &amp; AP)</strong><span style="font-weight:800;color:var(--accent);">TE</span></a>
      </div>
      <div class="social-follow" style="margin-top:20px;">
        <a class="btn-sharp btn-sharp-primary" href="${prefix}editorial-policy.html">Editorial Policy</a>
        <a class="btn-sharp" href="${prefix}contact.html">Contact Desk</a>
      </div>
    </section>`;
  }

  if (pageKey === 'policy') {
    return `<section class="prose-card">
      <p class="eyebrow-red">Editorial Standards</p>
      <h1>How we report. What we stand by.</h1>
      <p>The principles guiding how EnrootOne researches, verifies, presents and corrects information across English and Telugu editions.</p>

      <div class="highlights-box">
        <h2>Editorial independence</h2>
        <ul>
          <li><strong>Independent judgment:</strong> Coverage and story selection remain separate from commercial or personal pressure.</li>
          <li><strong>Source attribution:</strong> Every report identifies its primary source outlet, Government Order (GO), or statutory notice.</li>
          <li><strong>24&ndash;48h corrections:</strong> Validated factual updates are reflected transparently on published reports.</li>
        </ul>
      </div>

      <h2>Accuracy &amp; verification</h2>
      <p>Accuracy comes before speed. Names, dates, figures, eligibility criteria and exam deadlines are verified against official documents and recognized outlets before publication.</p>
      <ul>
        <li>Prefer original documents, statutory portals (RBI, IMD, ISRO, TGPSC, APPSC, SSC) and primary reporting.</li>
        <li>Clearly distinguish confirmed information from developing updates.</li>
        <li>Exclude unverified social forwards, rumors and manipulated visuals.</li>
      </ul>

      <div style="background:var(--surface);padding:18px;border-radius:var(--radius-sm);margin:20px 0;">
        <p class="eyebrow-red">STRICT_FACTUAL Standard</p>
        <h2 style="margin-top:4px;">Fairness &amp; sensitive coverage</h2>
        <p style="margin-bottom:0;">Coverage involving accidents, disasters, court verdicts, health outbreaks, or loss of life carries zero sensationalism, zero hype emojis, zero engagement-bait comments, and automatic suppression of all advertising slots (<code>data-sensitive="true"</code>).</p>
      </div>

      <h2>AI &amp; digital tools</h2>
      <p>Digital tools may assist production, formatting and presentation, but never replace editorial accountability or verification. Cover visuals depict illustrative scenes or attributed editorial photography — never synthetic likenesses of real public figures.</p>

      <div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--line);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:var(--muted);">
        <span>ENROOTONE &middot; EDITORIAL POLICY</span>
        <span>Updated: December 2026</span>
      </div>
      <div class="social-follow" style="margin-top:16px;">
        <a class="btn-sharp btn-sharp-primary" href="${prefix}corrections.html">Read Corrections Policy</a>
      </div>
    </section>`;
  }

  if (pageKey === 'corrections') {
    return `<section class="prose-card">
      <p class="eyebrow-red">Editorial Accountability</p>
      <h1>When facts matter, accountability matters.</h1>
      <p>We verify key claims before publication and review reader-submitted corrections promptly within 24&ndash;48 hours.</p>

      <h2>How we verify</h2>
      <div class="trust-card-grid">
        ${infoCard('search', 'Source check', 'Evaluate primary outlet & statutory notice.')}
        ${infoCard('newspaper', 'Cross-check', 'Compare independent evidence & dates.')}
        ${infoCard('fileText', 'Context review', 'Verify figures, quotas & eligibility.')}
        ${infoCard('landmark', 'Editorial review', 'Apply STRICT_FACTUAL tone when needed.')}
      </div>

      <h2>Found an error?</h2>
      <p>Submit the article URL and supporting reference below. Direct email routing is optional — until configured, validated details are checked locally and can be sent via our official Facebook editorial desks.</p>
      <form class="trust-form" data-trust-form="1" data-subject="EnrootOne Correction Request" novalidate>
        <p class="eyebrow-red" style="margin:0;">Correction Request</p>
        <div class="trust-field">
          <label for="corr-url">Article URL *</label>
          <input id="corr-url" name="article_url" type="url" required placeholder="https://enrootone.podu.dev/in/...">
          <span class="field-error">Enter a valid URL starting with https://</span>
        </div>
        <div class="trust-field">
          <label for="corr-msg">Describe the issue &amp; supporting evidence *</label>
          <textarea id="corr-msg" name="issue" rows="4" required placeholder="Share the date, figure, or official source reference..."></textarea>
          <span class="field-error">Please describe what needs correction.</span>
        </div>
        <div class="trust-field">
          <label for="corr-email">Your email address *</label>
          <input id="corr-email" name="email" type="email" required placeholder="you@example.com">
          <span class="field-error">Enter a valid email address.</span>
        </div>
        <button type="submit" class="trust-submit">Validate &amp; Submit Review</button>
      </form>
      <div class="social-follow" style="margin-top:14px;">
        <a class="social-btn" href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">Message Telugu Desk</a>
        <a class="social-btn" href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">Message India Desk</a>
      </div>

      <h2>Correction archive</h2>
      <div style="background:var(--surface);border-radius:var(--radius-sm);padding:16px;">
        <p style="margin:0;font-weight:700;font-size:13.5px;">Published correction records</p>
        <p style="margin:4px 0 0;font-size:12.5px;color:var(--muted);">No substantive factual retractions logged yet. Future material updates will appear here with the article link, change summary and IST date.</p>
      </div>
    </section>`;
  }

  if (pageKey === 'contact') {
    return `<section class="prose-card">
      <p class="eyebrow-red">Contact</p>
      <h1>The right conversation starts here.</h1>
      <p>Reach the EnrootOne editorial desks for story tips, factual corrections, source attribution, or privacy inquiries.</p>

      <h2>Get in touch</h2>
      <div style="border:1px solid var(--line);border-radius:var(--radius-md);overflow:hidden;margin:14px 0 24px;">
        <div style="padding:16px;border-bottom:1px solid var(--line);">
          <strong style="display:flex;align-items:center;gap:8px;">${iconSvg('newspaper', 17)} Telugu News Desk (TS &amp; AP)</strong>
          <p style="margin:4px 0 8px;font-size:12.5px;color:var(--muted);">Regional reporting, schemes, jobs and Telugu corrections.</p>
          <a href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">EnrootOne.Telugu.News on Facebook &rarr;</a>
        </div>
        <div style="padding:16px;border-bottom:1px solid var(--line);">
          <strong style="display:flex;align-items:center;gap:8px;">${iconSvg('globe', 17)} India News Desk (National English)</strong>
          <p style="margin:4px 0 8px;font-size:12.5px;color:var(--muted);">National policy, economy, railways and English enquiries.</p>
          <a href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">EnrootOne Indian News on Facebook &rarr;</a>
        </div>
        <div style="padding:16px;">
          <strong style="display:flex;align-items:center;gap:8px;">${iconSvg('fileText', 17)} Corrections &amp; Grievance Window</strong>
          <p style="margin:4px 0 0;font-size:12.5px;color:var(--muted);">Validated correction and attribution notices are reviewed within 24&ndash;48 hours.</p>
        </div>
      </div>

      <h2>Send a message</h2>
      <form class="trust-form" data-trust-form="1" data-subject="EnrootOne Reader Enquiry" novalidate>
        <div class="trust-field">
          <label for="cnt-name">Full name *</label>
          <input id="cnt-name" name="name" type="text" required placeholder="Your name">
          <span class="field-error">Please enter your name.</span>
        </div>
        <div class="trust-field">
          <label for="cnt-email">Email address *</label>
          <input id="cnt-email" name="email" type="email" required placeholder="you@example.com">
          <span class="field-error">Enter a valid email address.</span>
        </div>
        <div class="trust-field">
          <label for="cnt-type">Enquiry type *</label>
          <select id="cnt-type" name="enquiry_type" required>
            <option value="">Select an enquiry type</option>
            <option>Editorial enquiry</option>
            <option>Correction request</option>
            <option>Website feedback</option>
            <option>Privacy / Data request</option>
          </select>
          <span class="field-error">Please choose an enquiry type.</span>
        </div>
        <div class="trust-field">
          <label for="cnt-msg">Message *</label>
          <textarea id="cnt-msg" name="message" rows="4" required placeholder="Write your message..."></textarea>
          <span class="field-error">Please enter your message.</span>
        </div>
        <button type="submit" class="trust-submit">Send Message</button>
      </form>
      <p style="font-size:12px;color:var(--muted);margin-top:10px;">Tip: for fastest response right now, message either verified Facebook Page desk linked above.</p>
    </section>`;
  }

  if (pageKey === 'privacy') {
    return `<section class="prose-card">
      <p class="eyebrow-red">Privacy &amp; Data</p>
      <h1>Your information. Your choices.</h1>
      <p>How EnrootOne (Meta App ID <code>2568851133608699</code>) handles platform permissions, analytics and reader privacy on <code>enrootone.podu.dev</code>.</p>
      <div style="background:var(--surface);padding:14px 16px;border-radius:var(--radius-sm);margin:14px 0 20px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:var(--muted);">
        <strong style="color:var(--ink);">Privacy Policy</strong>
        <span>Updated: December 23, 2026</span>
      </div>

      <h2>Your privacy at a glance</h2>
      <div class="trust-card-grid">
        ${infoCard('fileText', 'No Data Sales', 'Zero selling or trading of visitor data.')}
        ${infoCard('globe', 'Scoped APIs', 'Own managed Pages & IG only.')}
        ${infoCard('bookmark', 'Local Storage', 'Theme & saved stories stay on device.')}
        ${infoCard('landmark', 'Ad Safety', 'Ads suppressed on sensitive reports.')}
      </div>

      <h2>Full policy</h2>
      ${accordion('Information we access', 'Meta publishing permissions & basic insights.', '<p>EnrootOne accesses Page metadata, publishing scopes (<code>pages_manage_posts</code>, <code>instagram_content_publish</code>), and aggregated insights (<code>read_insights</code>, <code>pages_read_engagement</code>, <code>instagram_manage_insights</code>) strictly for our own managed properties.</p>')}
      ${accordion('Personal data & visitor storage', 'What stays in your browser.', '<p>EnrootOne does not collect, sell, rent, or store third-party visitor profiles in external databases. Theme preferences, bookmarks, and feedback choices remain strictly inside your browser <code>localStorage</code>.</p>')}
      ${accordion('Cookies, analytics & advertising', 'GA4 & AdSense disclosures.', '<p>Website pages may use aggregated, non-personal analytics (Google Analytics 4) to measure readership trends. Non-sensitive articles may display Google AdSense placements; <code>STRICT_FACTUAL</code> reports automatically suppress all ad scripts and slots.</p>')}
      ${accordion('Data retention & deletion', 'Revoke permissions or request removal.', '<p>Access tokens and operational logs are kept exclusively in private repository secrets. Review our <a href="./data-deletion.html">Data Deletion Instructions</a> to revoke app permissions anytime.</p>')}
      ${accordion('Contact & governance', 'Reach the Page administrator.', '<p>For privacy inquiries regarding Meta App ID <code>2568851133608699</code>, message <a href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">EnrootOne.Telugu.News</a> or <a href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">EnrootOne Indian News</a>.</p>')}
    </section>`;
  }

  if (pageKey === 'terms') {
    return `<section class="prose-card">
      <p class="eyebrow-red">Terms of Use</p>
      <h1>A clear understanding of how this site works.</h1>
      <p>Guidelines for reading and sharing reports published on <code>enrootone.podu.dev</code>.</p>
      <div style="background:var(--surface);padding:14px 16px;border-radius:var(--radius-sm);margin:14px 0 20px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:var(--muted);">
        <strong style="color:var(--ink);">Terms &amp; Conditions</strong>
        <span>EnrootOne Media &middot; 2026</span>
      </div>

      <h2>Key points</h2>
      <div class="trust-card-grid">
        ${infoCard('fileText', 'Informational use', 'General civic & exam awareness.')}
        ${infoCard('landmark', 'Verify officially', 'Confirm final filings on govt portals.')}
        ${infoCard('newspaper', 'Attribution', 'Original summaries citing sources.')}
        ${infoCard('external', 'External links', 'Third-party sites set own policies.')}
      </div>

      <h2>Full terms</h2>
      ${accordion('Informational purpose', 'News, schemes & job alerts.', '<p>Articles, scheme summaries, exam calendars, and civic updates published on EnrootOne are intended for general public awareness. Always verify final legal, financial, recruitment, or compliance decisions on the official government portal or circular.</p>')}
      ${accordion('Original summaries & attribution', 'Ownership and trademarks.', '<p>EnrootOne publishes original Telugu and English summaries with primary source attribution. Third-party trademarks, agency names and organization logos belong to their respective owners.</p>')}
      ${accordion('Embedded media & external links', 'YouTube Shorts & Instagram Reels.', '<p>Pages may feature embedded YouTube Shorts, Instagram Reels, or external source citations. EnrootOne is not responsible for the uptime, availability, or policies of external websites.</p>')}
      ${accordion('Updates & takedown notices', 'How to reach the desk.', '<p>These terms may be revised periodically as the publication expands. For attribution notices or takedown requests, visit our <a href="./contact.html">Contact &amp; Corrections page</a>.</p>')}
    </section>`;
  }

  return `<section class="prose-card">
    <p class="eyebrow-red">Data Governance</p>
    <h1>User Data Deletion Instructions</h1>
    <p>EnrootOne (Meta App ID <code>2568851133608699</code>) operates strictly as an internal publishing and analytics tool for our own managed Pages. We do not store personal third-party visitor data.</p>
    <div class="highlights-box">
      <h2>Quick steps</h2>
      <ul>
        <li>Open Facebook <strong>Settings &amp; Privacy &rarr; Settings</strong>.</li>
        <li>Navigate to <strong>Security and Login &rarr; Business Integrations</strong>.</li>
        <li>Locate <strong>EnrootOne</strong> and select <strong>Remove</strong> to revoke access immediately.</li>
      </ul>
    </div>
    <h2>Direct deletion confirmation</h2>
    <p>To confirm removal of any cached Page IDs or diagnostic logs, message <a href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">EnrootOne.Telugu.News</a> or <a href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">EnrootOne Indian News</a>. Requests are completed within <strong>48 hours</strong>.</p>
  </section>`;
}

const META = {
  about: ['about.html', 'About Us — EnrootOne Newsroom', 'Learn about EnrootOne — independent bilingual digital newsroom covering Telangana, Andhra Pradesh and India.'],
  policy: ['editorial-policy.html', 'Editorial & Fact-Check Policy — EnrootOne', 'EnrootOne verification standards, source attribution rules, sensitive news guardrails and corrections policy.'],
  corrections: ['corrections.html', 'Corrections & Fact-Checking — EnrootOne', 'How EnrootOne verifies claims and handles reader-submitted correction requests.'],
  contact: ['contact.html', 'Contact & Corrections — EnrootOne', 'Contact the EnrootOne Telugu or India editorial desk for tips, corrections or inquiries.'],
  privacy: ['privacy.html', 'Privacy Policy — EnrootOne', 'Privacy policy detailing Meta Platform API usage, analytics and ad safety practices.'],
  terms: ['terms.html', 'Terms of Use — EnrootOne', 'Terms of use, informational disclaimer and attribution guidelines for EnrootOne readers.'],
  'data-deletion': ['data-deletion.html', 'User Data Deletion Instructions — EnrootOne', 'Instructions to revoke app permissions and request integration data removal.']
};

export function renderTrustPageHtml({
  pageKey,
  siteOrigin,
  prefix = './',
  buildVersion = '1',
  ga4Id = '',
  gscToken = ''
}) {
  const [file, title, description] = META[pageKey] || META.about;
  const mainHtml = `<div class="trust-single-col">${renderNav(pageKey, prefix)}${pageContent(pageKey, prefix)}</div>`;
  return renderHtmlShell({
    lang: 'en',
    title,
    description,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, file),
    prefix,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: pageKey },
    mainHtml
  });
}
