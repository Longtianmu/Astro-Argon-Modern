import Typed from 'typed.js';

declare global {
  interface Window {
    __applyArgonPreferences?: (doc?: Document) => void;
    __argonClientInitialized?: boolean;
  }
}

interface DevTestOverrides {
  layoutMode?: string;
  postColumns?: string;
  hideWave?: boolean;
  frostedGlass?: boolean;
  cardRadius?: number;
  primaryColor?: string;
}

const DEV_STORAGE_KEY = 'argon-dev-test-overrides';

let typedInstance: Typed | null = null;
let tocObserver: IntersectionObserver | null = null;
let progressTimer: number | undefined;
let isNavigating = false;

function safeSet(key: string, val: string) {
  try {
    localStorage.setItem(key, val);
  } catch {}
}

function readDevOverrides(): DevTestOverrides {
  try {
    const raw = sessionStorage.getItem(DEV_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DevTestOverrides) : {};
  } catch {
    return {};
  }
}

function updateDevOverrides(patch: Partial<DevTestOverrides>) {
  try {
    const next = { ...readDevOverrides(), ...patch };
    sessionStorage.setItem(DEV_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  applyPrefs();
}

function resetAllPreferences() {
  try {
    sessionStorage.removeItem(DEV_STORAGE_KEY);
  } catch {}
  try {
    [
      'argon-color-mode',
      'argon-amoled-dark',
      'argon-font',
      'argon-card-shadow',
      'argon-filter',
      'argon-primary-color',
    ].forEach((k) => localStorage.removeItem(k));
  } catch {}
  applyPrefs();
}

function applyPrefs() {
  window.__applyArgonPreferences?.(document);
}

/* 1. Top Navigation Progress Bar (only on client-side route transitions) */
function startTopProgress() {
  isNavigating = true;
  const bar = document.getElementById('argon-top-progress');
  if (!bar) return;
  window.clearTimeout(progressTimer);
  bar.style.opacity = '1';
  bar.style.width = '35%';
  progressTimer = window.setTimeout(() => {
    bar.style.width = '78%';
  }, 150);
}

function finishTopProgress() {
  if (!isNavigating) return;
  isNavigating = false;
  const bar = document.getElementById('argon-top-progress');
  if (!bar) return;
  window.clearTimeout(progressTimer);
  bar.style.width = '100%';
  progressTimer = window.setTimeout(() => {
    bar.style.opacity = '0';
    progressTimer = window.setTimeout(() => {
      bar.style.width = '0%';
    }, 220);
  }, 160);
}

/* 2. Banner Typed.js (flash-free empty span mount) */
function destroyBannerTyped() {
  if (typedInstance) {
    typedInstance.destroy();
    typedInstance = null;
  }
}

function initBannerTyped() {
  destroyBannerTyped();
  const el = document.getElementById('argon-banner-typed');
  if (!el) return;

  const raw = el.getAttribute('data-typed-strings');
  let strings: string[] = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      strings = parsed.filter((s): s is string => typeof s === 'string' && s.length > 0);
    }
  } catch {
    strings = [];
  }
  if (strings.length === 0) return;

  el.textContent = '';
  typedInstance = new Typed(el, {
    strings,
    typeSpeed: 55,
    backSpeed: 30,
    backDelay: 2200,
    startDelay: 0,
    loop: strings.length > 1,
    smartBackspace: true,
  });
}

/* 3. Drawer & Popup State Helpers */
function setDrawerOpen(open: boolean) {
  document.documentElement.classList.toggle('argon-drawer-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
}

function setSettingsPopupOpen(open: boolean) {
  const popup = document.getElementById('fabtn_blog_settings_popup');
  if (!popup) return;
  popup.setAttribute('data-open', String(open));
}

function setTestSwitcherOpen(open: boolean) {
  const panel = document.getElementById('argon-test-switcher-panel');
  const btn = document.getElementById('argon-test-switcher-btn');
  if (!panel) return;
  panel.setAttribute('data-open', String(open));
  btn?.setAttribute('aria-expanded', String(open));
}

/* 4. Scroll State: Navbar, Back-to-Top, and Single-Article Reading Progress */
function syncScrollUI() {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;

  const header = document.getElementById('navbar-main');
  if (header) {
    const onTop = scrollTop <= 24;
    header.classList.toggle('ontop', onTop);
    header.classList.toggle('headroom--not-top', !onTop);
    header.classList.toggle('navbar-scrolled', !onTop);
  }

  const topBtn = document.getElementById('fabtn_back_to_top');
  if (topBtn) {
    topBtn.classList.toggle('fabtn-hidden', scrollTop <= 160);
  }

  const progressEl = document.getElementById('fabtn_reading_progress');
  if (progressEl) {
    const articleEl = document.getElementById('argon-article-body');
    let pct = 0;
    if (articleEl) {
      const rect = articleEl.getBoundingClientRect();
      const articleTop = rect.top + scrollTop;
      const readableDistance = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
      pct = Math.min(
        100,
        Math.max(0, Math.round(((scrollTop - articleTop + 120) / readableDistance) * 100)),
      );
    } else {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      pct =
        docHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))) : 0;
    }
    progressEl.textContent = `${pct}%`;
  }
}

