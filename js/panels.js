// Fit modal frames cleanly inside the visible viewport (with safe areas) while
// keeping native isolated internal scrolling inside #meta-shop-body, #records-body, and #card-picks.
// Outer page/html/body NEVER scroll (safe for Yandex Games & Pikabu Games moderation).
(() => {
  const bodies = document.querySelectorAll('#records-body,#meta-shop-body,#card-picks,#world-map-body');
  const panels = document.querySelectorAll('.overlay');
  const lastTabKeys = new WeakMap();

  function syncScrollPosition(body) {
    const game = window.BastiCore?.Game;
    if (!game) return;
    if (body.id === 'card-picks') {
      body.scrollTop = 0;
      return;
    }
    const tab = body.id === 'meta-shop-body' ? ('shop:' + (game.activeMetaTab || 'upgrades')) : game.activeRecordsTab;
    const key = tab === 'bestiary' ? tab + ':' + (game.activeBestiaryFilter || 'all') : tab;
    if (lastTabKeys.get(body) === key) return;
    lastTabKeys.set(body, key);

    if (tab === 'league') {
      if (!body.querySelector('.lg-claim-all-btn')) {
        const cur = body.querySelector('.lg-row.is-current');
        if (cur) {
          cur.scrollIntoView({ block: 'center', behavior: 'auto' });
          return;
        }
      }
    }
    body.scrollTop = 0;
  }

  // Prevent scroll chaining to host iframe/page even on browsers that ignore
  // overscroll-behavior on wheel events at container edges.
  bodies.forEach(body => {
    body.addEventListener('wheel', e => {
      if (body.scrollHeight <= body.clientHeight + 1) return;
      const atTop = body.scrollTop <= 0 && e.deltaY < 0;
      const atBot = body.scrollTop + body.clientHeight >= body.scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBot) e.preventDefault();
    }, { passive: false });
  });

  function fit() {
    for (const overlay of panels) {
      if (!overlay.offsetWidth || overlay.classList.contains('hidden')) continue;
      const frame = overlay.firstElementChild;
      if (!frame) continue;
      const css = getComputedStyle(overlay);
      const w = Math.max(1, overlay.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
      const h = Math.max(1, overlay.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));

      const supportsZoom = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('zoom', '1');
      if (supportsZoom) frame.style.zoom = 1;
      frame.style.transform = '';

      // #screen-cards uses flex + internal #card-picks scroll (buttons stay 100% pinned & visible!)
      if (overlay.id === 'screen-cards') {
        const picks = frame.querySelector('#card-picks');
        if (picks) syncScrollPosition(picks);
        continue;
      }

      const body = frame.querySelector('#records-body,#meta-shop-body,#world-map-body');
      if (body) {
        body.style.zoom = 1;
        body.querySelectorAll('[data-offpage]').forEach(n => n.removeAttribute('data-offpage'));
        const nav = frame.querySelector('.panel-pages');
        if (nav) nav.remove();

        const isMeta = overlay.id === 'screen-meta';
        const isMap = overlay.id === 'screen-world-map';
        const portrait = matchMedia('(max-width:680px) and (orientation:portrait)').matches;
        const landscapePhone = matchMedia('(max-height:550px) and (orientation:landscape)').matches;

        if (portrait) {
          frame.style.setProperty('--panel-w', Math.min(480, w) + 'px');
          frame.style.setProperty('--panel-h', Math.min(isMeta ? 780 : 880, h) + 'px');
        } else if (landscapePhone) {
          frame.style.setProperty('--panel-w', Math.min(960, w) + 'px');
          frame.style.setProperty('--panel-h', h + 'px');
        } else {
          const targetW = Math.min(isMap ? 880 : 960, w);
          const maxH = isMeta ? 760 : (isMap ? 900 : 860);
          frame.style.setProperty('--panel-w', targetW + 'px');
          frame.style.setProperty('--panel-h', Math.min(maxH, h) + 'px');
        }

        if (body.id !== 'world-map-body' && body.children.length) syncScrollPosition(body);
        continue;
      }

      // Non-scrolling dialogs (Pause, Game Over, Revive, Prestige, Realm, Audio, Menu, etc.)
      const scale = Math.min(1, w / Math.max(1, frame.offsetWidth, frame.scrollWidth), h / Math.max(1, frame.offsetHeight, frame.scrollHeight));
      if (supportsZoom) {
        frame.style.zoom = scale;
      } else {
        frame.style.transform = scale < 0.999 ? 'scale(' + scale.toFixed(4) + ')' : '';
      }
    }
  }

  let pending = false;
  function refresh() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      fit();
    });
  }

  window.BastiCore = window.BastiCore || {};
  window.BastiCore.Panels = { fit: refresh };

  const observer = new MutationObserver(refresh);
  panels.forEach(o => observer.observe(o, { attributes: true, attributeFilter: ['class'] }));
  bodies.forEach(b => observer.observe(b, { childList: true }));
  window.addEventListener('resize', refresh);
  window.visualViewport?.addEventListener('resize', refresh);
  document.fonts.ready.then(refresh);
  window.addEventListener('load', refresh);
})();
