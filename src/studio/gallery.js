(() => {
  const ENGINE = window.PRESSROOM_ENGINE;
  const registry = window.PRESSROOM_TEMPLATES || [];
  const postures = window.PRESSROOM_POSTURES || [];

  const gridEl = document.getElementById('template-grid');
  const filtersEl = document.getElementById('filters');
  const visibleCountEl = document.getElementById('visible-count');
  const studioEl = document.getElementById('carousel-studio');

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
    filtersEl.innerHTML = postures.map(p =>
      `<button type="button" class="filter ${p.id === activeFilter ? 'active' : ''}" data-filter="${p.id}">${p.label} <span>${p.count}</span></button>`
    ).join('');

    filtersEl.querySelectorAll('.filter').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        filtersEl.querySelectorAll('.filter').forEach(b => b.classList.toggle('active', b === btn));
        applyVisibility();
      });
    });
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
        if (observer) {
          observer.unobserve(item.card);
          observer.observe(item.card);
        } else {
          paintCardIfVisible(item);
        }
      }
    }
    if (visibleCountEl) visibleCountEl.textContent = `${count} of ${registry.length}`;
  }

  async function buildGalleryCards() {
    const fragment = document.createDocumentFragment();
    gridEl.innerHTML = '';
    cardRegistry.length = 0;

    for (const tpl of registry) {
      const card = document.createElement('article');
      card.className = 'template-card';
      card.dataset.id = tpl.id;
      card.dataset.posture = tpl.posture;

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
      postureEl.textContent = tpl.postureLabel;
      info.append(title, useEl, postureEl);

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

      const item = { tpl, card, canvas, gen: 0 };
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
      }, { rootMargin: '650px 0px' });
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
    bindStudioControls();
    await buildGalleryCards();
    await refreshGalleryCanvases();
  }

  init();
})();