/* 5. Visitor Settings Popup & Dev Test Switcher UI Sync */
function syncSettingsAndTestUI() {
  const root = document.documentElement;
  const layoutMode = root.getAttribute('data-layout') || 'double';
  const postCols = root.getAttribute('data-post-columns') || '1';
  const hideWave = root.getAttribute('data-hide-wave') === 'true';
  const frosted = root.classList.contains('frosted');
  const radiusPx = parseInt(root.style.getPropertyValue('--argon-card-radius'), 10);
  const radius = Number.isNaN(radiusPx) ? 6 : radiusPx;

  const colorMode = root.getAttribute('data-color-mode') || 'light';
  const isAmoled =
    root.classList.contains('amoled-dark') ||
    (() => {
      try {
        return localStorage.getItem('argon-amoled-dark') === 'true';
      } catch {
        return false;
      }
    })();
  const effectiveTestColorMode = colorMode === 'dark' && isAmoled ? 'amoled' : colorMode;
  const isSerif = root.classList.contains('use-serif');
  const isBigShadow = root.classList.contains('card-shadow-big');
  const filter = root.getAttribute('data-argon-filter') || 'off';
  const primary = root.style.getPropertyValue('--themecolor').trim().toLowerCase();

  const markActive = (btn: HTMLButtonElement, active: boolean) => {
    btn.classList.toggle('argon-accent-bg', active);
    btn.classList.toggle('!text-white', active);
    btn.classList.toggle('!border-transparent', active);
  };

  // Visitor settings popup controls (also shared font/shadow/filter in test panel)
  document.querySelectorAll<HTMLButtonElement>('[data-setting-colormode]').forEach((btn) => {
    markActive(btn, btn.getAttribute('data-setting-colormode') === colorMode);
  });

  const amoledCheckbox = document.getElementById('argon-amoled-toggle') as HTMLInputElement | null;
  if (amoledCheckbox) {
    amoledCheckbox.checked = isAmoled;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-setting-font]').forEach((btn) => {
    markActive(btn, (btn.getAttribute('data-setting-font') === 'serif') === isSerif);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-setting-shadow]').forEach((btn) => {
    markActive(btn, (btn.getAttribute('data-setting-shadow') === 'big') === isBigShadow);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-setting-filter]').forEach((btn) => {
    markActive(btn, btn.getAttribute('data-setting-filter') === filter);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-setting-color], [data-test-color]').forEach((btn) => {
    const hex = (btn.getAttribute('data-setting-color') || btn.getAttribute('data-test-color') || '').toLowerCase();
    const active = hex === primary;
    btn.classList.toggle('ring-2', active);
    btn.classList.toggle('ring-[var(--argon-text)]', active);
  });

  ['argon-custom-color-input', 'argon-test-color-input'].forEach((id) => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    if (input && /^#[0-9a-f]{6}$/i.test(primary)) {
      input.value = primary;
    }
  });

  // Dev Test Switcher buttons
  document.querySelectorAll<HTMLButtonElement>('[data-test-layout]').forEach((btn) => {
    markActive(btn, btn.getAttribute('data-test-layout') === layoutMode);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-test-cols]').forEach((btn) => {
    markActive(btn, btn.getAttribute('data-test-cols') === postCols);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-test-wave]').forEach((btn) => {
    const isHide = btn.getAttribute('data-test-wave') === 'hide';
    markActive(btn, isHide === hideWave);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-test-frosted]').forEach((btn) => {
    const val = btn.getAttribute('data-test-frosted') === 'true';
    markActive(btn, val === frosted);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-test-radius]').forEach((btn) => {
    markActive(btn, Number(btn.getAttribute('data-test-radius')) === radius);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-test-colormode]').forEach((btn) => {
    markActive(btn, btn.getAttribute('data-test-colormode') === effectiveTestColorMode);
  });
}

