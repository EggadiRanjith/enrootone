import {
  escapeHtml,
  estimateReadingMinutes,
  extractInstagramReelEmbedUrl,
  filterHighlightItems,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl,
  sanitizeSafeHref
} from './utils.mjs';
import { getEditionById } from './editions.mjs';
import { iconSvg, playIconSvg } from './icons.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderAdSlotHtml,
  renderCardPrimaryPill,
  renderRecommendationsHtml,
  renderThumbnailMarkup
} from './components.mjs';

export function renderArticlePageHtml({
  article,
  edition = null,
  relatedArticles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById(article.channelId);
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;
  const canonicalUrl = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(article));
  const allowAds = Boolean(adsenseClient) && article.adSenseAllowed !== false && !article.isSensitive;
  const dateText = formatReadableIstDate(article.publishedAt, article.lang || ed.lang);
  const readMins = estimateReadingMinutes(article);
  const waShareHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${article.headline}\n${canonicalUrl}`)}`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org', '@type': 'NewsArticle',
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      headline: article.headline,
      description: article.metaDescription || article.paragraphs?.[0] || article.headline,
      datePublished: article.publishedAt, dateModified: article.updatedAt || article.publishedAt,
      inLanguage: article.lang || ed.lang, articleSection: article.beat || 'News',
      author: { '@type': 'Organization', name: ed.deskName },
      publisher: { '@type': 'Organization', name: 'EnrootOne' },
      ...(article.imageUrl ? { image: [resolveWebAssetUrl(article.imageUrl, { siteOrigin, absolute: true })] } : {})
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'EnrootOne', item: resolveCanonicalUrl(siteOrigin, '') },
        { '@type': 'ListItem', position: 2, name: ed.shortLabel, item: resolveCanonicalUrl(siteOrigin, `${ed.route}/`) },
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

  const safeSourceUrl = sanitizeSafeHref(article.sourceUrl);
  const safeIgUrl = sanitizeSafeHref(article.instagramUrl);
  const safeFbUrl = sanitizeSafeHref(article.facebookUrl);
  const youtubeUrl = article.youtubeId
    ? `https://www.youtube.com/shorts/${encodeURIComponent(article.youtubeId)}`
    : '';
  const igEmbedUrl = !article.youtubeId ? extractInstagramReelEmbedUrl(safeIgUrl) : '';
  const isTePage = ed.lang === 'te';
  const brandText = isTePage ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne';
  const reelButtonsHtml = (youtubeUrl || (article.mode === 'video' && (safeIgUrl || safeFbUrl)))
    ? `<section class="reel-callout" aria-label="${escapeHtml(youtubeUrl ? labels.watchYt : labels.watchReelLabel)}">
        <div class="reel-callout-head"><span class="badge video">${youtubeUrl ? (isTePage ? 'షార్ట్స్' : 'SHORTS') : (isTePage ? 'రీల్' : 'REEL')}</span><span>${escapeHtml(youtubeUrl ? labels.watchYt : labels.watchReelLabel)}</span></div>
        <div class="reel-callout-actions">
          ${youtubeUrl ? `<a class="btn-sharp btn-sharp-primary" href="${escapeHtml(youtubeUrl)}" target="_blank" rel="noopener noreferrer">${playIconSvg(13)} ${escapeHtml(labels.watchYt)} &rarr;</a>` : ''}
          ${!youtubeUrl && igEmbedUrl ? `<button type="button" class="reel-play-btn" id="play-ig-reel-btn" data-embed="${escapeHtml(igEmbedUrl)}" aria-expanded="false">${playIconSvg(13)} ${escapeHtml(labels.playClip)}</button>` : ''}
          ${safeIgUrl ? `<a class="social-btn" href="${escapeHtml(safeIgUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.watchIg)} &rarr;</a>` : ''}
          ${safeFbUrl ? `<a class="social-btn" href="${escapeHtml(safeFbUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.watchFb)} &rarr;</a>` : ''}
        </div>
        ${!youtubeUrl && igEmbedUrl ? '<div id="inline-reel-stage" class="reel-stage-wrap" hidden></div>' : ''}
      </section>`
    : '';

  const heroOrVideoHtml = `${article.imageUrl ? `<figure class="article-hero">${renderThumbnailMarkup(article, true, { prefix })}</figure>${article.imageCredit ? `<div class="article-hero-caption"><span>${escapeHtml(article.imageCredit)}</span><span>${brandText}</span></div>` : ''}` : ''}${reelButtonsHtml}`;

  const cleanHighlights = filterHighlightItems(article.highlights);
  const highlightsHtml = cleanHighlights.length
    ? `<section class="highlights-box" aria-label="${escapeHtml(labels.keyHighlights)}"><h2>${escapeHtml(labels.keyHighlights)}</h2><ul>${cleanHighlights.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul></section>`
    : '';

  const faqsHtml = Array.isArray(article.faqs) && article.faqs.length
    ? `<section class="faq-box" aria-label="${escapeHtml(labels.faqs)}"><h2>${escapeHtml(labels.faqs)}</h2><div class="faq-accordion-list">${article.faqs.map((f, idx) => `<details class="faq-accordion"${idx === 0 ? ' open' : ''}><summary>${escapeHtml(f.q)}</summary><div class="faq-answer"><p>${escapeHtml(f.a)}</p></div></details>`).join('')}</div></section>`
    : '';

  const paras = Array.isArray(article.paragraphs) ? article.paragraphs : [];
  const midParaIdx = Math.max(1, Math.floor(paras.length / 2));
  const proseParts = paras.map((p, idx) => {
    let block = '';
    if (idx === 0 && ed.lang === 'en' && paras.length >= 2) block += `<h2>${escapeHtml(labels.whatHappened)}</h2>\n`;
    block += `<p>${escapeHtml(p)}</p>`;
    if (idx + 1 === midParaIdx) {
      if (ed.lang === 'en' && cleanHighlights.length) {
        block += `\n<div class="bigger-picture-box"><h3>${escapeHtml(labels.biggerPicture)}</h3><p>${escapeHtml(cleanHighlights[0])}</p></div>`;
      }
      block += `\n${renderAdSlotHtml(adsenseClient, allowAds, 'mid-article')}`;
    }
    return block;
  });

  const sourcesHtml = `<section style="margin-top:24px;">
    <h2 style="margin:0 0 4px;font-family:var(--display);font-size:18px;font-weight:800;">${escapeHtml(labels.sources)}</h2>
    <p style="margin:0 0 10px;font-size:12.5px;color:var(--muted);">${escapeHtml(labels.sourcesSub)}</p>
    <div class="sources-list">
      ${safeSourceUrl
        ? `<a class="source-row" href="${escapeHtml(safeSourceUrl)}" target="_blank" rel="nofollow noopener noreferrer">${iconSvg('landmark', 19)}<div style="flex:1;min-width:0;"><strong>${escapeHtml(article.publisher || ed.deskName)}</strong><span>${escapeHtml(labels.primarySourceRef)}</span></div>${iconSvg('external', 15)}</a>`
        : `<div class="source-row">${iconSvg('fileText', 19)}<div style="flex:1;min-width:0;"><strong>${escapeHtml(article.publisher || ed.deskName)}</strong><span>${escapeHtml(labels.verifiedDeskReport)}</span></div></div>`}
      ${youtubeUrl ? `<a class="source-row" href="${escapeHtml(youtubeUrl)}" target="_blank" rel="noopener noreferrer">${iconSvg('yt', 18)}<div style="flex:1;min-width:0;"><strong>${isTePage ? 'యూట్యూబ్ షార్ట్స్' : 'YouTube Shorts'}</strong><span>${escapeHtml(labels.origVideoOn)}</span></div>${iconSvg('external', 15)}</a>` : ''}
      ${safeIgUrl ? `<a class="source-row" href="${escapeHtml(safeIgUrl)}" target="_blank" rel="noopener">${iconSvg('ig', 18)}<div style="flex:1;min-width:0;"><strong>${isTePage ? 'ఇన్‌స్టాగ్రామ్' : 'Instagram'}</strong><span>${escapeHtml(labels.origPostOn)}</span></div>${iconSvg('external', 15)}</a>` : ''}
      ${safeFbUrl ? `<a class="source-row" href="${escapeHtml(safeFbUrl)}" target="_blank" rel="noopener">${iconSvg('fb', 18)}<div style="flex:1;min-width:0;"><strong>${isTePage ? 'ఫేస్‌బుక్' : 'Facebook'}</strong><span>${escapeHtml(labels.origPostOn)}</span></div>${iconSvg('external', 15)}</a>` : ''}
    </div>
  </section>`;

  const endBlockHtml = `<div class="article-end-block">
    <p class="article-end-label">${escapeHtml(labels.endOfArticle)}</p>
    <div class="article-end-card">
      <h2>${escapeHtml(labels.accuracyTitle)}</h2>
      <p>${escapeHtml(labels.accuracyDesc)}</p>
      <a class="report-corr-link" href="${prefix}corrections.html">${escapeHtml(labels.reportCorrection)} ${iconSvg('arrowUpRight', 14)}</a>
    </div>
    <div style="padding-top:16px;">
      <h2 style="margin:0 0 4px;font-family:var(--display);font-size:18px;font-weight:800;">${escapeHtml(labels.usefulTitle)}</h2>
      <p style="margin:0;font-size:13px;color:var(--muted);">${escapeHtml(labels.usefulDesc)}</p>
      <div class="feedback-row">
        <button type="button" class="feedback-btn" data-feedback-btn="yes">${iconSvg('thumbUp', 16)}<span>${escapeHtml(labels.yes)}</span></button>
        <button type="button" class="feedback-btn" data-feedback-btn="no">${iconSvg('thumbDown', 16)}<span>${escapeHtml(labels.no)}</span></button>
      </div>
    </div>
  </div>`;

  const mainHtml = `<div class="article-single-col">
    <nav class="breadcrumbs" aria-label="${isTePage ? 'మార్గదర్శి' : 'Breadcrumb'}"><a href="${prefix}">${brandText}</a><span aria-hidden="true">&rsaquo;</span><a href="${edBase}">${escapeHtml(ed.shortLabel)}</a>${article.beat ? `<span aria-hidden="true">&rsaquo;</span><span>${escapeHtml(article.beat)}</span>` : ''}</nav>
    <article class="article-main" data-sensitive="${article.isSensitive ? 'true' : 'false'}">
      <div class="meta-row">${renderCardPrimaryPill(article)}${article.beat ? `<span class="meta-topic">${escapeHtml(article.beat)}</span>` : ''}<span class="meta-sep">&middot;</span><span>${escapeHtml(labels.readTimeFmt.replace('{n}', String(readMins)))}</span></div>
      <h1 class="article-headline">${escapeHtml(article.headline)}</h1>
      ${article.metaDescription ? `<p class="article-dek">${escapeHtml(article.metaDescription)}</p>` : ''}
      <div class="byline-bar">
        <div><strong>${escapeHtml(ed.deskName)}</strong><time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(dateText)}</time></div>
        <div class="byline-actions">
          <a class="byline-icon-btn" href="${escapeHtml(waShareHref)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(labels.whatsapp)}" title="${escapeHtml(labels.whatsapp)}">${iconSvg('share', 16)}</a>
          <button type="button" class="byline-icon-btn" id="copy-story-link" data-copy-trigger="1" aria-label="${escapeHtml(labels.copyLink)}" title="${escapeHtml(labels.copyLink)}">${iconSvg('fileText', 16)}</button>
          <button type="button" class="byline-icon-btn" data-bookmark-id="${escapeHtml(article.id)}" data-bookmark-title="${escapeHtml(article.headline)}" data-bookmark-url="${escapeHtml(canonicalUrl)}" aria-label="${escapeHtml(labels.save)}" title="${escapeHtml(labels.save)}">${iconSvg('bookmark', 16)}</button>
        </div>
      </div>
      ${renderAdSlotHtml(adsenseClient, allowAds, 'top-article')}
      ${heroOrVideoHtml}
      <div class="article-prose">${proseParts.join('\n')}</div>
      ${highlightsHtml}
      ${faqsHtml}
      ${renderAdSlotHtml(adsenseClient, allowAds, 'bottom-article')}
      ${sourcesHtml}
      ${endBlockHtml}
      ${renderRecommendationsHtml({ items: relatedArticles.slice(0, 4), prefix, heading: labels.relatedStories, sublabel: labels.keepReading, readTimeFmt: labels.readTimeFmt })}
    </article>
  </div>
  <script>(function(){
    var tr=window.enrootTr||function(_,fb){return fb;};
    var btns=document.querySelectorAll('#copy-story-link,[data-copy-trigger]');
    function done(b,o){if(!b.classList.contains('byline-icon-btn'))b.textContent=tr('copiedBtn','Copied!');if(window.showEnrootToast)window.showEnrootToast(tr('linkCopied','Story link copied'),'success');if(!b.classList.contains('byline-icon-btn'))setTimeout(function(){b.textContent=o;},1800);}
    for(var i=0;i<btns.length;i++){(function(b){var o=b.textContent;b.addEventListener('click',function(){var u=window.location.href;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(function(){done(b,o);});}});})(btns[i]);}
    var pb=document.getElementById('play-ig-reel-btn'),st=document.getElementById('inline-reel-stage');
    if(pb&&st){pb.addEventListener('click',function(){var src=pb.getAttribute('data-embed');if(!src)return;var open=!st.hasAttribute('hidden');if(open){st.setAttribute('hidden','');pb.setAttribute('aria-expanded','false');pb.innerHTML='${playIconSvg(13).replace(/'/g, "\\'")} ${escapeHtml(labels.playClip)}';return;}st.removeAttribute('hidden');pb.setAttribute('aria-expanded','true');pb.textContent='${escapeHtml(labels.hideClip)}';if(!st.querySelector('iframe')){st.innerHTML='<div class="video-stage"><div class="video-loader" role="status"><div class="spinner-ring" aria-hidden="true"></div><span>${escapeHtml(labels.loadingPlayer)}</span></div><iframe src="'+src.replace(/"/g,'&quot;')+'" title="${escapeHtml(String(article.headline || '').replace(/[\r\n]+/g, ' ').replace(/\\/g, ' ')).replace(/'/g, '')}" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>';var fr=st.querySelector('iframe'),ld=st.querySelector('.video-loader');if(fr){fr.addEventListener('load',function(){if(typeof navigator!=='undefined'&&navigator.onLine===false)return;fr.classList.add('is-loaded');if(ld)ld.setAttribute('hidden','');});}}});}
  })();</script>`;

  return renderHtmlShell({
    lang: article.lang || ed.lang,
    title: `${article.seoTitle || article.headline} — ${brandText}`,
    description: article.metaDescription || article.paragraphs?.[0] || article.headline,
    canonicalUrl,
    ogType: 'article',
    ogImage: resolveWebAssetUrl(article.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks,
    adsenseClient,
    allowAds,
    ga4Id,
    gscToken,
    includeReadProgress: true,
    headerProps: { activeNav: ed.id, edition: ed, editionPrefix: edBase },
    mainHtml,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(mainHtml)
  });
}
