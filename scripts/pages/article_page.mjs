import {
  channelPathSegment,
  escapeHtml,
  estimateReadingMinutes,
  extractInstagramReelEmbedUrl,
  filterHighlightItems,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl
} from './utils.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderAdSlotHtml,
  renderCardPrimaryPill,
  renderRecommendationsHtml,
  renderThumbnailMarkup
} from './components.mjs';

export function renderArticlePageHtml({
  article,
  relatedArticles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const canonicalUrl = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(article));
  const isIndia = article.channelId === 'india';
  const allowAds = Boolean(adsenseClient) && article.adSenseAllowed !== false && !article.isSensitive;
  const dateText = formatReadableIstDate(article.publishedAt, article.lang);
  const readMins = estimateReadingMinutes(article);
  const deskName = isIndia ? 'EnrootOne India Desk' : 'EnrootOne Telugu Desk';
  const waShareHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${article.headline}\n${canonicalUrl}`)}`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org', '@type': 'NewsArticle',
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      headline: article.headline,
      description: article.metaDescription || article.paragraphs?.[0] || article.headline,
      datePublished: article.publishedAt, dateModified: article.updatedAt || article.publishedAt,
      inLanguage: article.lang, articleSection: article.beat || 'News',
      author: { '@type': 'Organization', name: deskName },
      publisher: { '@type': 'Organization', name: 'EnrootOne' },
      ...(article.imageUrl ? { image: [resolveWebAssetUrl(article.imageUrl, { siteOrigin, absolute: true })] } : {})
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'EnrootOne', item: resolveCanonicalUrl(siteOrigin, '') },
        { '@type': 'ListItem', position: 2, name: isIndia ? 'India' : 'Telugu', item: resolveCanonicalUrl(siteOrigin, `${channelPathSegment(article.channelId)}/`) },
        { '@type': 'ListItem', position: 3, name: article.headline, item: canonicalUrl }
      ]
    }
  ];
  if (Array.isArray(article.faqs) && article.faqs.length) {
    jsonLdBlocks.push({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: article.faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
    });
  }

  const igEmbedUrl = !article.youtubeId ? extractInstagramReelEmbedUrl(article.instagramUrl) : '';
  const reelButtonsHtml = article.mode === 'video' && !article.youtubeId && (article.instagramUrl || article.facebookUrl)
    ? `<section class="reel-callout" aria-label="${article.lang === 'te' ? 'వీడియో రీల్' : 'Video Reel'}">
        <div class="reel-callout-head"><span class="badge video">REEL</span><span>${article.lang === 'te' ? 'అధికారిక వీడియో రీల్ ఇక్కడ చూడండి' : 'Watch on Instagram &amp; Facebook Reels'}</span></div>
        <div class="reel-callout-actions">
          ${igEmbedUrl ? `<button type="button" class="reel-play-btn" id="play-ig-reel-btn" data-embed="${escapeHtml(igEmbedUrl)}" aria-expanded="false">&#9654; ${article.lang === 'te' ? 'వీడియో ఇక్కడే చూడండి' : 'Play Video Clip'}</button>` : ''}
          ${article.instagramUrl ? `<a class="social-btn" href="${escapeHtml(article.instagramUrl)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'Instagram రీల్' : 'Watch on Instagram Reels'} &rarr;</a>` : ''}
          ${article.facebookUrl ? `<a class="social-btn" href="${escapeHtml(article.facebookUrl)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'Facebook రీల్' : 'Watch on Facebook Reels'} &rarr;</a>` : ''}
        </div>
        ${igEmbedUrl ? '<div id="inline-reel-stage" class="reel-stage-wrap" hidden></div>' : ''}
      </section>`
    : '';

  const heroOrVideoHtml = article.youtubeId
    ? `<div class="video-stage"><div id="video-loader" class="video-loader" role="status"><div class="spinner-ring" aria-hidden="true"></div><span id="video-loader-text">${article.lang === 'te' ? 'వీడియో ప్లేయర్ లోడ్ అవుతోంది…' : 'Loading YouTube Shorts player…'}</span></div><iframe id="article-video-frame" src="https://www.youtube-nocookie.com/embed/${escapeHtml(article.youtubeId)}?rel=0" title="${escapeHtml(article.headline)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
    : `${article.imageUrl ? `<figure class="article-hero">${renderThumbnailMarkup(article, true, { prefix })}</figure>` : ''}${reelButtonsHtml}`;

  const cleanHighlights = filterHighlightItems(article.highlights);
  const highlightsHtml = cleanHighlights.length
    ? `<section class="highlights-box" aria-label="Key Highlights"><h2>${article.lang === 'te' ? 'ముఖ్యాంశాలు' : 'Key Highlights'}</h2><ul>${cleanHighlights.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul></section>`
    : '';

  const faqsHtml = Array.isArray(article.faqs) && article.faqs.length
    ? `<section class="faq-box" aria-label="Frequently Asked Questions"><h2>${article.lang === 'te' ? 'తరచుగా అడిగే ప్రశ్నలు' : 'Quick Questions &amp; Answers'}</h2><div class="faq-accordion-list">${article.faqs.map((f, idx) => `<details class="faq-accordion"${idx === 0 ? ' open' : ''}><summary>${escapeHtml(f.q)}</summary><div class="faq-answer"><p>${escapeHtml(f.a)}</p></div></details>`).join('')}</div></section>`
    : '';

  const midParaIdx = Math.max(1, Math.floor((article.paragraphs?.length || 0) / 2));
  const proseParts = (article.paragraphs || []).map((p, idx) => idx + 1 === midParaIdx ? `<p>${escapeHtml(p)}</p>\n${renderAdSlotHtml(adsenseClient, allowAds, 'mid-article')}` : `<p>${escapeHtml(p)}</p>`);

  const mainHtml = `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="${prefix}">Latest</a><span aria-hidden="true">&rsaquo;</span><a href="${prefix}${channelPathSegment(article.channelId)}/">${isIndia ? 'India' : 'తెలుగు'}</a>${article.beat ? `<span aria-hidden="true">&rsaquo;</span><span>${escapeHtml(article.beat)}</span>` : ''}</nav>
  <div class="article-wrap article-grid-3">
    <aside class="article-share-rail" aria-label="Reading tools">
      <div class="share-rail-item"><span class="share-rail-label">${readMins} MIN</span><span class="share-rail-sub">Read</span></div>
      <a class="share-rail-btn" href="${escapeHtml(waShareHref)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <button type="button" class="share-rail-btn" data-copy-trigger="1">${article.lang === 'te' ? 'లింక్ కాపీ' : 'Copy Link'}</button>
    </aside>
    <article class="article-main" data-sensitive="${article.isSensitive ? 'true' : 'false'}">
      <div class="meta-row">${renderCardPrimaryPill(article)}${article.beat ? `<span class="meta-topic">${escapeHtml(article.beat)}</span>` : ''}<span class="meta-sep">&middot;</span><span>${readMins} min read</span></div>
      <h1 class="article-headline">${escapeHtml(article.headline)}</h1>
      ${article.metaDescription ? `<p class="article-dek">${escapeHtml(article.metaDescription)}</p>` : ''}
      <div class="byline-bar"><span>By <strong>${escapeHtml(deskName)}</strong> &middot; ${escapeHtml(article.locationDisplay || '')}</span><time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(dateText)}</time></div>
      <div class="share-strip mobile-only-share" aria-label="Share this story">
        <a class="share-btn" href="${escapeHtml(waShareHref)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'WhatsApp షేర్' : 'WhatsApp'}</a>
        <button type="button" class="share-btn" id="copy-story-link">${article.lang === 'te' ? 'లింక్ కాపీ' : 'Copy Link'}</button>
      </div>
      ${renderAdSlotHtml(adsenseClient, allowAds, 'top-article')}
      ${heroOrVideoHtml}
      <div class="article-prose">${proseParts.join('\n')}</div>
      ${highlightsHtml}
      ${faqsHtml}
      ${renderAdSlotHtml(adsenseClient, allowAds, 'bottom-article')}
      <div class="article-attribution">
        <div><strong>Source:</strong> ${escapeHtml(article.publisher || deskName)}${article.imageCredit ? ` &middot; Visual: ${escapeHtml(article.imageCredit)}` : ''}${article.sourceUrl ? ` &middot; <a href="${escapeHtml(article.sourceUrl)}" target="_blank" rel="nofollow noopener noreferrer">Reference link</a>` : ''}</div>
        <div class="social-follow">
          ${article.instagramUrl ? `<a class="social-btn" href="${escapeHtml(article.instagramUrl)}" target="_blank" rel="noopener">Instagram</a>` : ''}
          ${article.facebookUrl ? `<a class="social-btn" href="${escapeHtml(article.facebookUrl)}" target="_blank" rel="noopener">Facebook</a>` : ''}
          ${article.youtubeId ? `<a class="social-btn" href="https://www.youtube.com/shorts/${escapeHtml(article.youtubeId)}" target="_blank" rel="noopener">YouTube Shorts</a>` : ''}
        </div>
      </div>
      ${renderRecommendationsHtml({ items: relatedArticles.slice(0, 4), prefix, heading: article.lang === 'te' ? 'తదుపరి చదవండి' : 'Recommended Next Reads', sublabel: 'Keep Reading' })}
    </article>
    <aside class="sidebar-card" aria-label="Related Stories">
      <h2>${article.lang === 'te' ? 'మరిన్ని వార్తలు' : 'Related Coverage'}</h2>
      <div class="related-list">${relatedArticles.length ? relatedArticles.map(r => `<a class="related-item" lang="${escapeHtml(r.lang || 'en')}" href="${prefix}${resolveArticleRelPath(r)}"><div class="meta-row"><span>${escapeHtml(r.beat || '')}</span></div><h3>${escapeHtml(r.headline)}</h3></a>`).join('\n') : `<p style="font-size:13px;color:var(--muted);margin:0;">Browse all reports in <a href="${prefix}${channelPathSegment(article.channelId)}/">${isIndia ? 'India' : 'Telugu'}</a>.</p>`}</div>
    </aside>
  </div>
  <script>(function(){
    var btns=document.querySelectorAll('#copy-story-link,[data-copy-trigger]');
    function done(b,o){b.textContent='Copied!';if(window.showEnrootToast)window.showEnrootToast('Story link copied');setTimeout(function(){b.textContent=o;},1800);}
    for(var i=0;i<btns.length;i++){(function(b){var o=b.textContent;b.addEventListener('click',function(){var u=window.location.href;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(function(){done(b,o);});}});})(btns[i]);}
    var pb=document.getElementById('play-ig-reel-btn'),st=document.getElementById('inline-reel-stage');
    if(pb&&st){pb.addEventListener('click',function(){var src=pb.getAttribute('data-embed');if(!src)return;var open=!st.hasAttribute('hidden');if(open){st.setAttribute('hidden','');pb.setAttribute('aria-expanded','false');pb.innerHTML='&#9654; ${article.lang === 'te' ? 'వీడియో ఇక్కడే చూడండి' : 'Play Video Clip'}';return;}st.removeAttribute('hidden');pb.setAttribute('aria-expanded','true');pb.textContent='${article.lang === 'te' ? 'వీడియో దాచు' : 'Hide Video Player'}';if(!st.querySelector('iframe')){st.innerHTML='<div class="video-stage"><div class="video-loader" role="status"><div class="spinner-ring" aria-hidden="true"></div><span>Loading Reel player…</span></div><iframe src="'+src.replace(/"/g,'&quot;')+'" title="${escapeHtml(String(article.headline || '').replace(/[\r\n]+/g, ' ').replace(/\\/g, ' ')).replace(/'/g, '')}" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>';var fr=st.querySelector('iframe'),ld=st.querySelector('.video-loader');if(fr){fr.addEventListener('load',function(){if(typeof navigator!=='undefined'&&navigator.onLine===false)return;fr.classList.add('is-loaded');if(ld)ld.setAttribute('hidden','');});}}});}
  })();</script>`;

  return renderHtmlShell({
    lang: article.lang,
    title: `${article.seoTitle || article.headline} — EnrootOne`,
    description: article.metaDescription || article.paragraphs?.[0] || article.headline,
    canonicalUrl,
    ogType: 'article',
    ogImage: resolveWebAssetUrl(article.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale: isIndia ? 'en_IN' : 'te_IN',
    prefix,
    buildVersion,
    jsonLdBlocks,
    adsenseClient,
    allowAds,
    ga4Id,
    gscToken,
    includeReadProgress: true,
    headerProps: { activeNav: isIndia ? 'in' : 'te' },
    mainHtml
  });
}
