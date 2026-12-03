/* Progressive enhancement: pages and organiser links also work without JavaScript. */
(() => {
  'use strict';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const themeButton = document.querySelector('.events-theme');
  let storedTheme = 'system';
  try { storedTheme = localStorage.getItem('swa-theme') || 'system'; } catch { /* Storage may be blocked. */ }
  const normaliseTheme = value => ['light', 'dark'].includes(value) ? value : 'system';
  storedTheme = normaliseTheme(storedTheme);
  function applyTheme(mode, save = false) {
    mode = normaliseTheme(mode);
    const resolved = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    if (typeof window.SkunkworksAcademy?.setTheme === 'function') {
      // Shared API keeps the header, footer, native controls and preference paired.
      // An unchanged storage value does not emit another cross-tab storage event.
      window.SkunkworksAcademy.setTheme(mode);
    } else {
      root.dataset.theme = resolved;
      root.dataset.swaTheme = mode;
      root.dataset.swaThemeManaged = 'true';
      root.style.colorScheme = mode === 'system' ? 'light dark' : mode;
      if (save) { try { localStorage.setItem('swa-theme', mode); } catch { /* Continue in this tab. */ } }
      window.dispatchEvent(new CustomEvent('skunkworksacademy:theme-change', { detail: { theme: mode } }));
    }
    if (themeButton) {
      themeButton.textContent = resolved === 'dark' ? 'Light theme' : 'Dark theme';
      themeButton.setAttribute('aria-label', `Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`);
    }
  }
  applyTheme(storedTheme);
  if (themeButton) { themeButton.hidden = false; themeButton.addEventListener('click', () => applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true)); }
  system.addEventListener('change', () => { if (normaliseTheme(root.dataset.swaTheme) === 'system') applyTheme('system'); });
  window.addEventListener('storage', event => { if (event.key === 'swa-theme' || event.key === null) applyTheme(event.newValue); });

  function replaceFallback(fallback, canonical, isHeader) {
    if (!fallback) return;
    if (canonical && !fallback.hidden && fallback.contains(document.activeElement)) {
      const active = document.activeElement;
      const visible = element => Boolean(element && element.getClientRects().length);
      let target;
      if (active.matches('.events-theme')) target = canonical.querySelector('.swa-global-nav__theme');
      if (!target && active.matches('a[href]')) target = [...canonical.querySelectorAll('a[href]')].find(link => link.href === active.href && visible(link));
      if (!visible(target)) target = isHeader ? canonical.querySelector('[aria-label="Open Academy menu"]') : [...canonical.querySelectorAll('a,button,summary')].find(visible);
      if (visible(target)) target.focus({ preventScroll: true });
      else document.querySelector('#main')?.focus({ preventScroll: true });
    }
    fallback.hidden = Boolean(canonical);
  }

  function syncShell() {
    const header = document.querySelector('.events-fallback-header');
    const footer = document.querySelector('.events-fallback-footer');
    replaceFallback(header, document.querySelector('.swa-global-nav'), true);
    replaceFallback(footer, document.querySelector('.swa-global-footer'), false);
    if (themeButton) {
      const dark = root.dataset.theme === 'dark';
      const label = `Switch to ${dark ? 'light' : 'dark'} theme`;
      if (themeButton.getAttribute('aria-label') !== label) { themeButton.textContent = dark ? 'Light theme' : 'Dark theme'; themeButton.setAttribute('aria-label', label); }
    }
  }
  let shellPending = false;
  new MutationObserver(() => {
    if (shellPending) return;
    shellPending = true;
    requestAnimationFrame(() => { shellPending = false; syncShell(); });
  }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(syncShell).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  syncShell();

  function availability(node) {
    if (node.dataset.eventStatus !== 'scheduled') return node.dataset.eventStatus;
    return Date.parse(node.dataset.endsAt) <= Date.now() ? 'archived' : 'upcoming';
  }
  const labels = { 'on-demand': 'On demand', upcoming: 'Upcoming', archived: 'Archived' };
  document.querySelectorAll('[data-event-card], [data-event-detail]').forEach(node => {
    const status = availability(node);
    const label = node.querySelector('[data-status-label]');
    if (label) label.textContent = labels[status] || 'Archived';
    if (status === 'archived') {
      node.querySelectorAll('[data-calendar-link]').forEach(link => { link.hidden = true; });
      node.querySelectorAll('[data-registration-link]').forEach(link => { link.textContent = 'Visit event organiser ↗'; });
    }
  });

  const form = document.querySelector('#event-filters');
  if (form) {
    const search = document.querySelector('#event-search');
    const status = document.querySelector('#event-status');
    const topic = document.querySelector('#event-topic');
    const summary = document.querySelector('#results-summary');
    const empty = document.querySelector('#no-results');
    const cards = [...document.querySelectorAll('[data-event-card]')];
    const fold = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('en-ZA').trim();
    const choose = (select, value) => [...select.options].some(option => option.value === value) ? value : 'all';
    function readQuery() {
      const params = new URLSearchParams(location.search);
      search.value = (params.get('q') || '').slice(0, 180);
      status.value = choose(status, params.get('status')); topic.value = choose(topic, params.get('topic'));
    }
    function filter(updateUrl = true) {
      const words = fold(search.value).split(/\s+/).filter(Boolean);
      let count = 0;
      for (const card of cards) {
        const haystack = fold(card.dataset.search || '');
        let topics = []; try { topics = JSON.parse(card.dataset.topics || '[]'); } catch { /* Bad optional data matches no topic filter. */ }
        const match = words.every(word => haystack.includes(word)) && (status.value === 'all' || availability(card) === status.value) && (topic.value === 'all' || topics.includes(topic.value));
        card.hidden = !match; if (match) count += 1;
      }
      summary.textContent = `${count} ${count === 1 ? 'event' : 'events'} found`;
      empty.hidden = count !== 0;
      if (updateUrl) {
        const url = new URL(location.href);
        for (const [key, value] of [['q', search.value.trim()], ['status', status.value], ['topic', topic.value]]) {
          if (!value || value === 'all') url.searchParams.delete(key); else url.searchParams.set(key, value);
        }
        try { history.replaceState(null, '', url); } catch { /* Some embedded previews restrict history. */ }
      }
    }
    function reset() { search.value = ''; status.value = 'all'; topic.value = 'all'; filter(); search.focus(); }
    form.addEventListener('submit', event => { event.preventDefault(); filter(); });
    search.addEventListener('input', () => filter()); status.addEventListener('change', () => filter()); topic.addEventListener('change', () => filter());
    document.querySelector('#clear-filters').addEventListener('click', reset);
    document.querySelectorAll('[data-reset-filters]').forEach(button => button.addEventListener('click', reset));
    window.addEventListener('popstate', () => { readQuery(); filter(false); });
    readQuery(); filter(false); form.hidden = false;
  }

  const caption = document.querySelector('#share-text');
  if (caption) {
    const copy = document.querySelector('#copy-share'); const select = document.querySelector('#select-share'); const feedback = document.querySelector('#share-status');
    function selectCaption() { caption.focus(); caption.select(); caption.setSelectionRange(0, caption.value.length); }
    select.hidden = false; copy.hidden = false;
    select.addEventListener('click', () => { selectCaption(); feedback.textContent = 'Caption selected. Use your device’s Copy command.'; });
    copy.addEventListener('click', async () => {
      copy.disabled = true;
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(caption.value); feedback.textContent = 'Caption copied. You can paste it into your post.';
      } catch { selectCaption(); feedback.textContent = 'Copy was not available. The caption is selected; use your device’s Copy command.'; }
      finally { copy.disabled = false; }
    });
  }
})();