/* 6. Homepage Search & Category/Tag Query Filter */
interface FilterCriteria {
  query?: string;
  category?: string;
  tag?: string;
}

function syncNavbarSearchHasValue(val: string) {
  const container = document.getElementById('navbar_search_input_container');
  container?.classList.toggle('has-value', val.trim().length > 0);
}

function applyHomepageFilter(criteria: FilterCriteria, updateUrl = false) {
  const rawQuery = criteria.query || '';
  const q = rawQuery.trim().toLowerCase();
  const cat = (criteria.category || '').trim();
  const tag = (criteria.tag || '').trim();

  const navInput = document.getElementById('navbar_search_input') as HTMLInputElement | null;
  if (navInput && navInput.value !== rawQuery) {
    navInput.value = rawQuery;
  }
  syncNavbarSearchHasValue(rawQuery);

  const leftInput = document.getElementById('leftbar_search_input') as HTMLInputElement | null;
  if (leftInput && leftInput.value !== rawQuery) {
    leftInput.value = rawQuery;
  }

  const clearBtn = document.getElementById('leftbar_search_clear');
  if (clearBtn) {
    const hasSearch = q.length > 0;
    clearBtn.classList.toggle('hidden', !hasSearch);
    clearBtn.classList.toggle('flex', hasSearch);
  }

  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-post-card]'));
  if (cards.length === 0) return;

  let visibleCount = 0;
  for (const card of cards) {
    const haystack = (card.getAttribute('data-post-search') || '').toLowerCase();
    const categories = (card.getAttribute('data-post-categories') || '').split('|').filter(Boolean);
    const tags = (card.getAttribute('data-post-tags') || '').split('|').filter(Boolean);

    const matchQuery = !q || haystack.includes(q);
    const matchCategory = !cat || categories.includes(cat);
    const matchTag = !tag || tags.includes(tag);
    const matched = matchQuery && matchCategory && matchTag;

    card.classList.toggle('hidden', !matched);
    if (matched) visibleCount++;
  }

  const activeBanner = document.getElementById('argon-active-filter-bar');
  const activeLabel = document.getElementById('argon-active-filter-label');
  if (activeBanner && activeLabel) {
    const parts: string[] = [];
    if (cat) parts.push(`分类：${cat}`);
    if (tag) parts.push(`标签：#${tag}`);
    if (q) parts.push(`搜索：“${rawQuery.trim()}”`);
    const hasFilter = parts.length > 0;
    activeBanner.classList.toggle('hidden', !hasFilter);
    activeBanner.classList.toggle('flex', hasFilter);
    if (hasFilter) {
      activeLabel.textContent = `${parts.join(' · ')}（共 ${visibleCount} 篇）`;
    }
  }

  const emptyEl = document.getElementById('argon-search-empty');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', visibleCount > 0);
  }

  if (updateUrl && window.location.pathname === '/') {
    const url = new URL(window.location.href);
    url.search = '';
    if (cat) url.searchParams.set('category', cat);
    if (tag) url.searchParams.set('tag', tag);
    if (q) url.searchParams.set('q', rawQuery.trim());
    window.history.replaceState({}, '', url.toString());
  }
}

/* 7. Article Table of Contents Active Heading Highlight */
function initArticleToc() {
  if (tocObserver) {
    tocObserver.disconnect();
    tocObserver = null;
  }

  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'));
  if (tocLinks.length === 0) return;

  const setActiveSlug = (slug: string) => {
    tocLinks.forEach((link) => {
      const active = link.getAttribute('data-toc-link') === slug;
      link.classList.toggle('argon-accent-soft', active);
      link.classList.toggle('font-semibold', active);
      link.classList.toggle('text-[var(--themecolor)]', active);
    });
  };

  const headings = tocLinks
    .map((link) => {
      const slug = link.getAttribute('data-toc-link');
      return slug ? document.getElementById(slug) : null;
    })
    .filter((el): el is HTMLElement => Boolean(el));

  if (headings.length === 0) return;
  setActiveSlug(headings[0].id);

  tocObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((e) => e.isIntersecting);
      if (visible && visible.target.id) {
        setActiveSlug(visible.target.id);
      }
    },
    { rootMargin: '-80px 0px -68% 0px', threshold: 0.05 },
  );

  headings.forEach((h) => tocObserver?.observe(h));
}

