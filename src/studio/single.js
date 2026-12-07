(() => {
  const ENGINE = window.PRESSROOM_ENGINE;
  const params = new URLSearchParams(window.location.search);
  const rawId = params.get('id') || 'post-001';
  const safeId = /^post-\d{3}$/.test(rawId) ? rawId : 'post-001';

  const carousel = ENGINE.createCarouselController({
    studioEl: document.getElementById('carousel-studio'),
    titleEl: document.getElementById('studio-title'),
    metaEl: document.getElementById('studio-meta'),
    statusEl: document.getElementById('studio-status'),
    trackEl: document.getElementById('slides-track'),
    editorsEl: document.getElementById('slide-editors')
  });

  const ROOT_PREFIX = (document.querySelector('script[src*="src/studio/"]')?.getAttribute('src') || '').startsWith('../') ? '../' : '';

  function loadPreset(id) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${ROOT_PREFIX}src/engine/presets/${id}.js`;
      s.onload = () => resolve(window.PRESSROOM_ACTIVE_TEMPLATE);
      s.onerror = () => reject(new Error(`Preset "${id}" not found.`));
      document.head.appendChild(s);
    });
  }

  document.querySelectorAll('[data-add-slide]').forEach(btn => {
    btn.addEventListener('click', () => carousel.addSlide(btn.dataset.addSlide));
  });
  const dlAll = document.getElementById('download-all');
  if (dlAll) dlAll.addEventListener('click', () => carousel.downloadAll());

  window.ENROOTONE_SET_DATA = nextInput => carousel.setData(nextInput);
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
    try {
      const tpl = await loadPreset(safeId);
      document.title = `${tpl.number} · ${tpl.name} | EnrootOne`;
      const scriptTagEl = document.getElementById('preset-path');
      if (scriptTagEl) scriptTagEl.textContent = `src/engine/presets/${safeId}.js`;
      carousel.open(tpl);
    } catch (err) {
      const status = document.getElementById('studio-status');
      if (status) {
        status.textContent = err.message;
        status.classList.add('error');
      }
    }
  }

  init();
})();
