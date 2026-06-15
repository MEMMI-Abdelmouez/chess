(function () {
  'use strict';

  let deferredPrompt = null;

  document.addEventListener('DOMContentLoaded', function () {
    const I18N = window.I18N;
    I18N.setLang(I18N.detectDefault());

    window.UI.init();
    applyTranslations();
    syncSettingsUI();
    wireControls();
    registerServiceWorker();
    setupInstall();
  });

  // ---- translations -------------------------------------------------------
  function applyTranslations() {
    const I18N = window.I18N;
    document.title = I18N.t('app_title');
    document.querySelectorAll('[data-i18n]').forEach(node => {
      node.textContent = I18N.t(node.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(node => {
      node.setAttribute('title', I18N.t(node.getAttribute('data-i18n-title')));
      node.setAttribute('aria-label', I18N.t(node.getAttribute('data-i18n-title')));
    });
    // reflect active language buttons
    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-lang') === I18N.getLang());
    });
  }

  function setLanguage(lang) {
    window.I18N.setLang(lang);
    applyTranslations();
    window.UI.applyLang();
  }

  // ---- controls -----------------------------------------------------------
  function wireControls() {
    on('btnNew', 'click', () => {
      confirmModal(window.I18N.t('confirm_new')).then(ok => { if (ok) window.UI.newGame(); });
    });
    on('btnUndo', 'click', () => window.UI.undo());
    on('btnFlip', 'click', () => window.UI.flip());
    on('btnResign', 'click', () => {
      if (window.UI.isOver()) return;
      confirmModal(window.I18N.t('confirm_resign', { side: window.UI.sideName() }))
        .then(ok => { if (ok) window.UI.resign(); });
    });
    on('btnDraw', 'click', () => {
      if (window.UI.isOver()) return;
      confirmModal(window.I18N.t('draw_offer', { side: window.UI.sideName() }))
        .then(ok => { if (ok) window.UI.agreeDraw(); });
    });

    // settings panel
    on('btnSettings', 'click', () => togglePanel(true));
    on('btnCloseSettings', 'click', () => togglePanel(false));
    on('settingsBackdrop', 'click', () => togglePanel(false));

    // language buttons
    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.addEventListener('click', () => setLanguage(btn.getAttribute('data-lang')));
    });

    // setting toggles
    bindToggle('setSound', 'sound');
    bindToggle('setCoords', 'coordinates');
    bindToggle('setHints', 'highlights');
    bindToggle('setAutoflip', 'autoflip');
    bindToggle('setTimer', 'timer');

    // clock duration buttons (15 / 10 / 5 / 2 min)
    document.querySelectorAll('[data-minutes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt(btn.getAttribute('data-minutes'), 10);
        window.UI.setSetting('timerMinutes', n);
        if (!window.UI.getSettings().timer) {
          window.UI.setSetting('timer', true);
          setChecked('setTimer', true);
        }
        syncTimerUI();
      });
    });
    on('setTimer', 'change', syncTimerUI);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { togglePanel(false); closeConfirm(false); }
    });
  }

  function bindToggle(id, key) {
    const node = document.getElementById(id);
    if (!node) return;
    node.addEventListener('change', () => window.UI.setSetting(key, node.checked));
  }

  function syncSettingsUI() {
    const s = window.UI.getSettings();
    setChecked('setSound', s.sound);
    setChecked('setCoords', s.coordinates);
    setChecked('setHints', s.highlights);
    setChecked('setAutoflip', s.autoflip);
    setChecked('setTimer', s.timer);
    syncTimerUI();
  }

  function syncTimerUI() {
    const s = window.UI.getSettings();
    document.querySelectorAll('[data-minutes]').forEach((b) => {
      b.classList.toggle('active', parseInt(b.getAttribute('data-minutes'), 10) === s.timerMinutes);
    });
    const group = document.getElementById('timerDurations');
    if (group) group.classList.toggle('disabled', !s.timer);
  }

  function togglePanel(open) {
    const panel = document.getElementById('settingsPanel');
    if (panel) panel.classList.toggle('open', open);
  }

  // ---- generic confirm modal ---------------------------------------------
  let confirmResolver = null;
  function confirmModal(message) {
    return new Promise(resolve => {
      confirmResolver = resolve;
      const m = document.getElementById('confirmModal');
      document.getElementById('confirmMsg').textContent = message;
      document.getElementById('confirmYes').textContent = window.I18N.t('yes');
      document.getElementById('confirmNo').textContent = window.I18N.t('no');
      m.classList.add('open');
    });
  }
  function closeConfirm(result) {
    const m = document.getElementById('confirmModal');
    if (!m || !m.classList.contains('open')) return;
    m.classList.remove('open');
    if (confirmResolver) { confirmResolver(result); confirmResolver = null; }
  }
  document.addEventListener('DOMContentLoaded', () => {
    on('confirmYes', 'click', () => closeConfirm(true));
    on('confirmNo', 'click', () => closeConfirm(false));
    on('confirmBackdrop', 'click', () => closeConfirm(false));
  });

  // ---- PWA: service worker -----------------------------------------------
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js')
        .catch(err => console.warn('SW registration failed:', err));
    });
  }

  // ---- PWA: install prompt ------------------------------------------------
  function setupInstall() {
    const btn = document.getElementById('btnInstall');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (btn) btn.hidden = false;
    });
    if (btn) {
      btn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        btn.hidden = true;
      });
    }
    window.addEventListener('appinstalled', () => { if (btn) btn.hidden = true; });
  }

  // ---- helpers ------------------------------------------------------------
  function on(id, ev, fn) {
    const node = document.getElementById(id);
    if (node) node.addEventListener(ev, fn);
  }
  function setChecked(id, val) {
    const node = document.getElementById(id);
    if (node) node.checked = !!val;
  }
})();