/* 8. Per-Page Hydration on astro:page-load */
function initPageElements() {
  finishTopProgress();
  setDrawerOpen(false);
  setSettingsPopupOpen(false);
  syncScrollUI();
  syncSettingsAndTestUI();
  initBannerTyped();
  initArticleToc();

  const isHomepage = Boolean(document.querySelector('[data-post-card]'));
  const params = new URLSearchParams(window.location.search);

  if (isHomepage) {
    applyHomepageFilter(
      {
        category: params.get('category') || undefined,
        tag: params.get('tag') || undefined,
        query: params.get('q') || undefined,
      },
      false,
    );
  } else {
    syncNavbarSearchHasValue('');
  }

  // Top-right expanding navbar search form & input
  const navForm = document.getElementById('navbar_search_form') as HTMLFormElement | null;
  const navInput = document.getElementById('navbar_search_input') as HTMLInputElement | null;
  if (navInput && !navInput.dataset.bound) {
    navInput.dataset.bound = 'true';
    navInput.addEventListener('input', () => {
      syncNavbarSearchHasValue(navInput.value);
      if (document.querySelector('[data-post-card]')) {
        applyHomepageFilter({ query: navInput.value }, true);
      }
    });
  }
  if (navForm && !navForm.dataset.bound) {
    navForm.dataset.bound = 'true';
    navForm.addEventListener('submit', (e) => {
      const q = (navInput?.value || '').trim();
      if (document.querySelector('[data-post-card]')) {
        e.preventDefault();
        applyHomepageFilter({ query: q }, true);
        document.getElementById('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
      } else if (!q) {
        e.preventDefault();
      }
    });
  }

  // Leftbar search input
  const searchInput = document.getElementById('leftbar_search_input') as HTMLInputElement | null;
  if (searchInput && !searchInput.dataset.bound) {
    searchInput.dataset.bound = 'true';
    searchInput.addEventListener('input', () => {
      if (document.querySelector('[data-post-card]')) {
        applyHomepageFilter({ query: searchInput.value }, true);
      }
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !document.querySelector('[data-post-card]')) {
        const q = searchInput.value.trim();
        if (q) {
          window.location.href = `/?q=${encodeURIComponent(q)}`;
        }
      }
    });
  }

  const clearBtn = document.getElementById('leftbar_search_clear');
  if (clearBtn && !clearBtn.dataset.bound) {
    clearBtn.dataset.bound = 'true';
    clearBtn.addEventListener('click', () => {
      applyHomepageFilter({}, true);
    });
  }

  // Mobile navbar hamburger
  const mobileBtn = document.getElementById('navbar-mobile-toggle');
  const mobilePanel = document.getElementById('navbar-mobile-panel');
  const header = document.getElementById('navbar-main');
  if (mobileBtn && mobilePanel && header && !mobileBtn.dataset.bound) {
    mobileBtn.dataset.bound = 'true';
    const setMobileOpen = (open: boolean) => {
      mobileBtn.setAttribute('aria-expanded', String(open));
      mobilePanel.classList.toggle('hidden', !open);
      header.classList.toggle('navbar-menu-open', open);
      mobileBtn.querySelector('.mobile-icon-bars')?.classList.toggle('hidden', open);
      mobileBtn.querySelector('.mobile-icon-close')?.classList.toggle('hidden', !open);
    };
    mobileBtn.addEventListener('click', () => {
      setMobileOpen(mobileBtn.getAttribute('aria-expanded') !== 'true');
    });
    mobilePanel.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMobileOpen(false));
    });
  }

  // Leftbar TOC / Overview tabs (on singular post pages)
  const leftbarTabs = document.getElementById('leftbar_part2_inner_nav');
  if (leftbarTabs && !leftbarTabs.dataset.bound) {
    leftbarTabs.dataset.bound = 'true';
    const tabs = leftbarTabs.querySelectorAll<HTMLButtonElement>('[data-leftbar-tab]');
    const panels = document.querySelectorAll<HTMLElement>('#leftbar_part2 [data-leftbar-panel]');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-leftbar-tab');
        tabs.forEach((t) => {
          const selected = t.getAttribute('data-leftbar-tab') === target;
          t.setAttribute('aria-selected', String(selected));
          t.classList.toggle('border-[var(--themecolor)]', selected);
          t.classList.toggle('text-[var(--themecolor)]', selected);
          t.classList.toggle('border-transparent', !selected);
          t.classList.toggle('text-[var(--argon-text-muted)]', !selected);
        });
        panels.forEach((p) => {
          p.classList.toggle('hidden', p.getAttribute('data-leftbar-panel') !== target);
        });
      });
    });
  }

  // Popup checkbox / color input bindings
  const amoledCheckbox = document.getElementById('argon-amoled-toggle') as HTMLInputElement | null;
  if (amoledCheckbox && !amoledCheckbox.dataset.bound) {
    amoledCheckbox.dataset.bound = 'true';
    amoledCheckbox.addEventListener('change', () => {
      safeSet('argon-amoled-dark', String(amoledCheckbox.checked));
      if (amoledCheckbox.checked && !document.documentElement.classList.contains('darkmode')) {
        safeSet('argon-color-mode', 'dark');
      }
      applyPrefs();
    });
  }

  const colorInput = document.getElementById('argon-custom-color-input') as HTMLInputElement | null;
  if (colorInput && !colorInput.dataset.bound) {
    colorInput.dataset.bound = 'true';
    colorInput.addEventListener('input', () => {
      if (/^#[0-9a-f]{6}$/i.test(colorInput.value)) {
        safeSet('argon-primary-color', colorInput.value);
        applyPrefs();
      }
    });
  }

  const testColorInput = document.getElementById('argon-test-color-input') as HTMLInputElement | null;
  if (testColorInput && !testColorInput.dataset.bound) {
    testColorInput.dataset.bound = 'true';
    testColorInput.addEventListener('input', () => {
      if (/^#[0-9a-f]{6}$/i.test(testColorInput.value)) {
        updateDevOverrides({ primaryColor: testColorInput.value });
      }
    });
  }
}

