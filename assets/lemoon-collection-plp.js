(() => {
  if (window.lemoonCollectionPlpReady) return;
  window.lemoonCollectionPlpReady = true;

  const storageKey = 'lemoon-plp-mobile-columns';
  const initialized = new WeakSet();
  const pageLayouts = new WeakMap();
  let resetToReopen = null;

  window.lemoonSelectProductPage = (container, mobileHtml) => {
    const current = container.querySelector('[data-plp-page-size]');
    if (!current) return;
    if (mobileHtml !== undefined) {
      pageLayouts.set(container, { desktop: current.outerHTML, mobile: mobileHtml, mode: 'desktop' });
    }
    const layouts = pageLayouts.get(container);
    if (!layouts) return;
    const mode = window.matchMedia('(max-width: 749px)').matches ? 'mobile' : 'desktop';
    if (mode === layouts.mode) return;
    const template = document.createElement('template');
    template.innerHTML = layouts[mode];
    const page = template.content.firstElementChild;
    if (!page) return;
    page.querySelectorAll('.scroll-trigger').forEach((item) => {
      item.classList.remove('scroll-trigger--offscreen');
      item.classList.add('scroll-trigger--cancel');
    });
    current.replaceWith(page);
    layouts.mode = mode;
    const lastPage = Number(page.dataset.plpPageCount);
    const url = new URL(window.location.href);
    if (lastPage > 0 && Number(url.searchParams.get('page') || 1) > lastPage) {
      url.searchParams.set('page', String(lastPage));
      window.location.replace(url.href);
    }
  };

  const syncSidebar = (root) => {
    const body = root.querySelector('.lemoon-plp-sidebar-body');
    const header = root.querySelector('.lemoon-plp-sidebar-header');
    if (!body || !header) return;
    const updateShadow = () => {
      header.classList.toggle('lemoon-plp-sidebar-header--scrolled', body.scrollTop > 0);
      body.parentElement.classList.toggle('lemoon-plp-sidebar--more-below', body.scrollHeight - body.clientHeight - body.scrollTop > 1);
    };
    if (!body.dataset.scrollBound) {
      body.dataset.scrollBound = 'true';
      body.addEventListener('scroll', updateShadow, { passive: true });
      const observer = new ResizeObserver(updateShadow);
      observer.observe(body);
      if (body.firstElementChild) observer.observe(body.firstElementChild);
    }
    updateShadow();
  };

  const syncSort = (root) => {
    const select = root.querySelector('#SortBy');
    const menu = root.querySelector('[data-sort-menu]');
    if (!select || !menu) return;
    if (!menu.dataset.bound) {
      menu.dataset.bound = 'true';
      menu.addEventListener('toggle', () => menu.querySelector('summary').setAttribute('aria-expanded', String(menu.open)));
    }
    menu.querySelector('[data-sort-label]').textContent = `${root.dataset.sortPrefix} ${select.selectedOptions[0]?.textContent || ''}`;
    const list = menu.querySelector('[data-sort-options]');
    list.replaceChildren(...Array.from(select.options, (option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(option.selected));
      button.dataset.sortValue = option.value;
      button.textContent = option.textContent;
      return button;
    }));
    menu.closest('.sorting').classList.add('lemoon-sort-enhanced');
  };

  const applyView = (root, columns) => {
    root.dataset.columns = columns;
    root.style.setProperty('--plp-mobile-columns', columns);
    const toggle = root.querySelector('[data-grid-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(columns === '1'));
      toggle.setAttribute('aria-label', columns === '1' ? toggle.dataset.labelTwo : toggle.dataset.labelOne);
    }
  };

  const setFilterVisibility = (root, visible) => {
    root.classList.toggle('lemoon-plp--filters-hidden', !visible);
    const toggle = root.querySelector('[data-filter-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(visible));
      toggle.querySelector('span').textContent = visible ? toggle.dataset.labelHide : toggle.dataset.labelShow;
    }
    const sidebar = root.querySelector('#main-collection-filters');
    if (sidebar && window.matchMedia('(min-width: 750px)').matches) sidebar.inert = !visible;
  };

  const syncStyleSelections = (root, searchParams) => {
    const grid = root.querySelector('#ProductGridContainer');
    const applied = grid?.querySelector('.lemoon-applied-filters');
    if (!applied) return;
    grid.querySelectorAll('[data-plp-supplemental]').forEach((node) => node.remove());
    const current = new URL(window.location.href);
    // Cached sections finish rendering before their history update.
    current.search = searchParams;
    const native = [...applied.querySelectorAll('.lemoon-filter-pill[data-filter-param]')];
    const hasNative = (name, value) => native.some((chip) => chip.dataset.filterParam === name && chip.dataset.filterValue === value);
    const dictionary = grid.querySelector('template[data-plp-style-options]');
    if (dictionary?.dataset.dictionaryComplete === 'true') {
      const seen = new Set();
      dictionary.content.querySelectorAll('.lemoon-filter-pill[data-filter-param][data-filter-value]').forEach((option) => {
        const { filterParam: name, filterValue: value } = option.dataset;
        const key = `${name}\0${value}`;
        if (!/^filter\.v\.m\.custom\.style_filter_(color|finish|pattern|transparency|use|presence)$/.test(name)
          || !/^gid:\/\/shopify\/Metaobject\/[1-9]\d*$/.test(value)
          || !current.searchParams.getAll(name).includes(value) || hasNative(name, value) || seen.has(key)) return;
        seen.add(key);
        const chip = option.parentElement.cloneNode(true);
        applied.insertBefore(chip, applied.querySelector('.lemoon-filter-reset'));
        const marker = document.createElement('span');
        marker.hidden = true;
        marker.dataset.plpSupplemental = '';
        marker.dataset.plpActiveOption = '';
        marker.dataset.filterParam = name;
        marker.dataset.filterValue = value;
        grid.append(marker);
      });
    }
    applied.querySelectorAll('.lemoon-filter-pill[data-filter-param]').forEach((chip) => {
      const { filterParam: name, filterValue: value, filterSecondaryParam: secondary } = chip.dataset;
      const destination = new URL(current.href);
      const remaining = destination.searchParams.getAll(name).filter((item) => item !== value);
      destination.searchParams.delete(name);
      if (!chip.hasAttribute('data-filter-remove-all')) remaining.forEach((item) => destination.searchParams.append(name, item));
      if (secondary) destination.searchParams.delete(secondary);
      destination.searchParams.delete('page');
      chip.href = `${destination.pathname}${destination.search}`;
    });
    const hasPills = Boolean(applied.querySelector('.lemoon-filter-pill'));
    applied.hidden = !hasPills;
    applied.style.display = hasPills ? '' : 'none';
    const state = grid.querySelector('[data-plp-has-active-filters]');
    if (state) state.dataset.plpHasActiveFilters = String(hasPills || Boolean(grid.querySelector('[data-plp-active-option]:not([data-plp-supplemental])')));
  };

  const sync = (root, searchParams = window.location.search) => {
    syncStyleSelections(root, searchParams);
    syncSidebar(root);
    syncSort(root);
    const appliedCount = root.querySelectorAll('#ProductGridContainer .lemoon-filter-pill').length;
    const badge = root.querySelector('[data-applied-filter-count]');
    if (badge) {
      badge.textContent = appliedCount;
      badge.hidden = appliedCount === 0;
    }
    const reset = root.querySelector('[data-clear-filters]');
    if (reset) {
      const hasFilters = root.querySelector('#ProductGridContainer [data-plp-has-active-filters]')?.dataset.plpHasActiveFilters === 'true';
      if (hasFilters) {
        const url = new URL(root.dataset.collectionUrl, window.location.origin);
        const sort = root.querySelector('#SortBy')?.value;
        if (sort) url.searchParams.set('sort_by', sort);
        reset.href = url.href;
        reset.removeAttribute('aria-disabled');
        reset.removeAttribute('tabindex');
      } else {
        reset.removeAttribute('href');
        reset.setAttribute('aria-disabled', 'true');
        reset.setAttribute('tabindex', '-1');
      }
    }
    const results = root.querySelector('[data-mobile-results]');
    if (results) results.textContent = results.dataset.label.replace('__COUNT__', root.querySelector('#ProductCount')?.dataset.productCount || '0');
    const viewResults = root.querySelector('[data-view-results]');
    if (viewResults) {
      const count = root.querySelector('#ProductCount')?.dataset.productCount || '0';
      viewResults.textContent = count === '1' ? viewResults.dataset.labelOne : viewResults.dataset.label.replace('__COUNT__', count);
    }
    const mobileSort = root.querySelector('#FacetFiltersFormMobile input[name="sort_by"]');
    if (mobileSort) mobileSort.value = root.querySelector('#SortBy')?.value || mobileSort.value;
  };

  const init = () => {
    document.querySelectorAll('.lemoon-plp').forEach((root) => {
      const destination = new URL(root.dataset.collectionUrl, window.location.origin);
      destination.search = window.location.search;
      const nativeFrames = JSON.parse(root.dataset.nativeFrameFilters || '{}');
      let translated = false;
      let tagLinkTranslated = false;
      for (const axis of ['shape', 'material']) {
        const legacy = 'filter.p.m.custom.frame_' + axis;
        const values = destination.searchParams.getAll(legacy);
        if (axis === 'shape' && root.dataset.legacyShape && !values.length)
          values.push(root.dataset.legacyShape);
        const native = nativeFrames[axis];
        const converted = native && values.map(value => native.values[value.toLowerCase()]);
        if (converted?.length && converted.every(Boolean)) {
          for (const value of converted)
            if (!destination.searchParams.getAll(native.param).includes(value))
              destination.searchParams.append(native.param, value);
          destination.searchParams.delete(legacy);
          translated = true;
        } else if (axis === 'shape' && root.dataset.legacyShape && values.length && (!native || native.legacyAvailable)) {
          if (!destination.searchParams.has(legacy)) destination.searchParams.set(legacy, values[0]);
          tagLinkTranslated = true;
        }
      }
      if (translated || tagLinkTranslated) {
        destination.searchParams.delete('page');
        for (const key of ['filter.v.price.gte', 'filter.v.price.lte'])
          if (!destination.searchParams.get(key)) destination.searchParams.delete(key);
        window.location.replace(destination.href);
        return;
      }
      if (initialized.has(root)) return;
      initialized.add(root);
      root.addEventListener('click', (event) => {
        const reset = event.target.closest('[data-clear-filters]');
        if (reset?.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        if (event.target.closest('.lemoon-filter-reset a')
          && window.matchMedia('(min-width: 750px)').matches
          && root.classList.contains('lemoon-plp--filters-hidden')) {
          resetToReopen = { root, requestId: null };
        }
      }, true);
      const mobilePage = root.closest('collection-component').querySelector('[data-plp-mobile-grid]');
      if (mobilePage) window.lemoonSelectProductPage(root.querySelector('#ProductGridContainer'), mobilePage.innerHTML);
      let columns = root.dataset.defaultColumns === '1' ? '1' : '2';
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved === '1' || saved === '2') columns = saved;
      } catch (_) { /* Use the configured view when browser storage is unavailable. */ }
      applyView(root, columns);
      const drawer = root.querySelector('menu-drawer.mobile-facets__wrapper');
      const slot = root.querySelector('.lemoon-plp-drawer-slot');
      if (drawer && slot) slot.append(drawer);
      sync(root);
    });
  };

  document.addEventListener('click', (event) => {
    const filterToggle = event.target.closest('[data-filter-toggle]');
    if (filterToggle) {
      const root = filterToggle.closest('.lemoon-plp');
      setFilterVisibility(root, root.classList.contains('lemoon-plp--filters-hidden'));
      return;
    }
    const sortOption = event.target.closest('[data-sort-value]');
    if (sortOption) {
      const root = sortOption.closest('.lemoon-plp');
      const select = root.querySelector('#SortBy');
      select.value = sortOption.dataset.sortValue;
      const menu = sortOption.closest('[data-sort-menu]');
      menu.open = false;
      menu.querySelector('summary').focus();
      sync(root);
      select.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    document.querySelectorAll('[data-sort-menu][open]').forEach((menu) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
    const toggle = event.target.closest('[data-grid-toggle]');
    if (!toggle) return;
    const root = toggle.closest('.lemoon-plp');
    const columns = root.dataset.columns === '1' ? '2' : '1';
    applyView(root, columns);
    try { window.localStorage.setItem(storageKey, columns); } catch (_) { /* Keep the in-memory preference. */ }
    if (window.matchMedia('(max-width: 749px)').matches) {
      const toolbar = root.querySelector('.lemoon-plp-toolbar');
      const offset = parseFloat(getComputedStyle(toolbar).top) || 0;
      toggle.focus({ preventScroll: true });
      window.scrollTo({ top: window.scrollY + toolbar.getBoundingClientRect().top - offset, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  });

  document.addEventListener('input', (event) => {
    if (event.target.id !== 'SortBy') return;
    const root = event.target.closest('.lemoon-plp');
    if (root) {
      const selected = new URLSearchParams(window.location.search);
      selected.set('sort_by', event.target.value);
      sync(root, selected.toString());
    }
  });
  document.addEventListener('lemoon:facets-start', (event) => {
    if (resetToReopen?.requestId === null) resetToReopen.requestId = event.detail?.requestId;
    else resetToReopen = null;
  });
  document.addEventListener('lemoon:facets-updated', (event) => {
    document.querySelectorAll('.lemoon-plp').forEach((root) => sync(root, event.detail?.searchParams));
    if (resetToReopen?.requestId !== event.detail?.requestId) return;
    const { root } = resetToReopen;
    resetToReopen = null;
    if (root.isConnected && root.querySelector('#ProductGridContainer [data-plp-has-active-filters]')?.dataset.plpHasActiveFilters === 'false') {
      setFilterVisibility(root, true);
    }
  });
  document.addEventListener('lemoon:facets-failed', (event) => {
    if (resetToReopen?.requestId === event.detail?.requestId) resetToReopen = null;
    document.querySelectorAll('.lemoon-plp').forEach((root) => sync(root));
  });
  document.addEventListener('keydown', (event) => {
    const menu = event.target.closest('[data-sort-menu]');
    if (!menu) return;
    if (event.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    menu.open = true;
    const options = Array.from(menu.querySelectorAll('[data-sort-value]'));
    let index = options.indexOf(document.activeElement);
    if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = options.length - 1;
    else index = (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[index]?.focus();
  });
  window.addEventListener('resize', () => {
    document.querySelectorAll('.lemoon-plp').forEach((root) => {
      window.lemoonSelectProductPage(root.querySelector('#ProductGridContainer'));
      const sidebar = root.querySelector('#main-collection-filters');
      if (sidebar) sidebar.inert = window.matchMedia('(min-width: 750px)').matches && root.classList.contains('lemoon-plp--filters-hidden');
    });
  });
  document.addEventListener('shopify:section:load', init);
  document.addEventListener('DOMContentLoaded', init);
  init();
})();
