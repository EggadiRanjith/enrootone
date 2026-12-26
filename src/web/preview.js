(() => {
  const ENGINE = window.ENROOTONE_ENGINE;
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

  const templates = window.ENROOTONE_TEMPLATES || [];
  function loadPreset(id) {
    return templates.find(t => t.id === id) || templates[0] || null;
  }

  document.querySelectorAll('[data-add-slide]').forEach(btn => {
    btn.addEventListener('click', () => carousel.addSlide(btn.dataset.addSlide));
  });
  const dlAll = document.getElementById('download-all');
  if (dlAll) dlAll.addEventListener('click', () => carousel.downloadAll());

  window.ENROOTONE_SET_DATA = nextInput => carousel.setData(nextInput);

  async function init() {
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('400 180px "Perandory"'),
        document.fonts.load('900 120px "Bodoni Moda"'),
        document.fonts.load('400 120px "Bebas Neue"'),
        document.fonts.load('700 120px "Playfair Display"'),
        document.fonts.load('700 56px "Playfair Display"'),
        document.fonts.load('700 48px "Oswald"'),
        document.fonts.load('700 48px "Anek Telugu"'),
        document.fonts.load('800 72px "Noto Sans Telugu"'),
        document.fonts.load('500 36px "Noto Sans Telugu"'),
        document.fonts.load('400 24px "Noto Sans Telugu"'),
        document.fonts.load('800 72px "Inter"'),
        document.fonts.load('500 36px "Inter"'),
        document.fonts.load('400 24px "Inter"'),
        document.fonts.load('700 48px "Plus Jakarta Sans"'),
        document.fonts.load('700 48px "Newsreader"')
      ]);
    }
    const tpl = loadPreset(safeId);
    if (!tpl) {
      const status = document.getElementById('studio-status');
      if (status) {
        status.textContent = `Preset "${safeId}" not found.`;
        status.classList.add('error');
      }
      return;
    }
    document.title = `${tpl.number} · ${tpl.name} | EnrootOne`;
    const scriptTagEl = document.getElementById('preset-path');
    if (scriptTagEl) scriptTagEl.textContent = `src/engine/theme_preset.js (${tpl.id})`;
    carousel.open(tpl);
  }

  init();
})();
