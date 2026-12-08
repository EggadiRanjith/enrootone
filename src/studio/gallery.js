(() => {
  const ENGINE = window.PRESSROOM_ENGINE;
  const registry = window.PRESSROOM_TEMPLATES || [];
  const postures = window.PRESSROOM_POSTURES || [];

  const gridEl = document.getElementById('template-grid');
  const filtersEl = document.getElementById('filters');
  const visibleCountEl = document.getElementById('visible-count');
  const studioEl = document.getElementById('carousel-studio');
  const previewModesEl = document.getElementById('preview-modes');

  const FAMILY_META = {
    'full-photo-cover': { label: 'Full Photo Cover', description: 'Hero image with bottom headline', mode: 'PHOTO-LED' },
    'photo-above-panel': { label: 'Photo + Panel', description: 'Image-led story with clean reading panel', mode: 'PHOTO-LED' },
    'dark-masthead-photo': { label: 'Dark Masthead', description: 'Premium dispatch with newsroom masthead', mode: 'FEATURE' },
    'type-first-image-below': { label: 'Typography First', description: 'Headline-led reading experience', mode: 'TEXT-LED' },
    'ticker-band': { label: 'Breaking Ticker', description: 'Fast alert and live update treatment', mode: 'ALERT' },
    'side-accent-report': { label: 'Side Accent Report', description: 'Investigative report with editorial rail', mode: 'REPORT' },
    'split-photo-left': { label: 'Split Photo Left', description: 'Portrait-led profile composition', mode: 'PROFILE' },
    'public-service-card': { label: 'Public Service', description: 'Practical information card', mode: 'SERVICE' },
    'data-explainer-blocks': { label: 'Data & Explainer', description: 'Numbers, context, and explanation', mode: 'DATA' },
    'framed-photo-panel': { label: 'Framed Photo', description: 'Culture and heritage feature frame', mode: 'CULTURE' },
    'sports-score-cover': { label: 'Sports Score', description: 'Score-first matchday cover', mode: 'SPORTS' }
  };

  const PREVIEW_SETS = {
    telugu: {
      label: 'Telugu',
      data: {
        kicker: 'తెలంగాణ',
        headline: 'గ్రామీణ ఆవిష్కరణలకు కొత్త అవకాశాలు',
        summary: 'తెలంగాణలో గ్రామీణ యువత, మహిళలు మరియు స్థానిక సంస్థలకు కొత్త ఆవిష్కరణ కేంద్రాల ద్వారా శిక్షణ, నిధులు, మార్కెట్ అవకాశాలు అందించేందుకు ప్రభుత్వం చర్యలు ప్రారంభించింది.',
        source: 'ENROOTONE TELUGU',
        meta: '8 Dec, 8:00 PM · TELANGANA',
        statValue: '74%',
        statLabel: 'REGIONAL REACH',
        slides: [
          { type: 'point', title: 'కీలక అంశం', body: 'జిల్లాల వారీగా ఏర్పాటు చేసే ఆవిష్కరణ కేంద్రాలు స్థానిక సమస్యలకు స్థానిక పరిష్కారాలను అభివృద్ధి చేయడానికి విద్యార్థులు, మహిళలు, రైతులు మరియు చిన్న సంస్థలకు అవసరమైన మార్గదర్శకత్వాన్ని అందిస్తాయి.', textOnly: true },
          { type: 'quote', title: 'ప్రత్యక్ష వ్యాఖ్య', body: '“ప్రతి జిల్లాలోని ప్రతిభకు సరైన వేదిక, శిక్షణ, మార్కెట్ అనుసంధానం అందించడమే లక్ష్యం.”', caption: 'REGIONAL INNOVATION DESK', textOnly: true },
          { type: 'stat', title: 'సంఖ్యల్లో', metric: '74%', body: 'మొదటి దశలో ఎంపికైన కేంద్రాలు ఇప్పటికే శిక్షణ కార్యక్రమాలు మరియు భాగస్వామ్య సంస్థలతో అనుసంధానమయ్యాయి.', textOnly: true },
          { type: 'full-story', title: 'పూర్తి కథనం', body: 'ఈ కార్యక్రమం ద్వారా స్థానిక ఆలోచనలకు సాంకేతిక సహాయం, ప్రాజెక్టు రూపకల్పన, నిధుల మార్గదర్శకత్వం, ప్రభుత్వ విభాగాలతో అనుసంధానం అందించనున్నారు.', caption: 'Credits · Source: ENROOTONE TELUGU', textOnly: true }
        ]
      }
    },
    india: {
      label: 'India',
      data: {
        kicker: 'INDIA',
        headline: 'New public infrastructure plan moves into execution',
        summary: 'The national programme connects state agencies, transport corridors and public services through a phased implementation plan with published milestones and quarterly reviews.',
        source: 'ENROOTONE INDIA',
        meta: '8 Dec, 8:00 PM · INDIA',
        statValue: '42%',
        statLabel: 'PHASE ONE',
        slides: [
          { type: 'point', title: 'Why It Matters', body: 'The first phase brings together state agencies, transport authorities and local service teams so that implementation can be measured against clear milestones instead of disconnected announcements.', textOnly: true },
          { type: 'stat', title: 'By The Numbers', metric: '42%', body: 'Phase-one districts have completed the initial readiness review and moved into public reporting.', textOnly: true },
          { type: 'full-story', title: 'Full Context', body: 'Officials will publish progress updates each quarter, including delivery timelines, agency responsibilities and the next set of infrastructure decisions.', caption: 'Credits · Source: ENROOTONE INDIA', textOnly: true }
        ]
      }
    },
    usa: {
      label: 'USA',
      data: {
        kicker: 'USA',
        headline: 'Cities test a new model for faster public response',
        summary: 'A group of US cities is combining real-time service data with local response teams to improve public communication, reduce delays, and measure outcomes block by block.',
        source: 'ENROOTONE USA',
        meta: '8 Dec, 8:00 PM · USA',
        statValue: '12',
        statLabel: 'CITIES TESTING',
        slides: [
          { type: 'point', title: 'The Update', body: 'The pilot links city departments with neighbourhood response teams, giving residents a clearer view of what has been reported, who owns the next action, and when the next update is expected.', textOnly: true },
          { type: 'quote', title: 'The Signal', body: '“Public trust improves when people can see both the decision and the follow-through.”', caption: 'CITY SERVICES REVIEW', textOnly: true },
          { type: 'full-story', title: 'Full Story', body: 'The programme will be evaluated through response times, resident feedback and the consistency of public updates before wider adoption is considered.', caption: 'Credits · Source: ENROOTONE USA', textOnly: true }
        ]
      }
    },
    world: {
      label: 'World',
      data: {
        kicker: 'WORLD',
        headline: 'Global partners agree on a practical next step',
        summary: 'Delegates from several regions have agreed on a shared implementation framework, moving the discussion from broad commitments toward measurable deadlines and public reporting.',
        source: 'ENROOTONE WORLD',
        meta: '8 Dec, 8:00 PM · WORLD',
        statValue: '18',
        statLabel: 'PARTNERS',
        slides: [
          { type: 'point', title: 'The Decision', body: 'The framework sets out shared reporting standards, responsibilities for participating institutions, and a timetable for reviewing progress as the next stage begins.', textOnly: true },
          { type: 'stat', title: 'At A Glance', metric: '18', body: 'Partners have joined the first reporting cycle, with a wider review scheduled after the opening implementation period.', textOnly: true },
          { type: 'full-story', title: 'Full Story', body: 'The agreement will be tested through public milestones and independent progress reviews before the framework is expanded to additional participants.', caption: 'Credits · Source: ENROOTONE WORLD', textOnly: true }
        ]
      }
    }
  };

  const familyHeaders = new Map();
  let activePreview = 'telugu';

  let activeFilter = 'all';
  let renderGeneration = 0;
  let observer = null;
  const cardRegistry = [];

  const carousel = ENGINE.createCarouselController({
    studioEl,
    titleEl: document.getElementById('studio-title'),
    metaEl: document.getElementById('studio-meta'),
    statusEl: document.getElementById('studio-status'),
    trackEl: document.getElementById('slides-track'),
    editorsEl: document.getElementById('slide-editors'),
    onClose: () => {
      gridEl.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
    }
  });

  function buildFilters() {
    if (!filtersEl) return;
    filtersEl.setAttribute('aria-label', 'Filter by layout family');
    filtersEl.innerHTML = postures.map(p => {
      const label = p.id === 'all' ? 'All Families' : p.label;
      return `<button type="button" class="filter ${p.id === activeFilter ? 'active' : ''}" data-filter="${p.id}">${label} <span>${p.count}</span></button>`;
    }).join('');

    filtersEl.querySelectorAll('.filter').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        filtersEl.querySelectorAll('.filter').forEach(b => b.classList.toggle('active', b === btn));
        applyVisibility();
      });
    });
  }

  function buildPreviewModes() {
    if (!previewModesEl) return;
    previewModesEl.innerHTML = Object.entries(PREVIEW_SETS).map(([id, preset]) =>
      `<button type="button" class="preview-mode ${id === activePreview ? 'active' : ''}" data-preview="${id}">${preset.label}</button>`
    ).join('');
    previewModesEl.querySelectorAll('[data-preview]').forEach(btn => {
      btn.addEventListener('click', async () => {
        activePreview = btn.dataset.preview;
        previewModesEl.querySelectorAll('[data-preview]').forEach(item => item.classList.toggle('active', item === btn));
        carousel.setData(PREVIEW_SETS[activePreview].data, { render: true });
        await refreshGalleryCanvases();
      });
    });
  }

  function familyMeta(tpl) {
    return FAMILY_META[tpl.posture] || { label: tpl.postureLabel || 'Editorial Layout', description: 'Editorial story composition', mode: 'EDITORIAL' };
  }

  function paintCardIfVisible(entryData) {
    if (entryData.gen === renderGeneration || entryData.card.hidden) return;
    entryData.gen = renderGeneration;
    const data = carousel.getData();
    ENGINE.renderToCanvas(entryData.canvas, entryData.tpl, data, 0, 1 + data.slides.length, null);
  }

  function applyVisibility() {
    let count = 0;
    for (const item of cardRegistry) {
      const show = activeFilter === 'all' || item.tpl.posture === activeFilter;
      item.card.hidden = !show;
      if (show) {
        count += 1;
        // The gallery is small enough to render every visible preset up front.
        // This keeps full-page captures and fast scrolling from showing blank
        // canvas placeholders while still allowing the observer to guard any
        // future, larger registry.
        paintCardIfVisible(item);
        if (observer) {
          observer.unobserve(item.card);
          observer.observe(item.card);
        }
      }
    }
    for (const [family, header] of familyHeaders) {
      header.hidden = !cardRegistry.some(item => item.family === family && !item.card.hidden);
    }
    if (visibleCountEl) visibleCountEl.textContent = `${count} of ${registry.length}`;
  }

  async function buildGalleryCards() {
    const fragment = document.createDocumentFragment();
    gridEl.innerHTML = '';
    cardRegistry.length = 0;
    familyHeaders.clear();
    let previousFamily = '';

    for (const tpl of registry) {
      const family = tpl.posture;
      const meta = familyMeta(tpl);
      if (family !== previousFamily) {
        const familyHeader = document.createElement('div');
        familyHeader.className = 'template-family-heading';
        familyHeader.dataset.family = family;
        familyHeader.innerHTML = `<span>${meta.label}</span><small>${meta.description}</small>`;
        familyHeaders.set(family, familyHeader);
        fragment.append(familyHeader);
        previousFamily = family;
      }
      const card = document.createElement('article');
      card.className = 'template-card';
      card.dataset.id = tpl.id;
      card.dataset.posture = family;

      const canvas = document.createElement('canvas');
      canvas.className = 'template-thumb';
      canvas.width = 360;
      canvas.height = 640;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${tpl.number} ${tpl.name}`);

      const info = document.createElement('div');
      info.className = 'template-card-info';
      const title = document.createElement('strong');
      title.textContent = `${tpl.number} · ${tpl.name}`;
      const useEl = document.createElement('span');
      useEl.textContent = `Use for: ${tpl.useFor || tpl.postureLabel}`;
      const postureEl = document.createElement('small');
      postureEl.textContent = `${meta.label} · ${meta.mode}`;
      const tags = document.createElement('div');
      tags.className = 'template-tags';
      tags.innerHTML = `<span>${meta.mode}</span><span>${family === 'type-first-image-below' || family === 'side-accent-report' || family === 'public-service-card' || family === 'data-explainer-blocks' ? 'TEXT-FIRST' : 'IMAGE-LED'}</span>`;
      info.append(title, tags, useEl, postureEl);

      const foot = document.createElement('div');
      foot.className = 'template-card-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'mini-btn';
      openBtn.textContent = 'Carousel';
      openBtn.addEventListener('click', e => {
        e.stopPropagation();
        selectCard(tpl);
      });

      const soloLink = document.createElement('a');
      soloLink.className = 'solo-link';
      soloLink.href = `card.html?id=${encodeURIComponent(tpl.id)}`;
      soloLink.textContent = 'Single file ↗';
      soloLink.addEventListener('click', e => e.stopPropagation());

      foot.append(openBtn, soloLink);
      card.append(canvas, info, foot);
      card.addEventListener('click', () => selectCard(tpl));

      const item = { tpl, card, canvas, family, gen: 0 };
      cardRegistry.push(item);
      fragment.append(card);
    }

    gridEl.append(fragment);
  }

  async function refreshGalleryCanvases() {
    renderGeneration += 1;
    const data = carousel.getData();
    await ENGINE.loadImage(data.imageUrl);

    if ('IntersectionObserver' in window) {
      if (observer) observer.disconnect();
      const mapByCard = new Map(cardRegistry.map(item => [item.card, item]));
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const item = mapByCard.get(entry.target);
          if (item) paintCardIfVisible(item);
          observer.unobserve(entry.target);
        }
    }, { rootMargin: '4000px 0px' });
    }

    applyVisibility();
  }

  function selectCard(tpl) {
    gridEl.querySelectorAll('.template-card').forEach(c => {
      c.classList.toggle('selected', c.dataset.id === tpl.id);
    });
    const soloUrl = document.getElementById('open-solo-link');
    if (soloUrl) soloUrl.href = `card.html?id=${encodeURIComponent(tpl.id)}`;
    carousel.open(tpl);
  }

  function stepTemplate(delta) {
    const current = carousel.getCurrent();
    if (!registry.length || !current) return;
    const idx = registry.findIndex(p => p.id === current.id);
    if (idx < 0) return;
    const nextIdx = (idx + delta + registry.length) % registry.length;
    selectCard(registry[nextIdx]);
  }

  function bindStudioControls() {
    document.querySelectorAll('[data-add-slide]').forEach(btn => {
      btn.addEventListener('click', () => carousel.addSlide(btn.dataset.addSlide));
    });
    const prevBtn = document.getElementById('prev-template');
    if (prevBtn) prevBtn.addEventListener('click', () => stepTemplate(-1));
    const nextBtn = document.getElementById('next-template');
    if (nextBtn) nextBtn.addEventListener('click', () => stepTemplate(1));
    const dlAll = document.getElementById('download-all');
    if (dlAll) dlAll.addEventListener('click', () => carousel.downloadAll());
    const closeBtn = document.getElementById('close-studio');
    if (closeBtn) closeBtn.addEventListener('click', () => carousel.close());
  }

  window.ENROOTONE_SET_DATA = async nextInput => {
    carousel.setData(nextInput);
    await refreshGalleryCanvases();
  };
  window.TERVIQ_SET_DATA = window.ENROOTONE_SET_DATA;
  window.PRESSROOM_SET_DATA = window.ENROOTONE_SET_DATA;

  async function init() {
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('700 48px "Plus Jakarta Sans"'),
        document.fonts.load('700 48px "Newsreader"'),
        document.fonts.load('600 48px "Noto Sans Telugu"')
      ]);
    }
    buildFilters();
    buildPreviewModes();
    bindStudioControls();
    await buildGalleryCards();
    carousel.setData(PREVIEW_SETS[activePreview].data, { render: false });
    await refreshGalleryCanvases();
  }

  init();
})();