/* 9. Single Global Delegated Event Binding */
export function setupArgonClient() {
  if (window.__argonClientInitialized) return;
  window.__argonClientInitialized = true;

  window.addEventListener('scroll', syncScrollUI, { passive: true });
  window.addEventListener('argon:state-change', syncSettingsAndTestUI);

  document.addEventListener('astro:before-preparation', startTopProgress);
  document.addEventListener('astro:before-swap', () => {
    destroyBannerTyped();
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    setTestSwitcherOpen(false);
    if (tocObserver) {
      tocObserver.disconnect();
      tocObserver = null;
    }
  });
  document.addEventListener('astro:page-load', initPageElements);

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // 1. Visitor Settings Popup toggle & outside-click close
    const popup = document.getElementById('fabtn_blog_settings_popup');
    if (target.closest('#fabtn_toggle_blog_settings_popup') && popup) {
      e.stopPropagation();
      setSettingsPopupOpen(popup.getAttribute('data-open') !== 'true');
      return;
    }
    if (popup?.getAttribute('data-open') === 'true' && !target.closest('#fabtn_blog_settings_popup')) {
      setSettingsPopupOpen(false);
    }

    // 2. Bottom-Left Dev Test Switcher toggle & outside-click close
    const testPanel = document.getElementById('argon-test-switcher-panel');
    if (target.closest('#argon-test-switcher-btn') && testPanel) {
      e.stopPropagation();
      setTestSwitcherOpen(testPanel.getAttribute('data-open') !== 'true');
      return;
    }
    if (target.closest('#argon-test-switcher-close')) {
      setTestSwitcherOpen(false);
      return;
    }
    if (
      testPanel?.getAttribute('data-open') === 'true' &&
      !target.closest('#argon-test-switcher')
    ) {
      setTestSwitcherOpen(false);
    }

    // 3. Sidebar Drawer triggers & close
    if (target.closest('#fabtn_open_sidebar') || target.closest('#argon-test-drawer-btn')) {
      setDrawerOpen(!document.documentElement.classList.contains('argon-drawer-open'));
      return;
    }
    if (
      target.closest('#argon-drawer-backdrop') ||
      target.closest('#leftbar-drawer-close') ||
      (document.documentElement.classList.contains('argon-drawer-open') &&
        target.closest('#leftbar a'))
    ) {
      setDrawerOpen(false);
    }

    if (target.closest('#fabtn_back_to_top')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 4. Visitor settings controls
    const colorModeBtn = target.closest<HTMLButtonElement>('[data-setting-colormode]');
    if (colorModeBtn) {
      const val = colorModeBtn.getAttribute('data-setting-colormode');
      if (val) {
        safeSet('argon-color-mode', val);
        applyPrefs();
      }
      return;
    }

    const fontBtn = target.closest<HTMLButtonElement>('[data-setting-font]');
    if (fontBtn) {
      const val = fontBtn.getAttribute('data-setting-font');
      if (val) {
        safeSet('argon-font', val);
        applyPrefs();
      }
      return;
    }

    const shadowBtn = target.closest<HTMLButtonElement>('[data-setting-shadow]');
    if (shadowBtn) {
      const val = shadowBtn.getAttribute('data-setting-shadow');
      if (val) {
        safeSet('argon-card-shadow', val);
        applyPrefs();
      }
      return;
    }

    const filterBtn = target.closest<HTMLButtonElement>('[data-setting-filter]');
    if (filterBtn) {
      const val = filterBtn.getAttribute('data-setting-filter');
      if (val) {
        safeSet('argon-filter', val);
        applyPrefs();
      }
      return;
    }

    const swatchBtn = target.closest<HTMLButtonElement>('[data-setting-color]');
    if (swatchBtn) {
      const hex = swatchBtn.getAttribute('data-setting-color');
      if (hex) {
        safeSet('argon-primary-color', hex);
        applyPrefs();
      }
      return;
    }

    // 5. Dev Test Switcher controls
    const testLayoutBtn = target.closest<HTMLButtonElement>('[data-test-layout]');
    if (testLayoutBtn) {
      const val = testLayoutBtn.getAttribute('data-test-layout');
      if (val) updateDevOverrides({ layoutMode: val });
      return;
    }

    const testColsBtn = target.closest<HTMLButtonElement>('[data-test-cols]');
    if (testColsBtn) {
      const val = testColsBtn.getAttribute('data-test-cols');
      if (val) updateDevOverrides({ postColumns: val });
      return;
    }

    const testWaveBtn = target.closest<HTMLButtonElement>('[data-test-wave]');
    if (testWaveBtn) {
      updateDevOverrides({ hideWave: testWaveBtn.getAttribute('data-test-wave') === 'hide' });
      return;
    }

    const testFrostedBtn = target.closest<HTMLButtonElement>('[data-test-frosted]');
    if (testFrostedBtn) {
      updateDevOverrides({ frostedGlass: testFrostedBtn.getAttribute('data-test-frosted') === 'true' });
      return;
    }

    const testRadiusBtn = target.closest<HTMLButtonElement>('[data-test-radius]');
    if (testRadiusBtn) {
      const num = Number(testRadiusBtn.getAttribute('data-test-radius'));
      if (!Number.isNaN(num)) updateDevOverrides({ cardRadius: num });
      return;
    }

    const testColorBtn = target.closest<HTMLButtonElement>('[data-test-color]');
    if (testColorBtn) {
      const hex = testColorBtn.getAttribute('data-test-color');
      if (hex) updateDevOverrides({ primaryColor: hex });
      return;
    }

    const testColorModeBtn = target.closest<HTMLButtonElement>('[data-test-colormode]');
    if (testColorModeBtn) {
      const val = testColorModeBtn.getAttribute('data-test-colormode');
      if (val === 'amoled') {
        safeSet('argon-color-mode', 'dark');
        safeSet('argon-amoled-dark', 'true');
      } else if (val) {
        safeSet('argon-color-mode', val);
        safeSet('argon-amoled-dark', 'false');
      }
      applyPrefs();
      return;
    }

    if (target.closest('#argon-test-reset-btn')) {
      resetAllPreferences();
      return;
    }

    // 6. Homepage taxonomy & search filter reset
    if (target.closest('[data-argon-reset-filter]')) {
      applyHomepageFilter({}, true);
      return;
    }

    const catBtn = target.closest<HTMLElement>('[data-argon-filter-category]');
    if (catBtn) {
      const cat = catBtn.getAttribute('data-argon-filter-category') || '';
      if (document.querySelector('[data-post-card]')) {
        e.preventDefault();
        applyHomepageFilter({ category: cat }, true);
        document.getElementById('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    const tagBtn = target.closest<HTMLElement>('[data-argon-filter-tag]');
    if (tagBtn) {
      const tag = tagBtn.getAttribute('data-argon-filter-tag') || '';
      if (document.querySelector('[data-post-card]')) {
        e.preventDefault();
        applyHomepageFilter({ tag }, true);
        document.getElementById('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setDrawerOpen(false);
      setSettingsPopupOpen(false);
      setTestSwitcherOpen(false);
    }
  });
}

setupArgonClient();
