/*
 * Paroh's website: the menu on small screens, the room list that follows you down the page, the theme
 * picker, the Copy button, and download links for the newest release. No cookies and no tracking.
 */
(function () {
  'use strict';

  const REPO = 'pankqx/Paroh';

  // Image file, name and the app's own description for each colour theme (src/renderer/app/theme.ts).
  const THEMES = {
    paper: ['journal', 'Paper', 'Warm, soft paper and ink. Easy on the eyes all day. Paroh opens in it.'],
    snow: ['theme-snow', 'Snow', 'Clean white and black.'],
    night: ['theme-night', 'Night', 'Soft graphite with a warm gold light, for late writing.'],
    forest: ['theme-forest', 'Forest', 'Deep green, mint text, a soft lime light.'],
    sage: ['theme-sage', 'Sage', 'For daylight: pale sage paper, never pure white.'],
    ocean: ['theme-ocean', 'Ocean', 'Deep teal with sea-glass green.'],
    dusk: ['theme-dusk', 'Dusk', 'Soft indigo night with lavender.'],
    filament: ['theme-filament', 'Filament', 'Violet night with rays of light from below.'],
    pixels: ['theme-pixels', 'Pixels', 'Arcade black, a fine grid, pixel headings.'],
  };

  header();
  menu();
  tour();
  themes();
  copyButtons();
  latestRelease();

  /** A hairline under the header once the page has scrolled. */
  function header() {
    const head = document.querySelector('.site-head');
    if (!head) return;
    const update = () => head.classList.toggle('is-stuck', window.scrollY > 4);
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /** The Menu button on narrow screens. */
  function menu() {
    const button = document.querySelector('.menu-btn');
    const nav = document.getElementById('site-nav');
    if (!button || !nav) return;
    const isOpen = () => button.getAttribute('aria-expanded') === 'true';
    const set = (open) => {
      button.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
    };
    button.addEventListener('click', () => set(!isOpen()));
    nav.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('a')) set(false);
    });
    document.addEventListener('click', (event) => {
      if (isOpen() && event.target instanceof Node && !nav.contains(event.target) && !button.contains(event.target)) set(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        set(false);
        button.focus();
      }
    });
    const wide = window.matchMedia('(min-width: 56.0625rem)');
    if (wide.addEventListener) wide.addEventListener('change', () => wide.matches && set(false));
  }

  /** Marks the room you are reading about in the side list, like the app's sidebar. */
  function tour() {
    const links = Array.from(document.querySelectorAll('.tour-nav a'));
    const targets = links.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean);
    if (!targets.length) return;
    let queued = false;
    const spy = () => {
      queued = false;
      const line = window.innerHeight * 0.35;
      // The lowest top that has passed the line. Rooms side by side (Tasks and Habits) share it.
      let best = -Infinity;
      for (const t of targets) {
        const top = t.getBoundingClientRect().top;
        if (top <= line && top > best) best = top;
      }
      for (const a of links) {
        const t = document.getElementById(a.hash.slice(1));
        const current = t && best !== -Infinity && Math.abs(t.getBoundingClientRect().top - best) < 2;
        if (current) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    };
    window.addEventListener(
      'scroll',
      () => {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(spy);
      },
      { passive: true },
    );
    spy();
  }

  /** The theme picker: swaps the screenshot and says which theme it is. */
  function themes() {
    const img = document.getElementById('theme-img');
    const caption = document.getElementById('theme-caption');
    const buttons = Array.from(document.querySelectorAll('.swatch'));
    if (!img || !caption || !buttons.length) return;
    const name = caption.querySelector('strong');
    const text = caption.querySelector('span');
    const srcset = (file) => 'img/' + file + '-960.webp 960w, img/' + file + '-1600.webp 1600w';

    for (const button of buttons) {
      const theme = THEMES[button.dataset.theme];
      if (!theme) continue;
      const [file, label, description] = theme;

      // Fetch a theme's picture as soon as someone points at it, so the switch is instant.
      const warm = () => {
        const pre = new Image();
        pre.sizes = img.sizes;
        pre.srcset = srcset(file);
      };
      button.addEventListener('pointerenter', warm, { once: true });
      button.addEventListener('focus', warm, { once: true });

      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          img.classList.add('is-swapping');
          const done = () => img.classList.remove('is-swapping');
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          window.setTimeout(done, 1500);
        }
        img.srcset = srcset(file);
        img.src = 'img/' + file + '-1600.webp';
        img.alt = 'The Journal timeline in the ' + label + ' theme.';
        if (name) name.textContent = label + '.';
        if (text) text.textContent = description;
      });
    }
  }

  /** Copy buttons on code blocks, shown only where the browser allows copying. */
  function copyButtons() {
    if (!navigator.clipboard || !window.isSecureContext) return;
    for (const button of document.querySelectorAll('[data-copy]')) {
      const source = document.getElementById(button.dataset.copy);
      if (!source) continue;
      button.hidden = false;
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(source.textContent.trim() + '\n');
          button.textContent = 'Copied';
        } catch {
          button.textContent = 'Select it to copy';
        }
        window.setTimeout(() => {
          button.textContent = 'Copy';
        }, 2000);
      });
    }
  }

  /**
   * Asks GitHub for the newest published release and, if it has files, links straight to them.
   * Until the first release, or if GitHub can't be reached, the page keeps its build steps.
   * The list is asked for rather than /releases/latest, which answers 404 while there are none.
   */
  function latestRelease() {
    const status = document.getElementById('release-status');
    if (!status || !window.fetch) return;
    const releases = 'https://github.com/' + REPO + '/releases/';
    window
      .fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=10', {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
      .then((response) => (response.ok ? response.json() : null))
      .then((list) => {
        const release = Array.isArray(list) ? list.find((r) => r && !r.draft && !r.prerelease) : null;
        if (!release || !Array.isArray(release.assets)) return;
        const kinds = [
          ['deb', /\.deb$/i, 'Download .deb'],
          ['appimage', /\.AppImage$/i, 'Download AppImage'],
          ['exe', /\.exe$/i, 'Download installer'],
          ['apk', /\.apk$/i, 'Download APK'],
        ];
        let found = 0;
        for (const [kind, pattern, label] of kinds) {
          const slot = document.querySelector('[data-asset="' + kind + '"]');
          const asset = release.assets.find(
            (a) => a && pattern.test(String(a.name)) && String(a.browser_download_url).startsWith(releases + 'download/'),
          );
          if (!slot || !asset) continue;
          const link = document.createElement('a');
          link.className = 'btn btn-primary btn-small';
          link.href = asset.browser_download_url;
          link.textContent = label;
          const parts = [link];
          const megabytes = Number(asset.size) / 1e6;
          if (Number.isFinite(megabytes) && megabytes > 0) {
            const size = document.createElement('span');
            size.className = 'size';
            size.textContent = Math.max(1, Math.round(megabytes)) + ' MB';
            parts.push(size);
          }
          slot.replaceChildren(...parts);
          found += 1;
        }
        if (!found) return;
        const version = String(release.tag_name || '')
          .replace(/^v/, '')
          .slice(0, 24);
        status.textContent = 'Paroh ' + version + ' is out. Pick your system below.';
        const page = document.getElementById('release-page');
        if (page && String(release.html_url).startsWith(releases)) {
          page.href = release.html_url;
          page.textContent = 'What’s new in ' + version;
        }
      })
      .catch(() => {
        // Offline or rate-limited: the build steps below still work.
      });
  }
})();
