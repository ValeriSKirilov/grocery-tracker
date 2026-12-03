/* ==========================================================================
   Колко струва — UI слой (рендериране, събития, теми, графики, избор на
   конкретни продукти и магазини, готови кошници и пояснения при сравнение).
   Зависи от js/demo-data.js и js/core.js (window.SB).
   ========================================================================== */
(() => {
  "use strict";

  const SB = window.SB;
  const {
    state,
    rt,
    hooks,
    clone,
    clamp,
    norm,
    ts,
    eur,
    signedEur,
    fmtPct,
    pct0,
    plural,
    mapLimit,
    makeItemKey,
    isSpecificItem,
    displayChain,
    chainColor,
    smartShortName,
    resolveTemplateItemsWithCheapest,
    MAX_BUDGET,
    saveState,
    cleanBudget,
    cleanItems,
    clearCityProductsCache,
    connect,
    sanitizeState,
    normResult,
    Data,
    getCityProducts,
    getHistory,
    hasPromo,
    deriveView,
    cheapestFor,
    analyzeHistory,
    verdictFor,
    computeTrend,
    computeMarketTrend,
  } = SB;

  /* ───────────────────────── DOM helpers ───────────────────────── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) =>
    String(v == null ? "" : v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const REDUCED = !!(
    window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const mobileMQ = window.matchMedia
    ? matchMedia("(max-width: 1080px)")
    : { matches: false };

  const catalog = {
    rows: [],
    byProductKey: new Map(),
    categoryIndex: [],
    loading: false,
    loaded: false,
    error: false,
    query: "",
    group: "all",
    shown: 12,
    requestId: 0,
    productSearchText: new WeakMap(),
    expandedStores: new Set(),
    expandedChainGroups: new Set(),
    collapsedGroups: new Set(),
    storeSortByCategory: new Map(),
  };
  const CATALOG_DEFAULT_OFFERS = 3;
  const CATALOG_DEFAULT_STORES = 5;

  const picker = {
    categoryId: null,
    replaceItemKey: null,
    products: [],
    loading: false,
    error: false,
    query: "",
    chain: "all",
    sort: "price-asc",
    requestId: 0,
  };

  let addComboRef = null;
  let cityProductsWarming = false;
  let templateLoading = false;
  let booted = false;

  /* ───────────────────────── icons ───────────────────────── */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash:
      '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    "chevron-up": '<path d="m18 15-6-6-6 6"/>',
    alert:
      '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><path d="M7 7h.01"/>',
    "trend-up": '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    "trend-down": '<path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    download:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    printer:
      '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    refresh:
      '<path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/><path d="M3 12A9 9 0 0 1 18.5 5.7L21 8"/><path d="M21 3v5h-5"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
    sparkles:
      '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v4M17 5h4"/>',
    wallet:
      '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="17" cy="14" r="1"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    "list-check": '<path d="m3 6 2 2 4-4M3 14l2 2 4-4M13 7h8M13 15h8"/>',
    bars: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    sliders:
      '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  };
  const icon = (name, size = 18) =>
    `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  const hydrateIcons = (root) =>
    $$("[data-icon]", root).forEach((el) => {
      if (!el.firstChild)
        el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 18);
    });

  /* ───────────────────────── помощници за имена и аватари ───────────────────────── */
  const avatar = (rawName) => {
    const clean = displayChain(rawName);
    const letter = String(clean || rawName)
      .trim()
      .slice(0, 1)
      .toUpperCase();
    return `<span class="chain-av" style="--c:${chainColor(rawName)}" aria-hidden="true">${esc(letter)}</span>`;
  };
  const chainTitleAttr = (rawName) => {
    const clean = displayChain(rawName);
    return clean !== rawName ? ` title="${esc(rawName)}"` : "";
  };

  const catOf = (id) => rt.catById.get(id) || rt.knownCats.get(id);
  const catName = (id) => (catOf(id) ? catOf(id).name : `Категория #${id}`);
  const catGroup = (id) => (catOf(id) ? catOf(id).group : "Други");
  const cityName = () =>
    (rt.settlementByCode.get(state.ekatte_code) || {}).name ||
    state.ekatte_code;
  const countLabel = (n, one, many) => `${n} ${plural(n, one, many)}`;

  const findBasketItem = (itemKey) =>
    state.items.find((i) => i.item_key === itemKey) || null;
  const basketItemTitle = (it) =>
    it && isSpecificItem(it) && it.product_name
      ? it.product_name
      : catName(it ? it.category_id : 0);

  const productEffectivePrice = (p) => {
    const reg = Number(p && p.regular_price) || 0;
    const promo =
      p && p.promo_price != null && Number(p.promo_price) < reg
        ? Number(p.promo_price)
        : null;
    if (state.include_promos && promo != null) return promo;
    return reg;
  };

  const tableMapForItem = (v, itemKey, catId) => {
    if (!v || !v.table) return null;
    if (itemKey && v.table.has(itemKey)) return v.table.get(itemKey);
    if (catId != null && v.table.has(`c:${catId}`))
      return v.table.get(`c:${catId}`);
    return null;
  };

  /* ───────────────────────── 6 теми + размер на шрифта (А+) ───────────────────────── */
  const THEME_KEY = "grocery-tracker-theme";
  const FONT_KEY = "grocery-tracker-font";

  const THEMES = [
    {
      id: "emerald",
      name: "Изумруд",
      sub: "Свежа светла",
      meta: "#f4f7f5",
      dots: ["#f4f7f5", "#059669", "#064e3b"],
    },
    {
      id: "ocean",
      name: "Океан",
      sub: "Синя светла",
      meta: "#f1f5fb",
      dots: ["#f1f5fb", "#2563eb", "#102563"],
    },
    {
      id: "crimson",
      name: "Бордо",
      sub: "Червена светла",
      meta: "#faf4f5",
      dots: ["#faf4f5", "#be123c", "#5c0d23"],
    },
    {
      id: "warm",
      name: "Топъл крем",
      sub: "Мека светла",
      meta: "#faf2df",
      dots: ["#faf2df", "#c25e18", "#1a2236"],
    },
    {
      id: "dark",
      name: "Нощ",
      sub: "Тъмна зелена",
      meta: "#090f0d",
      dots: ["#090f0d", "#34d399", "#047857"],
    },
    {
      id: "midnight",
      name: "Полунощ",
      sub: "Тъмна синя",
      meta: "#0b101d",
      dots: ["#0b101d", "#60a5fa", "#1d4ed8"],
    },
  ];
  const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));

  const FONTS = [
    {
      id: "normal",
      badge: "А+",
      label: "Нормален",
      toast: "Нормален размер на текста",
    },
    {
      id: "large",
      badge: "А+",
      label: "Едър",
      toast: "Едър текст (по-лесно четене)",
    },
    {
      id: "xlarge",
      badge: "А++",
      label: "Много едър",
      toast: "Много едър текст",
    },
  ];

  let currentTheme = document.documentElement.dataset.theme || "emerald";
  if (!THEME_BY_ID.has(currentTheme)) currentTheme = "emerald";

  let currentFont = document.documentElement.dataset.font || "normal";
  if (!FONTS.some((f) => f.id === currentFont)) currentFont = "normal";

  function renderThemeMenu() {
    const grid = $("#theme-grid");
    if (!grid) return;
    grid.innerHTML = THEMES.map((t) => {
      const active = t.id === currentTheme;
      return `<button type="button" class="theme-opt" role="menuitemradio" aria-checked="${active}" data-theme-id="${t.id}">
        <span class="theme-opt-top">
          <span class="theme-dots">${t.dots.map((c) => `<i style="background:${c}"></i>`).join("")}</span>
          <span class="theme-opt-check">${icon("check", 14)}</span>
        </span>
        <span class="theme-opt-name">${esc(t.name)}</span>
        <span class="theme-opt-sub">${esc(t.sub)}</span>
      </button>`;
    }).join("");
  }

  function applyTheme(id, notify = false) {
    if (!THEME_BY_ID.has(id)) id = "emerald";
    currentTheme = id;
    document.documentElement.dataset.theme = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch (_) {
      /* ignore */
    }
    const t = THEME_BY_ID.get(id);
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t.meta);
    const lbl = $("#theme-label");
    if (lbl) lbl.textContent = t.name;
    renderThemeMenu();
    if (booted && state.tab === "history") drawHistory();
    if (notify) toast(`Тема: ${t.name}`);
  }

  function setThemeMenuOpen(open) {
    const menu = $("#theme-menu");
    const btn = $("#theme-toggle");
    if (!menu || !btn) return;
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }

  function applyFont(id, notify = false) {
    const spec = FONTS.find((f) => f.id === id) || FONTS[0];
    currentFont = spec.id;
    document.documentElement.dataset.font = spec.id;
    try {
      localStorage.setItem(FONT_KEY, spec.id);
    } catch (_) {
      /* ignore */
    }
    const btn = $("#font-toggle");
    if (btn) {
      btn.dataset.active = String(spec.id !== "normal");
      btn.setAttribute(
        "aria-label",
        `Размер на текста: ${spec.label}. Натисни за смяна.`,
      );
      btn.title = `Размер на текста: ${spec.label} (натисни за смяна)`;
    }
    const badge = $("#font-badge");
    if (badge) badge.textContent = spec.badge;
    const lbl = $("#font-label");
    if (lbl) lbl.textContent = spec.id === "normal" ? "Текст" : spec.label;
    if (booted && state.tab === "history") drawHistory();
    if (notify) toast(spec.toast);
  }

  function cycleFont() {
    const idx = FONTS.findIndex((f) => f.id === currentFont);
    const next = FONTS[(idx + 1) % FONTS.length];
    applyFont(next.id, true);
  }

  /* ───────────────────────── toast & utilities ───────────────────────── */
  function toast(msg, opts = {}) {
    const box = $("#toasts");
    const el = document.createElement("div");
    el.className = "toast" + (opts.type === "warn" ? " warn" : "");
    el.setAttribute("role", "status");
    el.innerHTML = `<span>${esc(msg)}</span>`;
    const dismiss = () => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 260);
    };
    if (opts.action) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = opts.action.label;
      b.addEventListener("click", () => {
        opts.action.fn();
        dismiss();
      });
      el.appendChild(b);
    }
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(dismiss, opts.action ? 7000 : 3600);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (_e) {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  function animateMoney(el, from, to) {
    if (!el) return;
    cancelAnimationFrame(el._raf);
    if (REDUCED || from == null || Math.abs(from - to) < 0.005) {
      el.textContent = eur(to);
      return;
    }
    const t0 = performance.now();
    const dur = 480;
    el.textContent = eur(from);
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = eur(from + (to - from) * e);
      if (p < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  function sparkline(vals, up) {
    if (!vals || vals.length < 2) return "";
    const w = 120;
    const h = 34;
    const min = Math.min.apply(null, vals);
    const max = Math.max.apply(null, vals);
    const span = max - min || 1;
    const pts = vals.map((v, i) => [
      (i / (vals.length - 1)) * w,
      h - 4 - ((v - min) / span) * (h - 8),
    ]);
    const d = pts
      .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
      .join(" ");
    return `<svg class="spark${up ? " up" : ""}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="spark-area" d="${d} L${w} ${h} L0 ${h} Z"/><path class="spark-line" d="${d}"/></svg>`;
  }

  /* ───────────────────────── Floating combobox (never clipped by scroll) ───────────────────────── */
  function createCombo({
    input,
    list,
    getOptions,
    onPick,
    onFocus,
    keepOpen = false,
  }) {
    let opts = [];
    let active = -1;
    let open = false;

    const place = () => {
      if (!open) return;
      const r = input.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const spaceBelow = vh - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxH = Math.max(
        140,
        Math.min(320, openUp ? spaceAbove : spaceBelow),
      );
      list.style.left = `${Math.max(8, Math.min(r.left, vw - r.width - 8))}px`;
      list.style.width = `${Math.min(r.width, vw - 16)}px`;
      list.style.maxHeight = `${maxH}px`;
      if (openUp) {
        list.style.top = "auto";
        list.style.bottom = `${vh - r.top + 6}px`;
      } else {
        list.style.bottom = "auto";
        list.style.top = `${r.bottom + 6}px`;
      }
    };

    const setOpen = (v) => {
      open = v;
      list.hidden = !v;
      input.setAttribute("aria-expanded", String(v));
      if (v) place();
      else input.removeAttribute("aria-activedescendant");
    };

    const render = () => {
      if (!opts.length) {
        list.innerHTML = `<li class="combo-empty">Няма резултати</li>`;
        return;
      }
      list.innerHTML =
        opts
          .map(
            (o, i) =>
              `<li role="option" id="${list.id}-${i}" data-i="${i}" class="combo-opt${i === active ? " active" : ""}" aria-selected="${i === active}">${o.html}</li>`,
          )
          .join("") +
        (opts.more ? `<li class="combo-more">${esc(opts.more)}</li>` : "");
      if (active >= 0) {
        input.setAttribute("aria-activedescendant", `${list.id}-${active}`);
        const el = list.children[active];
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
      }
    };

    const refreshCombo = () => {
      opts = getOptions(input.value.trim());
      active = opts.length ? 0 : -1;
      render();
      setOpen(true);
    };

    const pick = (o) => {
      onPick(o);
      if (keepOpen) refreshCombo();
      else setOpen(false);
    };

    input.addEventListener("input", refreshCombo);
    input.addEventListener("focus", () => {
      if (input.select) input.select();
      if (onFocus) onFocus();
      refreshCombo();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!open) refreshCombo();
        else {
          active = Math.min(opts.length - 1, active + 1);
          render();
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        active = Math.max(0, active - 1);
        render();
      } else if (e.key === "Enter") {
        if (open && active >= 0 && opts[active]) {
          e.preventDefault();
          pick(opts[active]);
        }
      } else if (e.key === "Escape") {
        if (open) {
          setOpen(false);
          e.stopPropagation();
        }
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    });
    list.addEventListener("mousedown", (e) => {
      const li = e.target.closest("[data-i]");
      if (!li) return;
      e.preventDefault();
      pick(opts[Number(li.dataset.i)]);
    });
    document.addEventListener("mousedown", (e) => {
      if (open && !list.contains(e.target) && e.target !== input)
        setOpen(false);
    });
    window.addEventListener("resize", place, { passive: true });
    window.addEventListener("scroll", place, { passive: true, capture: true });
    input.addEventListener("blur", () => setTimeout(() => setOpen(false), 120));
    return {
      close: () => setOpen(false),
      refresh: refreshCombo,
      isOpen: () => open,
    };
  }

  function warmCityProductsForSearch() {
    if (catalog.loaded || catalog.loading || cityProductsWarming) return;
    cityProductsWarming = true;
    const city = state.ekatte_code;
    getCityProducts(city)
      .then((rows) => {
        cityProductsWarming = false;
        if (city !== state.ekatte_code) return;
        if (!catalog.loaded) {
          populateCatalogFromRows(rows);
          renderBasket();
        }
        if (addComboRef && addComboRef.isOpen()) {
          addComboRef.refresh();
        }
      })
      .catch(() => {
        cityProductsWarming = false;
      });
  }

  function cityOptions(q) {
    if (q === cityName()) q = "";
    const s = norm(q);
    const all = rt.meta.settlements;
    const list = s
      ? all.filter((x) => norm(x.name).includes(s) || x.code.includes(s))
      : all.slice();
    if (s)
      list.sort(
        (a, b) =>
          (norm(a.name).startsWith(s) ? 0 : 1) -
          (norm(b.name).startsWith(s) ? 0 : 1),
      );
    const out = list.slice(0, 8).map((x) => ({
      value: x,
      html: `<span class="co-main"><span class="co-name">${esc(x.name)}</span></span>${x.code === state.ekatte_code ? `<span class="combo-tag">${icon("check", 12)}</span>` : `<span class="muted">${esc(x.code)}</span>`}`,
    }));
    if (list.length > 8)
      out.more = `Още ${list.length - 8} — продължи да пишеш`;
    return out;
  }

  function categoryOptions(q) {
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    const inBasket = new Map(state.items.map((i) => [i.item_key, i.qty]));
    let catList = rt.meta.categories;
    if (tokens.length) {
      catList = catList.filter((c) => {
        const hay = norm(`${c.name} ${c.group}`);
        return tokens.every((t) => hay.includes(t));
      });
      catList.sort(
        (a, b) =>
          (norm(a.name).startsWith(tokens[0]) ? 0 : 1) -
          (norm(b.name).startsWith(tokens[0]) ? 0 : 1),
      );
    }

    const out = catList.slice(0, tokens.length ? 16 : 36).map((c) => {
      const key = `c:${c.id}`;
      return {
        kind: "category",
        value: c,
        html: `<span class="co-main"><span class="co-name">${esc(c.name)}</span><span class="co-sub">Обща категория · ${esc(c.group)}</span></span>${inBasket.has(key) ? `<span class="combo-tag">×${inBasket.get(key)}</span>` : ""}`,
      };
    });

    if (tokens.length && catalog.rows.length) {
      const prodMatches = catalog.rows
        .filter((p) => {
          const hay =
            catalog.productSearchText.get(p) ||
            norm(`${p.name} ${displayChain(p.chain_name)}`);
          const catHay = norm(catName(p.category_id));
          return tokens.every((t) => hay.includes(t) || catHay.includes(t));
        })
        .sort((a, b) => productEffectivePrice(a) - productEffectivePrice(b))
        .slice(0, 18);

      prodMatches.forEach((p) => {
        const key = makeItemKey({
          category_id: p.category_id,
          product_id: p.product_id,
          chain_name: p.chain_name,
        });
        out.push({
          kind: "product",
          value: p,
          html: `<span class="co-main"><span class="co-name">${esc(p.name)}</span><span class="co-sub">${esc(displayChain(p.chain_name))} · ${eur(productEffectivePrice(p))} · ${esc(catName(p.category_id))}</span></span>${inBasket.has(key) ? `<span class="combo-tag">×${inBasket.get(key)}</span>` : '<span class="combo-tag">Продукт</span>'}`,
        });
      });
    }

    if (!tokens.length && catList.length > 36) {
      out.more = `Още ${catList.length - 36} категории — пиши име на продукт, марка или магазин`;
    } else if (tokens.length && !catalog.loaded && cityProductsWarming) {
      out.more = "Зареждане на конкретните продукти за " + cityName() + "…";
    }
    return out;
  }

  /* ───────────────────────── мутации на кошницата ───────────────────────── */
  let refreshTimer = null;
  function scheduleRefresh(delay = 220) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, delay);
  }
  function commitBasket() {
    state.seededMode = "custom";
    rt.excludedDiag = null;
    saveState();
    renderBasket();
    renderMobileBar();
    if (state.tab === "catalog" && catalog.loaded) renderCatalog();
    if (state.tab === "deals" && rt.deals.loaded) renderDeals();
    scheduleRefresh();
  }

  function addCategory(id, qty = 1, opts = {}) {
    const cid = Number(id);
    if (!Number.isFinite(cid)) return;
    const key = `c:${cid}`;
    const ex = findBasketItem(key);
    if (ex) {
      ex.qty = clamp(ex.qty + qty, 1, 99);
    } else {
      state.items.push({
        item_key: key,
        category_id: cid,
        qty: clamp(qty, 1, 99),
        product_id: null,
        product_name: null,
        chain_name: null,
      });
    }
    commitBasket();
    if (!opts.silent) toast(`Добавена категория: ${catName(cid)}`);
  }

  function addSpecificProduct(prod, qty = 1, opts = {}) {
    if (!prod) return;
    const cid = Number(prod.category_id);
    const pid = Number(prod.product_id);
    if (!Number.isFinite(cid) || !Number.isFinite(pid)) return;
    const chain = prod.chain_name ? String(prod.chain_name).trim() : null;
    const name = String(prod.name || prod.product_name || catName(cid)).trim();
    const key = makeItemKey({
      category_id: cid,
      product_id: pid,
      chain_name: chain,
    });
    const ex = findBasketItem(key);
    if (ex) {
      ex.qty = clamp(ex.qty + qty, 1, 99);
      ex.product_name = name;
    } else {
      state.items.push({
        item_key: key,
        category_id: cid,
        qty: clamp(qty, 1, 99),
        product_id: pid,
        product_name: name,
        chain_name: chain,
      });
    }
    commitBasket();
    if (!opts.silent) {
      toast(`Добавено: ${name}${chain ? ` (${displayChain(chain)})` : ""}`);
    }
  }

  function replaceItemSelection(oldItemKey, nextSelection) {
    const idx = state.items.findIndex((i) => i.item_key === oldItemKey);
    if (idx === -1) {
      if (nextSelection.product_id != null) addSpecificProduct(nextSelection);
      else addCategory(nextSelection.category_id);
      return;
    }
    const oldItem = state.items[idx];
    const qty = oldItem.qty || 1;
    const isSpec = nextSelection.product_id != null;
    const cid = Number(nextSelection.category_id);
    const pid = isSpec ? Number(nextSelection.product_id) : null;
    const chain =
      isSpec && nextSelection.chain_name
        ? String(nextSelection.chain_name).trim()
        : null;
    const name = isSpec
      ? String(nextSelection.name || nextSelection.product_name || catName(cid))
      : null;
    const newKey = makeItemKey({
      category_id: cid,
      product_id: pid,
      chain_name: chain,
    });

    if (newKey === oldItemKey) {
      if (isSpec) oldItem.product_name = name;
      commitBasket();
      return;
    }

    const dupIdx = state.items.findIndex((i) => i.item_key === newKey);
    if (dupIdx !== -1) {
      state.items[dupIdx].qty = clamp(state.items[dupIdx].qty + qty, 1, 99);
      state.items.splice(idx, 1);
    } else {
      state.items[idx] = {
        item_key: newKey,
        category_id: cid,
        qty,
        product_id: pid,
        product_name: name,
        chain_name: chain,
      };
    }
    commitBasket();
    toast(
      isSpec
        ? `Избран продукт: ${name}${chain ? ` (${displayChain(chain)})` : ""}`
        : `Превключено към обща категория: ${catName(cid)}`,
    );
  }

  function changeQty(itemKey, delta) {
    const it = findBasketItem(itemKey);
    if (!it) return;
    it.qty += delta;
    if (it.qty <= 0) {
      removeItem(itemKey);
      return;
    }
    it.qty = clamp(it.qty, 1, 99);
    commitBasket();
  }

  function setQty(itemKey, raw, opts = {}) {
    const it = findBasketItem(itemKey);
    if (!it) return false;
    const cleaned = String(raw == null ? "" : raw).replace(/\D+/g, "");
    if (!cleaned) return false;
    const n = parseInt(cleaned, 10);
    if (!Number.isFinite(n)) return false;
    if (n <= 0) {
      if (opts.allowRemove) {
        removeItem(itemKey);
        return true;
      }
      return false;
    }
    const clamped = clamp(n, 1, 99);
    if (n > 99 && opts.warnMax) {
      toast("Максималното количество е 99 бр.", { type: "warn" });
    }
    if (it.qty === clamped) return true;
    it.qty = clamped;
    state.seededMode = "custom";
    rt.excludedDiag = null;
    saveState();
    if (opts.live) {
      const qtyTotal = state.items.reduce((a, x) => a + x.qty, 0);
      $("#basket-sub").textContent =
        `${countLabel(state.items.length, "продукт", "продукта")} · ${qtyTotal} бр.`;
      renderMobileBar();
      scheduleRefresh(380);
    } else {
      commitBasket();
    }
    return true;
  }

  function removeItem(itemKey) {
    const target = findBasketItem(itemKey);
    if (!target) return;
    const label = basketItemTitle(target);
    const before = clone(state.items);
    state.items = state.items.filter((i) => i.item_key !== itemKey);
    commitBasket();
    toast(`Премахнато: ${label}`, {
      action: {
        label: "Върни",
        fn: () => {
          state.items = before;
          commitBasket();
        },
      },
    });
  }

  function removeCategoryItems(catId) {
    const cid = Number(catId);
    const before = clone(state.items);
    state.items = state.items.filter((i) => i.category_id !== cid);
    if (state.items.length === before.length) return;
    commitBasket();
    toast(`Премахнато: ${catName(cid)}`, {
      action: {
        label: "Върни",
        fn: () => {
          state.items = before;
          commitBasket();
        },
      },
    });
  }

  function replaceBasket(items, label) {
    const before = clone(state.items);
    state.items = cleanItems(
      (items || []).filter((i) => rt.catById.has(Number(i.category_id))),
    );
    commitBasket();
    toast(label, {
      action: {
        label: "Върни",
        fn: () => {
          state.items = before;
          commitBasket();
        },
      },
    });
  }

  function clearBasket() {
    if (!state.items.length) return;
    replaceBasket([], "Кошницата е изчистена");
  }

  function resetCatalogCache() {
    catalog.loaded = false;
    catalog.rows = [];
    catalog.byProductKey = new Map();
    catalog.categoryIndex = [];
    catalog.shown = 12;
    catalog.expandedStores.clear();
    catalog.expandedChainGroups.clear();
    catalog.collapsedGroups.clear();
    catalog.storeSortByCategory.clear();
    clearCityProductsCache();
  }

  function setCity(code, opts = {}) {
    if (!code || code === state.ekatte_code) return;
    state.ekatte_code = code;
    saveState();
    rt.deals.token++;
    rt.deals.loaded = false;
    rt.deals.loading = false;
    rt.deals.all = [];
    rt.deals.verified.clear();
    rt.deals.shown = 12;
    rt.excludedOpen = false;
    rt.excludedDiag = null;
    resetCatalogCache();
    rt.prevBest = null;
    $("#city-input").value = cityName();
    if (state.tab === "catalog") loadCatalog();
    if (state.tab === "deals") loadDeals();
    scheduleRefresh(0);
    if (!opts.silent) toast("Цените са за " + cityName());
  }

  /* ───────────────────────── зареждане на резултатите ───────────────────────── */
  async function refresh() {
    clearTimeout(refreshTimer);
    const seq = ++rt.reqSeq;
    rt.diagnosis = null;
    rt.excludedDiag = null;
    if (!state.items.length) {
      rt.result = null;
      rt.error = null;
      rt.loading = false;
      rt.trend = null;
      renderAll();
      return;
    }
    rt.loading = true;
    rt.error = null;
    renderCompare();
    try {
      const raw = await Data.optimize();
      if (seq !== rt.reqSeq) return;
      rt.result = normResult(raw);
      const names = rt.result.rankings.map((r) => r.chain_name);
      if (
        names.length &&
        names.every((n) => state.excluded_chains.includes(n))
      ) {
        state.excluded_chains = state.excluded_chains.filter(
          (c) => !names.includes(c),
        );
        saveState();
      }
      if (rt.trendChain !== "market" && !names.includes(rt.trendChain)) {
        rt.trendChain = names.length > 1 ? "market" : names[0] || "market";
      }
    } catch (err) {
      if (seq !== rt.reqSeq) return;
      console.error(err);
      rt.result = null;
      rt.error = err;
    }
    rt.loading = false;
    renderAll();
    if (rt.result && !rt.result.rankings.length && rt.mode === "live")
      diagnoseEmpty(seq);
    loadTrend();
  }

  async function diagnoseEmpty(seq) {
    const cats = Array.from(new Set(state.items.map((i) => i.category_id)));
    const res = await mapLimit(cats, 4, (id) =>
      Data.products({ ekatte_code: state.ekatte_code, category_id: id }),
    );
    if (seq !== rt.reqSeq) return;
    rt.diagnosis = cats.map((id, i) => ({
      id,
      chains: Array.from(new Set((res[i] || []).map((p) => p.chain_name))),
    }));
    renderCompare();
  }

  async function diagnoseExcludedChains() {
    if (rt.excludedDiagLoading || !state.items.length) return;
    const seq = rt.reqSeq;
    rt.excludedDiagLoading = true;
    renderChainFilter();
    const cats = Array.from(new Set(state.items.map((i) => i.category_id)));
    const res = await mapLimit(cats, 4, (id) =>
      Data.products({ ekatte_code: state.ekatte_code, category_id: id }),
    );
    if (seq !== rt.reqSeq) return;
    rt.excludedDiagLoading = false;
    rt.excludedDiag = cats
      .map((id, i) => ({
        id,
        chains: Array.from(new Set((res[i] || []).map((p) => p.chain_name))),
      }))
      .sort((a, b) => a.chains.length - b.chains.length);
    renderChainFilter();
  }

  async function loadTrend() {
    const token = ++rt.trendToken;
    const v = rt.view;
    if (!v) {
      rt.trend = null;
      return;
    }
    if (
      rt.trendChain !== "market" &&
      !v.rk.some((r) => r.chain_name === rt.trendChain)
    ) {
      rt.trendChain = v.rk.length > 1 ? "market" : v.best.chain_name;
    }
    const effectiveMode =
      rt.trendChain === "market" && v.rk.length === 1
        ? v.best.chain_name
        : rt.trendChain;

    rt.trend = { state: "loading" };
    renderTrend();

    if (effectiveMode === "market") {
      const sampleRankings = v.rk.slice(0, 3);
      const uniqueIds = Array.from(
        new Set(
          sampleRankings.flatMap((r) =>
            r.matched_items.map((it) => it.product_id),
          ),
        ),
      );
      const hs = await mapLimit(uniqueIds, 2, (pid) => getHistory(pid));
      if (token !== rt.trendToken) return;
      const histByProd = new Map();
      uniqueIds.forEach((pid, i) => {
        if (hs[i]) histByProd.set(pid, hs[i]);
      });
      rt.trend = computeMarketTrend(v, histByProd);
    } else {
      const target = v.rk.find((r) => r.chain_name === effectiveMode) || v.best;
      const items = target.matched_items;
      const hs = await mapLimit(items, 3, (it) => getHistory(it.product_id));
      if (token !== rt.trendToken) return;
      rt.trend = computeTrend(items, hs, target.chain_name);
    }
    renderTrend();
  }

  /* ───────────────────────── рендер: общ ───────────────────────── */
  function renderAll() {
    deriveView();
    renderBasket();
    renderCompare();
    renderPlan();
    renderMobileBar();
    if (state.tab === "catalog") renderCatalog();
    if (state.tab === "deals") renderDeals();
    if (state.tab === "history") drawHistory();
    else renderHistoryControls();
  }

  function renderMobileBar() {
    const n = state.items.length;
    $("#mobile-count").textContent = n
      ? `${countLabel(n, "продукт", "продукта")} в кошницата`
      : "Кошницата е празна";
    $("#mobile-total").textContent = rt.view
      ? `Най-евтино: ${eur(rt.view.best.total_cost)} · ${displayChain(rt.view.best.chain_name)}`
      : "Добави продукти";
  }

  function updateStatus() {
    const b = $("#api-status");
    b.dataset.mode = rt.mode;
    $("#api-status-text").textContent =
      rt.mode === "live"
        ? "Live API"
        : rt.offline
          ? "Офлайн · демо"
          : "Демо данни";
    b.title =
      rt.mode === "live"
        ? "Свързан с реалните данни от КЗП. Кликни за проверка."
        : "Показваме примерни данни. Кликни, за да опиташ връзка с API-то.";
  }

  /* ───────────────────────── рендер: кошница ───────────────────────── */
  function renderBasket() {
    const items = state.items;
    const qtyTotal = items.reduce((a, i) => a + i.qty, 0);
    $("#basket-sub").textContent = items.length
      ? `${countLabel(items.length, "продукт", "продукта")} · ${qtyTotal} бр.`
      : "Все още е празна";

    const ul = $("#basket-items");
    const activeQtyEl =
      document.activeElement &&
      ul.contains(document.activeElement) &&
      document.activeElement.matches("[data-qty-input]")
        ? document.activeElement
        : null;
    const preservedFocus = activeQtyEl
      ? {
          key: activeQtyEl.closest("[data-item-key]").dataset.itemKey,
          val: activeQtyEl.value,
          prev: activeQtyEl.dataset.prev || "",
          start: activeQtyEl.selectionStart,
          end: activeQtyEl.selectionEnd,
        }
      : null;

    if (!items.length) {
      ul.innerHTML = `<li class="b-empty"><div class="b-empty-ic">${icon("cart", 26)}</div><strong>Кошницата е празна</strong><p>Потърси продукт по-горе или започни с готова кошница.</p><button type="button" class="btn btn-soft btn-sm" data-open-baskets>Готови кошници</button></li>`;
    } else {
      ul.innerHTML = items
        .map((it) => {
          const cat = catOf(it.category_id);
          const categoryLabel = catName(it.category_id);
          const specific = isSpecificItem(it);
          const title = specific
            ? it.product_name || categoryLabel
            : categoryLabel;
          const byChain = tableMapForItem(rt.view, it.item_key, it.category_id);
          const pinnedMatch =
            specific && it.chain_name && byChain
              ? byChain.get(it.chain_name)
              : null;
          const catOffer = specific
            ? catalog.byProductKey.get(
                `${it.product_id}|${it.chain_name || ""}`,
              ) || catalog.byProductKey.get(String(it.product_id))
            : null;
          const ch = rt.view
            ? cheapestFor(rt.view.table, it.item_key) ||
              cheapestFor(rt.view.table, `c:${it.category_id}`)
            : null;

          let tagsHtml = "";
          let metaHtml = "";
          if (specific) {
            const storeTag = it.chain_name
              ? `<span class="b-store-tag" style="--c:${chainColor(it.chain_name)}" title="${esc(it.chain_name)}"><span class="b-store-dot"></span>${esc(displayChain(it.chain_name))}</span>`
              : "";
            tagsHtml = `<div class="b-tags">
              <span class="b-cat-tag" title="Категория: ${esc(categoryLabel)}">${esc(categoryLabel)}</span>
              ${storeTag}
            </div>`;

            const unitPrice = pinnedMatch
              ? pinnedMatch.qty
                ? pinnedMatch.line_total / pinnedMatch.qty
                : pinnedMatch.line_total
              : catOffer
                ? productEffectivePrice(catOffer)
                : null;
            if (unitPrice != null) {
              metaHtml = `цена <b>${eur(unitPrice)}</b>/бр.${
                ch && ch.unit < unitPrice - 0.005
                  ? ` · най-евт. в кат. ${eur(ch.unit)} (${esc(displayChain(ch.chain))})`
                  : ""
              }`;
            } else if (ch) {
              metaHtml = `най-евт. в кат. <b>${eur(ch.unit)}</b> · ${esc(displayChain(ch.chain))}`;
            } else {
              metaHtml = esc(cat ? cat.group : "");
            }
          } else {
            tagsHtml = `<div class="b-tags"><span class="b-cat-tag" title="Обща категория — сравнява най-евтиния вариант">Обща категория</span></div>`;
            metaHtml = ch
              ? `най-евтино <b>${eur(ch.unit)}</b> · ${esc(displayChain(ch.chain))}`
              : esc(cat ? cat.group : "");
          }

          return `<li class="b-item${specific ? " is-specific" : ""}" data-item-key="${esc(it.item_key)}" data-cat="${it.category_id}">
            <div class="b-main">
              <span class="b-name" title="${esc(title)}">${esc(title)}</span>
              ${tagsHtml}
              ${metaHtml ? `<span class="b-meta">${metaHtml}</span>` : ""}
              <button type="button" class="b-edit-link" data-act="pick">${icon("sliders", 12)} ${specific ? "Смени продукт / магазин" : "Избери конкретен продукт"}</button>
            </div>
            <div class="b-controls">
              <div class="qty" role="group" aria-label="Количество за ${esc(title)}">
                <button type="button" class="qty-btn" data-act="dec" aria-label="Намали количеството">−</button>
                <input type="text" inputmode="numeric" pattern="[0-9]*" class="qty-val" data-qty-input value="${it.qty}" maxlength="2" aria-label="Количество за ${esc(title)}" title="Кликни, за да въведеш количество (1–99)" />
                <button type="button" class="qty-btn" data-act="inc" aria-label="Увеличи количеството">+</button>
              </div>
              <button type="button" class="icon-btn sm danger" data-act="remove" aria-label="Премахни ${esc(title)}" title="Премахни">${icon("x", 15)}</button>
            </div>
          </li>`;
        })
        .join("");

      if (preservedFocus) {
        const nextInp = ul.querySelector(
          `[data-item-key="${CSS.escape(preservedFocus.key)}"] [data-qty-input]`,
        );
        if (nextInp) {
          nextInp.value = preservedFocus.val;
          nextInp.dataset.prev = preservedFocus.prev;
          nextInp.focus({ preventScroll: true });
          try {
            if (preservedFocus.start != null && preservedFocus.end != null) {
              nextInp.setSelectionRange(
                preservedFocus.start,
                preservedFocus.end,
              );
            }
          } catch (_) {
            /* ignore */
          }
        }
      }
    }
    renderQuickChips();
    renderBudget();
    renderSidebarTotal();
  }

  function renderQuickChips() {
    const inBasketCats = new Set(state.items.map((i) => i.category_id));
    let cats = (rt.popularIds || [])
      .filter((id) => rt.catById.has(id) && !inBasketCats.has(id))
      .slice(0, 4)
      .map((id) => rt.catById.get(id));
    if (cats.length < 4) {
      const extra = rt.meta.categories
        .filter(
          (c) =>
            !inBasketCats.has(c.id) &&
            !cats.includes(c) &&
            !norm(c.name).includes("оцет"),
        )
        .slice(0, 4 - cats.length);
      cats = cats.concat(extra);
    }
    $("#quick-chips").innerHTML = cats.length
      ? cats
          .map(
            (c) =>
              `<button type="button" class="chip" data-quick="${c.id}" title="Добави категория: ${esc(c.name)}">${icon("plus", 13)} ${esc(smartShortName(c))}</button>`,
          )
          .join("")
      : "";
  }

  function renderBudget() {
    const meter = $("#budget-meter");
    const sumVal = $("#budget-summary-val");
    const b = state.budget;
    if (sumVal) sumVal.textContent = b ? eur(b) : "";
    if (!b || !rt.view) {
      meter.hidden = true;
      return;
    }
    const total = rt.view.best.total_cost;
    const ratio = total / b;
    const left = b - total;
    meter.hidden = false;
    meter.dataset.tone = ratio > 1 ? "over" : ratio > 0.85 ? "warn" : "ok";
    meter.innerHTML = `<div class="meter-track"><i style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></i></div><span>${left >= 0 ? `Остават ${eur(left)} от бюджета` : `Над бюджета с ${eur(-left)}`}</span>`;
  }

  let prevSide = null;
  function renderSidebarTotal() {
    const el = $("#sidebar-lowest-total");
    const v = rt.view;
    if (!v) {
      el.textContent =
        state.items.length && rt.loading
          ? "…"
          : state.items.length
            ? "—"
            : eur(0);
      $("#sidebar-lowest-chain").textContent = "";
      prevSide = null;
      return;
    }
    animateMoney(el, prevSide, v.best.total_cost);
    prevSide = v.best.total_cost;
    $("#sidebar-lowest-chain").textContent =
      `в ${displayChain(v.best.chain_name)}`;
  }

  /* ───────────────────────── рендер: сравнение ───────────────────────── */
  function emptyStateHTML() {
    const tpl = (rt.templates || []).slice(0, 3);
    return `<div class="state-card">
      <div class="state-ic">${icon("cart", 30)}</div>
      <h3>Започни със своята кошница</h3>
      <p>Добави конкретни продукти от каталога или общи категории отляво и веднага ще видиш в коя верига са най-евтини.</p>
      <div class="state-actions">
        ${tpl.map((t) => `<button type="button" class="btn btn-soft" data-template="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join("")}
        <button type="button" class="btn btn-ghost" data-focus-search>${icon("search", 16)} Търси продукт</button>
      </div>
    </div>`;
  }
  function errorStateHTML() {
    return `<div class="state-card warn">
      <div class="state-ic">${icon("alert", 30)}</div>
      <h3>Не успяхме да изчислим кошницата</h3>
      <p>${esc(rt.error && rt.error.message ? rt.error.message : "Възникна грешка при връзката с данните.")}</p>
      <div class="state-actions"><button type="button" class="btn btn-primary" data-retry>${icon("refresh", 16)} Опитай отново</button></div>
    </div>`;
  }
  function noDataStateHTML() {
    const diag = rt.diagnosis;
    let body = "";
    if (diag) {
      const maxCh = Math.max(1, ...diag.map((x) => x.chains.length));
      const rows = diag
        .map((d) => {
          const bad = d.chains.length < maxCh || d.chains.length === 0;
          const chainNames = d.chains.map(displayChain).join(", ");
          return `<div class="diag-row${bad ? " bad" : ""}"><span><b>${esc(catName(d.id))}</b><br><small>${d.chains.length ? `Налично в ${countLabel(d.chains.length, "верига", "вериги")}: ${esc(chainNames)}` : "Няма данни в това населено място"}</small></span><button type="button" class="btn btn-ghost btn-sm" data-remove-cat="${d.id}">Премахни</button></div>`;
        })
        .join("");
      body = `<div class="diag">${rows}</div>`;
    } else if (rt.mode === "live") {
      body = `<div class="diag"><div class="skel" style="height:48px"></div><div class="skel" style="height:48px"></div></div>`;
    }
    return `<div class="state-card warn">
      <div class="state-ic">${icon("info", 30)}</div>
      <h3>Няма верига с всички избрани продукти</h3>
      <p>Показваме само вериги, които имат данни за <b>всеки</b> продукт в кошницата в ${esc(cityName())}. Премахни продукта с най-малко покритие или опитай с друг град.</p>
      ${body}
    </div>`;
  }

  function heroHTML(v) {
    const { best, worst } = v;
    const bestLabel = displayChain(best.chain_name);
    const worstLabel = displayChain(worst.chain_name);
    const spread = worst.total_cost - best.total_cost;
    const promoSave = state.include_promos ? best.total_promo_savings : 0;
    const chips = [];
    if (v.rk.length > 1)
      chips.push(
        `<span class="hchip">${icon("trend-down", 14)} ${eur(spread)} по-евтино от ${esc(worstLabel)}</span>`,
      );
    if (promoSave > 0.004)
      chips.push(
        `<span class="hchip">${icon("tag", 14)} ${eur(promoSave)} от промоции</span>`,
      );
    if (state.budget) {
      const left = state.budget - best.total_cost;
      chips.push(
        left >= 0
          ? `<span class="hchip">${icon("wallet", 14)} ${eur(left)} остават от бюджета</span>`
          : `<span class="hchip alert">${icon("alert", 14)} ${eur(-left)} над бюджета</span>`,
      );
    }
    const p1 = v.plans[1];
    const p2 = v.maxK >= 2 ? v.plans[2] : null;
    const gain = p2 ? p1.total - p2.total : 0;
    const side =
      gain > 0.009
        ? `<aside class="hero-side">
            <span class="hero-side-label">${icon("sparkles", 14)} Умен план</span>
            <div class="hero-side-big">${eur(p2.total)}</div>
            <p class="hero-side-sub">с ${countLabel(p2.stores.length, "магазин", "магазина")} — спестяваш още ${eur(gain)}</p>
            <button type="button" class="btn btn-white btn-sm" data-goto="plan">Виж плана ${icon("arrow-right", 14)}</button>
          </aside>`
        : `<aside class="hero-side">
            <span class="hero-side-label">${icon("sparkles", 14)} Умен план</span>
            <div class="hero-side-big">Всичко на едно място</div>
            <p class="hero-side-sub">Разделянето между магазини не спестява повече от ${esc(bestLabel)}.</p>
            <button type="button" class="btn btn-white btn-sm" data-goto="plan">Към списъка ${icon("arrow-right", 14)}</button>
          </aside>`;
    return `<section class="hero">
      <div class="hero-main">
        <span class="eyebrow">${icon("pin", 14)} Най-евтина кошница · ${esc(cityName())}</span>
        <div class="hero-chain">${avatar(best.chain_name)}<h2${chainTitleAttr(best.chain_name)}>${esc(bestLabel)}</h2></div>
        <div class="hero-total" id="hero-total">${eur(best.total_cost)}</div>
        <div class="hero-chips">${chips.join("")}</div>
      </div>
      ${side}
    </section>`;
  }

  function renderSpecificCompareNote(v) {
    const noteEl = $("#specific-compare-note");
    if (!noteEl) return;
    const specificItems = state.items.filter(isSpecificItem);
    if (!specificItems.length || !v) {
      noteEl.innerHTML = "";
      return;
    }

    const details = specificItems
      .map((it) => {
        const shopTxt = it.chain_name
          ? ` · ${displayChain(it.chain_name)}`
          : "";
        return `<li title="${esc(it.product_name || catName(it.category_id))} (${esc(catName(it.category_id))})"><span><b>${esc(it.product_name || catName(it.category_id))}</b>${esc(shopTxt)}</span></li>`;
      })
      .join("");

    noteEl.innerHTML = `<div class="compare-note">
      <span class="cn-ic">${icon("info", 18)}</span>
      <div class="cn-body">
        <strong>Сравнение на конкретен продукт срещу категория</strong>
        <p>За избрания магазин се изчислява точният избран продукт, а при останалите вериги се сравнява <b>най-евтиният наличен продукт от същата категория</b> в съответния магазин.</p>
        <ul class="cn-list">${details}</ul>
      </div>
    </div>`;
  }

  function matchLineSubHTML(it, chainName) {
    const cleanChain = displayChain(chainName);
    const categoryLabel = catName(it.category_id);
    if (it.match_type === "exact_product") {
      return `<span class="match-pill exact">Избран продукт · ${esc(cleanChain)}</span><span class="line-cat">${esc(categoryLabel)}</span>`;
    }
    if (it.match_type === "category_vs_specific") {
      const req = findBasketItem(it.item_key);
      const reqName = (req && req.product_name) || "избрания продукт";
      const reqChain =
        it.requested_chain_name || (req && req.chain_name) || null;
      return `<span class="match-pill fallback">Най-евтин от категорията в ${esc(cleanChain)}</span><span class="line-vs">спрямо ${esc(reqName)}${reqChain ? ` (${esc(displayChain(reqChain))})` : ""}</span>`;
    }
    return `<span class="line-cat">Най-евтин от „${esc(categoryLabel)}“ в ${esc(cleanChain)}</span>`;
  }

  function matchClarificationPlain(it, chainName) {
    const cleanChain = displayChain(chainName);
    const categoryLabel = catName(it.category_id);
    if (it.match_type === "exact_product") {
      return `Избран продукт · ${cleanChain} · ${categoryLabel}`;
    }
    if (it.match_type === "category_vs_specific") {
      const req = findBasketItem(it.item_key);
      const reqName = (req && req.product_name) || "избрания продукт";
      const reqChain =
        it.requested_chain_name || (req && req.chain_name) || null;
      return `Най-евтин от „${categoryLabel}“ в ${cleanChain} (спрямо ${reqName}${reqChain ? ` в ${displayChain(reqChain)}` : ""})`;
    }
    return `Най-евтин от „${categoryLabel}“ в ${cleanChain}`;
  }

  function renderCompare() {
    const hero = $("#hero");
    const body = $("#compare-body");
    const v = rt.view;
    body.classList.toggle("is-loading", rt.loading && !!v);

    if (!state.items.length) {
      hero.innerHTML = emptyStateHTML();
      body.hidden = true;
      return;
    }
    if (rt.loading && !v) {
      hero.innerHTML = `<div class="skel skel-hero"></div>`;
      body.hidden = true;
      return;
    }
    if (rt.error) {
      hero.innerHTML = errorStateHTML();
      body.hidden = true;
      return;
    }
    if (!v) {
      hero.innerHTML = noDataStateHTML();
      body.hidden = true;
      return;
    }

    body.hidden = false;
    hero.innerHTML = heroHTML(v);
    animateMoney(
      $("#hero-total"),
      rt.prevBest == null ? 0 : rt.prevBest,
      v.best.total_cost,
    );
    rt.prevBest = v.best.total_cost;

    renderKpis(v);
    renderChainFilter();
    renderSpecificCompareNote(v);
    $("#results-message").textContent =
      `Класация на ${countLabel(v.rk.length, "верига", "вериги")} с пълната кошница (${countLabel(state.items.length, "продукт", "продукта")}) в ${cityName()}.`;
    $$("#rank-seg [data-rank]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.rank === rt.rankView)),
    );
    $("#store-results").innerHTML =
      rt.rankView === "matrix" ? matrixHTML(v) : rankListHTML(v);
    renderTrend();
  }

  function renderKpis(v) {
    const best = v.best;
    const bestLabel = displayChain(best.chain_name);
    const items = best.matched_items;
    const nPromo = items.filter(hasPromo).length;
    const save = state.include_promos ? best.total_promo_savings : 0;
    const share =
      best.total_cost + save > 0 ? save / (best.total_cost + save) : 0;
    $("#kpi-promo").innerHTML = `
      <span class="kpi-label">${icon("tag", 15)} Спестени от промоции</span>
      <div class="kpi-row"><strong class="kpi-value ${save > 0.004 ? "good" : ""}">${eur(save)}</strong><span class="kpi-chip ${save > 0.004 ? "good" : ""}">${state.include_promos ? `${pct0(share)} отстъпка` : "изключени"}</span></div>
      <p class="kpi-sub">${
        !state.include_promos
          ? "Промоциите са изключени от сметката"
          : nPromo
            ? `${nPromo} от ${countLabel(items.length, "продукт", "продукта")} в ${esc(bestLabel)} са в промоция`
            : `Няма активни промоции в ${esc(bestLabel)}`
      }</p>`;

    const p1 = v.plans[1];
    const g2 = v.plans[2] ? p1.total - v.plans[2].total : 0;
    const g3 = v.plans[3] ? p1.total - v.plans[3].total : 0;
    $("#kpi-split").innerHTML = `
      <span class="kpi-label">${icon("sparkles", 15)} Умно пазаруване</span>
      <div class="kpi-row"><strong class="kpi-value ${g2 > 0.009 ? "good" : ""}">${v.maxK >= 2 ? eur(Math.max(g2, 0)) : "—"}</strong><span class="kpi-chip ${g2 > 0.009 ? "good" : ""}">${v.maxK >= 2 ? "2 магазина" : "1 верига"}</span></div>
      <p class="kpi-sub">${
        v.maxK < 2
          ? "Нужни са поне 2 вериги с всички продукти"
          : g3 - g2 > 0.009
            ? `С 3 магазина — още ${eur(g3 - g2)} по-евтино`
            : `Спрямо всичко от ${esc(bestLabel)}`
      }</p>`;
  }

  function renderChainFilter() {
    const names = rt.result.rankings.map((r) => r.chain_name);
    const ex = new Set(state.excluded_chains);
    const missing =
      rt.mode === "live"
        ? rt.meta.chains.filter((c) => !names.includes(c))
        : [];

    const activeChips = names
      .map((n) => {
        const isOn = !ex.has(n);
        const clean = displayChain(n);
        return `<button type="button" class="chip ${isOn ? "on" : "chip-off"}" data-chain="${esc(n)}" aria-pressed="${isOn}"${chainTitleAttr(n)}>${avatar(n)}<span>${esc(clean)}</span>${isOn ? `<span class="chip-check">${icon("check", 13)}</span>` : ""}</button>`;
      })
      .join("");

    const missingPill = missing.length
      ? `<button type="button" class="chip chip-muted" id="toggle-excluded-chains" aria-expanded="${rt.excludedOpen}" aria-controls="excluded-note">${icon("info", 14)}<span>Още ${countLabel(missing.length, "верига", "вериги")} без пълната кошница</span>${icon(rt.excludedOpen ? "chevron-up" : "chevron-down", 14)}</button>`
      : "";

    $("#chain-filter").innerHTML =
      `<span class="chips-label">Вериги:</span>${activeChips}${missingPill}`;

    const noteEl = $("#excluded-note");
    if (!missing.length || !rt.excludedOpen) {
      noteEl.innerHTML = "";
      return;
    }

    let diagHtml = "";
    if (rt.excludedDiagLoading) {
      diagHtml = `<div class="excluded-diag"><div class="skel" style="height:40px"></div><div class="skel" style="height:40px"></div></div>`;
    } else if (rt.excludedDiag) {
      const totalChains = Math.max(1, rt.meta.chains.length);
      diagHtml = `<div class="excluded-diag">${rt.excludedDiag
        .map((d) => {
          const low = d.chains.length <= names.length;
          return `<div class="diag-row${low ? " bad" : ""}"><span><b>${esc(catName(d.id))}</b><br><small>Налично в ${d.chains.length} от ${totalChains} вериги в ${esc(cityName())}</small></span><button type="button" class="btn btn-ghost btn-sm" data-remove-cat="${d.id}">Премахни</button></div>`;
        })
        .join("")}</div>`;
    }

    noteEl.innerHTML = `<div class="excluded-panel">
      <div class="excluded-head">
        <p>Класацията включва само вериги, които предлагат <b>всеки</b> продукт от кошницата в ${esc(cityName())}, за да е честно сравнението. Следните ${countLabel(missing.length, "верига няма", "вериги нямат")} поне един от избраните продукти:</p>
        ${!rt.excludedDiag && !rt.excludedDiagLoading ? `<button type="button" class="btn btn-soft btn-sm" data-diagnose-excluded>${icon("search", 14)} Виж кои продукти липсват</button>` : ""}
      </div>
      <div class="excluded-tags">
        ${missing.map((n) => `<span class="excluded-tag"${chainTitleAttr(n)}>${esc(displayChain(n))}</span>`).join("")}
      </div>
      ${diagHtml}
    </div>`;
  }

  function rankListHTML(v) {
    const max = v.worst.total_cost || 1;
    return v.rk
      .map((r, idx) => {
        const clean = displayChain(r.chain_name);
        const delta = r.total_cost - v.best.total_cost;
        const open = rt.openTouched
          ? rt.openChains.has(r.chain_name)
          : idx === 0;
        const width = Math.max(22, Math.round((r.total_cost / max) * 100));
        const items = r.matched_items
          .map((it) => {
            const promo = hasPromo(it);
            const clarifyPlain = matchClarificationPlain(it, r.chain_name);
            return `<li><button type="button" class="line" data-hist="${esc(it.product_id)}" data-chain="${esc(r.chain_name)}" data-cat="${it.category_id}" data-item-key="${esc(it.item_key)}" data-name="${esc(it.product_name)}" title="${esc(clarifyPlain)} — кликни за ценова история">
              <span class="line-qty">${it.qty}×</span>
              <span class="line-main">
                <span class="line-name">${esc(it.product_name)}</span>
                <span class="line-sub">${matchLineSubHTML(it, r.chain_name)}</span>
              </span>
              <span class="line-price">${promo ? `<s>${eur(it.unit_regular_price * it.qty)}</s>` : ""}<b class="${promo ? "is-promo" : ""}">${eur(it.line_total)}</b></span>
            </button></li>`;
          })
          .join("");
        return `<details class="rank${idx === 0 ? " best" : ""}" data-chain="${esc(r.chain_name)}"${open ? " open" : ""}>
          <summary class="rank-row">
            <span class="rank-pos">${idx === 0 ? "★" : idx + 1}</span>
            ${avatar(r.chain_name)}
            <span class="rank-name"><b${chainTitleAttr(r.chain_name)}>${esc(clean)}</b><small>${idx === 0 ? "Най-евтина" : `+${eur(delta)} спрямо най-евтината`}${state.include_promos && r.total_promo_savings > 0.004 ? ` · промоции −${eur(r.total_promo_savings)}` : ""}</small></span>
            <span class="rank-bar"><i style="width:${width}%"></i></span>
            <span class="rank-total">${eur(r.total_cost)}</span>
            <span class="rank-chev">${icon("chevron-down", 18)}</span>
          </summary>
          <ul class="rank-items">${items}</ul>
        </details>`;
      })
      .join("");
  }

  function matrixHTML(v) {
    const rows = state.items.filter(
      (i) => !!tableMapForItem(v, i.item_key, i.category_id),
    );
    const head = v.rk
      .map(
        (r) =>
          `<th scope="col"><span class="chain-head"${chainTitleAttr(r.chain_name)}>${avatar(r.chain_name)}<span>${esc(displayChain(r.chain_name))}</span></span></th>`,
      )
      .join("");
    const body = rows
      .map((i) => {
        const byChain = tableMapForItem(v, i.item_key, i.category_id);
        const min = Math.min.apply(
          null,
          Array.from(byChain.values()).map((x) => x.line_total),
        );
        const cells = v.rk
          .map((r) => {
            const it = byChain.get(r.chain_name);
            if (!it) return `<td>—</td>`;
            const promo = hasPromo(it);
            const best = Math.abs(it.line_total - min) < 1e-9;
            const disc = promo
              ? Math.round(
                  ((it.unit_regular_price - it.unit_promo_price) /
                    it.unit_regular_price) *
                    100,
                )
              : 0;
            const clarifyPlain = matchClarificationPlain(it, r.chain_name);
            let tagHtml = "";
            if (it.match_type === "exact_product") {
              tagHtml = `<span class="cell-tag exact">Избран продукт</span>`;
            } else if (it.match_type === "category_vs_specific") {
              tagHtml = `<span class="cell-tag fallback">Най-евт. в кат.</span>`;
            }
            const promoSub = promo
              ? `${icon("tag", 11)} −${disc}%`
              : it.qty > 1
                ? `${eur(it.line_total / it.qty)}/бр.`
                : "";
            return `<td><button type="button" class="cell${best ? " best" : ""}${promo ? " promo" : ""}" data-hist="${esc(it.product_id)}" data-chain="${esc(r.chain_name)}" data-cat="${it.category_id}" data-item-key="${esc(it.item_key)}" data-name="${esc(it.product_name)}" title="${esc(it.product_name)} — ${esc(clarifyPlain)}">
              <b>${eur(it.line_total)}</b>
              ${tagHtml}
              ${promoSub ? `<small>${promoSub}</small>` : ""}
              <span class="cell-prod">${esc(it.product_name)}</span>
            </button></td>`;
          })
          .join("");
        const specific = isSpecificItem(i);
        const rowTitle = basketItemTitle(i);
        const rowSub = specific
          ? `${catName(i.category_id)}${i.chain_name ? ` · ${displayChain(i.chain_name)}` : ""}`
          : "Обща категория";
        return `<tr><th scope="row"><span class="m-name" title="${esc(rowTitle)}">${esc(rowTitle)}</span><span class="m-sub" title="${esc(rowSub)}">${esc(rowSub)}</span><span class="m-qty">${i.qty} бр.</span></th>${cells}</tr>`;
      })
      .join("");
    const foot = v.rk.map((r) => `<td>${eur(r.total_cost)}</td>`).join("");
    return `<div class="matrix-wrap"><table class="matrix"><thead><tr><th scope="col">Продукт</th>${head}</tr></thead><tbody>${body}</tbody><tfoot><tr><th scope="row">Общо</th>${foot}</tr></tfoot></table></div>`;
  }

  function renderTrend() {
    const v = rt.view;
    const card = $("#trend-card");
    if (!v) {
      if (card) card.hidden = true;
      return;
    }
    const t = rt.trend;
    const kpi = $("#kpi-trend");
    const spanText =
      t && t.spanDays
        ? `${t.spanDays} ${plural(t.spanDays, "ден", "дни")}`
        : "30 дни";
    const scopeName =
      rt.trendChain === "market" && v.rk.length > 1
        ? "средно за пазара"
        : `в ${displayChain(rt.trendChain === "market" ? v.best.chain_name : rt.trendChain)}`;

    const selectorHtml =
      v.rk.length > 1
        ? `<select id="trend-chain-select" class="trend-select" aria-label="Верига за ценовия тренд">
            <option value="market"${rt.trendChain === "market" ? " selected" : ""}>Средно за пазара (${v.rk.length} вериги)</option>
            ${v.rk
              .map(
                (r) =>
                  `<option value="${esc(r.chain_name)}"${rt.trendChain === r.chain_name ? " selected" : ""}>${esc(displayChain(r.chain_name))}</option>`,
              )
              .join("")}
          </select>`
        : "";

    const label = `<span class="kpi-label">${icon("trend-up", 15)} Промяна на цените · ${spanText}</span>`;

    if (!t || t.state === "loading") {
      kpi.innerHTML = `${label}<div class="skel"></div><div class="skel" style="width:60%"></div>`;
      card.hidden = false;
      card.innerHTML = `<div class="panel-head"><div><h2>Какво се промени</h2><p class="muted">Зареждане на ценовата динамика…</p></div></div><div class="skel skel-row"></div><div class="skel skel-row"></div>`;
      return;
    }

    if (t.state === "single_day" || t.state === "empty") {
      card.hidden = true;
      kpi.innerHTML = `<span class="kpi-label">${icon("trend-up", 15)} Промяна на цените</span>
        <div class="kpi-row"><strong class="kpi-value">Днешни цени</strong><span class="kpi-chip">Следим</span></div>
        <p class="kpi-sub">${
          t.state === "single_day"
            ? "Базата има данни само за 1 ден — при следващото обновяване тук ще видиш промяната."
            : "Все още няма натрупана история за избраните продукти."
        }</p>`;
      return;
    }

    card.hidden = false;
    const up = t.pct > 0.0005;
    const down = t.pct < -0.0005;
    kpi.innerHTML = `${label}
      <div class="kpi-row"><strong class="kpi-value ${up ? "warn" : down ? "good" : ""}">${fmtPct(t.pct)}</strong><span class="kpi-chip ${up ? "warn" : down ? "good" : ""}">${signedEur(t.delta)}</span></div>
      <p class="kpi-sub">Кошницата ${esc(scopeName)} за ${spanText}</p>${sparkline(t.series, up)}`;

    const rows = t.rows.slice(0, 6);
    card.innerHTML =
      `<div class="panel-head">
        <div>
          <h2>Какво се промени за ${spanText}</h2>
          <p class="muted">Базови цени (без промоции) ${esc(scopeName)}. Кликни продукт за графика.</p>
        </div>
        <div class="trend-controls">
          ${selectorHtml}
          <span class="kpi-chip ${up ? "warn" : down ? "good" : ""}">${fmtPct(t.pct)} · ${signedEur(t.delta)}</span>
        </div>
      </div>` +
      `<div class="trend-list">${rows
        .map(
          (r) =>
            `<button type="button" class="trend-row" data-hist="${esc(r.product_id)}" data-chain="${esc(r.chain_name)}" data-cat="${r.category_id}" data-item-key="${esc(r.item_key || `c:${r.category_id}`)}" data-name="${esc(r.name)}">
              <span class="t-name" title="${esc(r.name)}">${esc(r.name)}</span>
              <span class="t-prices">${eur(r.then)} → ${eur(r.now)}</span>
              <span class="delta ${r.pct > 0.0005 ? "up" : r.pct < -0.0005 ? "down" : ""}">${fmtPct(r.pct)}</span>
            </button>`,
        )
        .join("")}</div>` +
      (t.rows.length > 6
        ? `<p class="muted" style="margin-top:10px">и още ${t.rows.length - 6} продукта с по-малка промяна</p>`
        : "") +
      (t.covered < t.total
        ? `<p class="muted" style="margin-top:8px">Историята покрива ${t.covered} от ${t.total} продукта.</p>`
        : "");
  }

  /* ───────────────────────── рендер: план ───────────────────────── */
  const checkKey = (chain, itemKey) =>
    `${state.ekatte_code}|${chain}|${itemKey}`;

  function currentPlan() {
    const v = rt.view;
    if (!v) return null;
    return v.plans[Math.min(state.max_stores, v.maxK)];
  }

  function renderPlan() {
    const v = rt.view;
    const optsEl = $("#plan-opts");
    const listsEl = $("#plan-lists");
    const sum = $("#plan-summary");
    const actions = $("#plan-actions");
    if (!v) {
      optsEl.innerHTML = "";
      listsEl.innerHTML = "";
      actions.hidden = true;
      sum.innerHTML = state.items.length
        ? rt.loading
          ? `<div class="skel skel-row"></div>`
          : `<div class="state-inline">Няма данни за план — виж таба „Сравнение“.</div>`
        : `<div class="state-inline">Добави продукти в кошницата, за да получиш план за пазаруване.</div>`;
      return;
    }
    const sel = Math.min(state.max_stores, v.maxK);
    const plan = v.plans[sel];
    optsEl.innerHTML = Array.from({ length: v.maxK }, (_, i) => {
      const k = i + 1;
      const p = v.plans[k];
      const gain = v.plans[1].total - p.total;
      return `<button type="button" class="plan-opt${k === sel ? " on" : ""}" role="radio" aria-checked="${k === sel}" data-k="${k}">
        <span class="po-k">${countLabel(k, "магазин", "магазина")}</span>
        <strong class="po-v">${eur(p.total)}</strong>
        <span class="po-d${gain > 0.009 ? " save" : ""}">${gain > 0.009 ? `−${eur(gain)} · ` : ""}${esc(p.stores.map((s) => displayChain(s.chain)).join(" + "))}</span>
      </button>`;
    }).join("");

    let remaining = 0;
    plan.stores.forEach((s) =>
      s.items.forEach((it) => {
        if (!state.checked[checkKey(it.chain, it.item_key)])
          remaining += it.line_total;
      }),
    );
    sum.innerHTML = `Общо <b>${eur(plan.total)}</b> в ${countLabel(plan.stores.length, "магазин", "магазина")} · спестяваш <b>${eur(v.worst.total_cost - plan.total)}</b> спрямо ${esc(displayChain(v.worst.chain_name))}${
      remaining < plan.total - 0.004
        ? ` · остава за купуване <b>${eur(remaining)}</b>`
        : ""
    }.`;

    listsEl.innerHTML = plan.stores
      .map((s) => {
        const clean = displayChain(s.chain);
        const done = s.items.filter(
          (it) => state.checked[checkKey(it.chain, it.item_key)],
        ).length;
        const lis = s.items
          .map((it) => {
            const key = checkKey(it.chain, it.item_key);
            const isDone = !!state.checked[key];
            const promo = hasPromo(it);
            return `<li class="check${isDone ? " done" : ""}"><label>
              <input type="checkbox" data-check="${esc(key)}"${isDone ? " checked" : ""}><span class="box">${icon("check", 14)}</span>
              <span class="c-main">
                <span class="c-name"><b>${it.qty}×</b> ${esc(it.product_name)}</span>
                <span class="c-sub">${matchLineSubHTML(it, s.chain)}</span>
              </span>
              <span class="c-price">${promo ? `<s>${eur(it.unit_regular_price * it.qty)}</s>` : ""}<span class="${promo ? "is-promo" : ""}">${eur(it.line_total)}</span></span>
            </label></li>`;
          })
          .join("");
        return `<article class="store-card">
          <div class="store-head">${avatar(s.chain)}<div class="store-title"><h3${chainTitleAttr(s.chain)}>${esc(clean)}</h3><span>${countLabel(s.items.length, "продукт", "продукта")} · ${done}/${s.items.length} отметнати</span></div><strong class="store-total">${eur(s.subtotal)}</strong></div>
          <div class="progress"><i style="width:${(done / s.items.length) * 100}%"></i></div>
          <ul class="checklist">${lis}</ul>
        </article>`;
      })
      .join("");
    actions.hidden = false;
  }

  function planText() {
    const plan = currentPlan();
    if (!plan) return "";
    const lines = [`🛒 Списък за пазаруване — ${cityName()}`, ""];
    plan.stores.forEach((s) => {
      lines.push(`📍 ${displayChain(s.chain)} — ${eur(s.subtotal)}`);
      s.items.forEach((it) =>
        lines.push(
          `  ${state.checked[checkKey(it.chain, it.item_key)] ? "☑" : "☐"} ${it.qty}× ${it.product_name} (${catName(it.category_id)}) — ${eur(it.line_total)}`,
        ),
      );
      lines.push("");
    });
    lines.push(`Общо: ${eur(plan.total)}`);
    lines.push("Данни: kolkostruva.bg (КЗП)");
    return lines.join("\n");
  }

  /* ───────────────────────── каталог: всички продукти по групи ───────────────────────── */
  function populateCatalogFromRows(rows) {
    catalog.rows = rows || [];
    catalog.byProductKey = new Map();
    catalog.rows.forEach((p) => {
      catalog.byProductKey.set(`${p.product_id}|${p.chain_name}`, p);
      if (!catalog.byProductKey.has(String(p.product_id))) {
        catalog.byProductKey.set(String(p.product_id), p);
      }
    });
    catalog.categoryIndex = buildCatalogIndex(catalog.rows);
    catalog.loaded = true;
  }

  async function loadCatalog() {
    if (catalog.loading) return;
    const requestId = ++catalog.requestId;
    const city = state.ekatte_code;
    catalog.loading = true;
    catalog.error = false;
    renderCatalog();

    try {
      const rows = await getCityProducts(city);
      if (requestId !== catalog.requestId) return;
      if (city !== state.ekatte_code) {
        catalog.loading = false;
        catalog.loaded = false;
        loadCatalog();
        return;
      }
      populateCatalogFromRows(rows);
      renderBasket();
    } catch (err) {
      if (requestId !== catalog.requestId) return;
      console.error("Не успяхме да заредим каталога:", err);
      catalog.error = true;
    }

    catalog.loading = false;
    renderCatalog();
  }

  function buildCatalogIndex(rows) {
    catalog.productSearchText = new WeakMap();
    const byCategory = new Map();
    rows.forEach((product) => {
      const id = Number(product.category_id);
      if (!Number.isFinite(id)) return;
      catalog.productSearchText.set(
        product,
        norm(`${product.name} ${displayChain(product.chain_name)}`),
      );
      if (!byCategory.has(id)) {
        byCategory.set(id, {
          id,
          name: catName(id),
          nameSearchText: norm(catName(id)),
          rows: [],
          latestDate: "",
        });
      }
      const category = byCategory.get(id);
      category.rows.push(product);
      const date = String(product.date || "");
      if (date > category.latestDate) category.latestDate = date;
    });

    return Array.from(byCategory.values()).map((category) => {
      category.rows.sort(
        (a, b) => productEffectivePrice(a) - productEffectivePrice(b),
      );
      category.lowest = category.rows[0] || null;
      return category;
    });
  }

  function renderCatalog() {
    const sub = $("#catalog-subtitle");
    if (sub) {
      sub.textContent =
        rt.mode === "live"
          ? "Кликни конкретен продукт, за да го добавиш с магазина му, или добави цяла категория."
          : "Кликни конкретен продукт, за да го добавиш с магазина му (демо режим с примерни цени).";
    }
    const count = $("#catalog-count");
    const grid = $("#catalog-grid");
    const more = $("#catalog-more");
    const categorySelect = $("#catalog-category");

    const availableGroups = Array.from(
      new Set(catalog.categoryIndex.map((category) => catGroup(category.id))),
    ).sort((a, b) => a.localeCompare(b, "bg"));
    categorySelect.innerHTML =
      '<option value="all">Всички продуктови групи</option>' +
      availableGroups
        .map(
          (group) =>
            '<option value="' + esc(group) + '">' + esc(group) + "</option>",
        )
        .join("");
    if (catalog.group !== "all" && !availableGroups.includes(catalog.group)) {
      catalog.group = "all";
    }
    categorySelect.value = catalog.group;

    if (catalog.loading) {
      count.textContent = "Зареждане на продуктите за " + cityName() + "…";
      grid.innerHTML = '<div class="skel" style="height:170px"></div>'.repeat(
        4,
      );
      more.hidden = true;
      return;
    }
    if (catalog.error) {
      count.textContent = "Каталогът не можа да се зареди";
      grid.innerHTML =
        '<div class="state-inline">Не успяхме да заредим продуктите. Провери връзката с API-то и опитай отново.<div style="margin-top:12px"><button type="button" class="btn btn-soft btn-sm" data-retry-catalog>Опитай отново</button></div></div>';
      more.hidden = true;
      return;
    }

    const inBasketQty = new Map(state.items.map((i) => [i.item_key, i.qty]));
    const query = norm(catalog.query);
    const eligibleCategories = catalog.categoryIndex.filter(
      (category) =>
        catalog.group === "all" || catGroup(category.id) === catalog.group,
    );
    const categoryNameMatches = query
      ? eligibleCategories.filter((category) =>
          category.nameSearchText.includes(query),
        )
      : [];
    const groups = !query
      ? eligibleCategories
      : categoryNameMatches.length
        ? categoryNameMatches
        : eligibleCategories
            .map((category) => {
              const matchingRows = category.rows.filter((product) =>
                catalog.productSearchText.get(product)?.includes(query),
              );
              if (!matchingRows.length) return null;
              const latestDate = matchingRows.reduce((latest, product) => {
                const date = String(product.date || "");
                return date > latest ? date : latest;
              }, "");
              return {
                ...category,
                rows: matchingRows,
                lowest: matchingRows[0] || null,
                latestDate,
              };
            })
            .filter(Boolean);
    groups.sort(
      (a, b) =>
        productEffectivePrice(a.lowest || {}) -
        productEffectivePrice(b.lowest || {}),
    );

    const itemCount = groups.reduce(
      (total, category) => total + category.rows.length,
      0,
    );
    const latestDate = groups.reduce(
      (latest, category) =>
        category.latestDate > latest ? category.latestDate : latest,
      "",
    );
    count.textContent =
      countLabel(groups.length, "продуктова група", "продуктови групи") +
      " · " +
      countLabel(itemCount, "предложение", "предложения") +
      " · " +
      cityName() +
      (latestDate ? " · данни към " + latestDate : "");

    if (!groups.length) {
      grid.innerHTML =
        '<div class="state-inline">Няма продукти, които отговарят на търсенето.</div>';
      more.hidden = true;
      return;
    }

    const visibleGroups = groups.slice(0, catalog.shown);
    grid.innerHTML = visibleGroups
      .map((group) => {
        const low = group.lowest;
        const lowPrice = productEffectivePrice(low);
        const storeSort =
          catalog.storeSortByCategory.get(group.id) || "price-asc";
        const storesForGroup = Array.from(
          group.rows.reduce((byChain, product) => {
            if (!byChain.has(product.chain_name))
              byChain.set(product.chain_name, []);
            byChain.get(product.chain_name).push(product);
            return byChain;
          }, new Map()),
        ).map(([chain, offers]) => {
          offers.sort(
            (a, b) => productEffectivePrice(a) - productEffectivePrice(b),
          );
          return {
            chain,
            offers,
            cheapest: productEffectivePrice(offers[0]),
          };
        });
        storesForGroup.sort((a, b) => {
          if (storeSort === "name")
            return displayChain(a.chain).localeCompare(
              displayChain(b.chain),
              "bg",
            );
          const priceOrder = a.cheapest - b.cheapest;
          const orderedPrice =
            storeSort === "price-desc" ? -priceOrder : priceOrder;
          return (
            orderedPrice ||
            displayChain(a.chain).localeCompare(displayChain(b.chain), "bg")
          );
        });
        const storesExpanded = catalog.expandedChainGroups.has(group.id);
        const visibleStores = storesExpanded
          ? storesForGroup
          : storesForGroup.slice(0, CATALOG_DEFAULT_STORES);
        const stores = visibleStores
          .map(({ chain, offers }) => {
            const expansionKey = `${group.id}:${chain}`;
            const expanded = catalog.expandedStores.has(expansionKey);
            const visibleOffers = expanded
              ? offers
              : offers.slice(0, CATALOG_DEFAULT_OFFERS);
            const offersHtml = visibleOffers
              .map((p) => {
                const regular = Number(p.regular_price) || 0;
                const current = productEffectivePrice(p);
                const promo =
                  state.include_promos &&
                  p.promo_price != null &&
                  Number(p.promo_price) < regular;
                const cheapest = Math.abs(current - lowPrice) < 0.000001;
                const pKey = makeItemKey({
                  category_id: p.category_id,
                  product_id: p.product_id,
                  chain_name: p.chain_name,
                });
                const addedQty = inBasketQty.get(pKey) || 0;
                return (
                  '<article class="catalog-offer' +
                  (cheapest ? " is-cheapest" : "") +
                  (addedQty ? " in-basket" : "") +
                  '" data-offer-card data-add-prod="' +
                  esc(p.product_id) +
                  '" data-add-chain="' +
                  esc(p.chain_name) +
                  '" data-add-cat="' +
                  Number(p.category_id) +
                  '" data-add-name="' +
                  esc(p.name) +
                  '">' +
                  '<div class="catalog-offer-name">' +
                  esc(p.name) +
                  "</div>" +
                  '<div class="catalog-offer-price">' +
                  (promo ? "<s>" + eur(regular) + "</s>" : "") +
                  '<strong class="' +
                  (promo ? "is-promo" : "") +
                  '">' +
                  eur(current) +
                  "</strong>" +
                  (promo ? '<span class="catalog-promo">Промоция</span>' : "") +
                  "</div>" +
                  '<div class="catalog-offer-actions">' +
                  '<button type="button" class="btn ' +
                  (addedQty ? "btn-primary" : "btn-soft") +
                  ' btn-sm btn-add-offer" data-add-prod="' +
                  esc(p.product_id) +
                  '" data-add-chain="' +
                  esc(p.chain_name) +
                  '" data-add-cat="' +
                  Number(p.category_id) +
                  '" data-add-name="' +
                  esc(p.name) +
                  '">' +
                  '<span data-icon="' +
                  (addedQty ? "check" : "plus") +
                  '" data-size="14"></span> ' +
                  (addedQty ? "Добавено ×" + addedQty : "Добави") +
                  "</button>" +
                  '<button type="button" class="btn btn-ghost btn-sm" data-hist="' +
                  esc(p.product_id) +
                  '" data-chain="' +
                  esc(p.chain_name) +
                  '" data-cat="' +
                  Number(p.category_id) +
                  '" data-item-key="' +
                  esc(pKey) +
                  '" data-name="' +
                  esc(p.name) +
                  '">История</button>' +
                  "</div>" +
                  "</article>"
                );
              })
              .join("");
            const hiddenCount = offers.length - visibleOffers.length;
            const moreButton =
              hiddenCount > 0 || expanded
                ? '<button type="button" class="btn btn-ghost btn-sm catalog-offer-toggle" data-catalog-offers-toggle="' +
                  esc(expansionKey) +
                  '" aria-expanded="' +
                  String(expanded) +
                  '">' +
                  (expanded
                    ? "Покажи по-малко"
                    : "Покажи още (" + hiddenCount + ")") +
                  "</button>"
                : "";
            return (
              '<section class="catalog-store">' +
              '<div class="catalog-store-name"><h4' +
              chainTitleAttr(chain) +
              ">" +
              avatar(chain) +
              " " +
              esc(displayChain(chain)) +
              "</h4></div>" +
              '<div class="catalog-store-offers">' +
              offersHtml +
              moreButton +
              "</div>" +
              "</section>"
            );
          })
          .join("");
        const hiddenStoreCount = storesForGroup.length - visibleStores.length;
        const moreStoresButton =
          hiddenStoreCount > 0 || storesExpanded
            ? '<button type="button" class="btn btn-ghost btn-sm catalog-stores-toggle" data-catalog-stores-toggle="' +
              group.id +
              '" aria-expanded="' +
              String(storesExpanded) +
              '">' +
              (storesExpanded
                ? "Покажи по-малко магазини"
                : "Покажи още магазини (" + hiddenStoreCount + ")") +
              "</button>"
            : "";
        const chainCount = storesForGroup.length;
        const collapsed = catalog.collapsedGroups.has(group.id);
        const catInBasket = inBasketQty.get(`c:${group.id}`) || 0;
        return (
          '<article class="catalog-group">' +
          '<div class="catalog-group-head">' +
          "<div><h3>" +
          esc(group.name) +
          '</h3><p class="muted">' +
          countLabel(group.rows.length, "предложение", "предложения") +
          " в " +
          countLabel(chainCount, "верига", "вериги") +
          "</p></div>" +
          '<div class="catalog-best"><span>Най-евтин вариант</span><strong>' +
          eur(lowPrice) +
          "</strong><small>" +
          esc(displayChain(low.chain_name)) +
          " · " +
          esc(low.name) +
          "</small></div>" +
          '<label class="catalog-store-sort"><span>Подреди магазините</span><select data-catalog-sort-stores="' +
          group.id +
          '" aria-label="Сортирай магазините по най-ниската им цена">' +
          '<option value="price-asc"' +
          (storeSort === "price-asc" ? " selected" : "") +
          ">Най-евтините първо</option>" +
          '<option value="price-desc"' +
          (storeSort === "price-desc" ? " selected" : "") +
          ">Най-скъпите първо</option>" +
          '<option value="name"' +
          (storeSort === "name" ? " selected" : "") +
          ">По име</option></select></label>" +
          '<button type="button" class="icon-btn catalog-collapse" data-catalog-collapse="' +
          group.id +
          '" aria-controls="catalog-stores-' +
          group.id +
          '" aria-expanded="' +
          String(!collapsed) +
          '" aria-label="' +
          (collapsed ? "Разгъни предложенията" : "Свий предложенията") +
          '" title="' +
          (collapsed ? "Покажи предложенията" : "Скрий предложенията") +
          '"><span data-icon="' +
          (collapsed ? "chevron-down" : "chevron-up") +
          '" data-size="16"></span></button>' +
          '<div class="catalog-group-actions">' +
          '<button type="button" class="btn btn-soft btn-sm" data-pick-cat="' +
          group.id +
          '" title="Избери конкретен продукт и магазин от тази категория"><span data-icon="sliders" data-size="14"></span> Избери продукт</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-add-cat="' +
          group.id +
          '" title="Добави цялата категория (сравнява най-евтиния вариант във всяка верига)"><span data-icon="plus" data-size="14"></span> ' +
          (catInBasket ? "Категория ×" + catInBasket : "Обща категория") +
          "</button>" +
          "</div>" +
          "</div>" +
          '<div class="catalog-stores" id="catalog-stores-' +
          group.id +
          '"' +
          (collapsed ? " hidden" : "") +
          ">" +
          stores +
          moreStoresButton +
          "</div></article>"
        );
      })
      .join("");

    hydrateIcons(grid);
    more.hidden = groups.length <= catalog.shown;
    if (!more.hidden) {
      more.textContent = "Покажи още (" + (groups.length - catalog.shown) + ")";
    }
  }

  /* ───────────────────────── диалог: избор на конкретен продукт и магазин ───────────────────────── */
  async function openProductPicker(categoryId, opts = {}) {
    const cid = Number(categoryId);
    if (!Number.isFinite(cid)) return;

    picker.categoryId = cid;
    picker.replaceItemKey = opts.replaceItemKey || null;
    picker.query = "";
    picker.chain = "all";
    picker.sort = "price-asc";
    picker.error = false;
    picker.loading = true;
    picker.products = [];

    $("#picker-title").textContent = catName(cid);
    $("#picker-subtitle").textContent = picker.replaceItemKey
      ? `Смени избора за тази позиция в ${cityName()} — избери конкретен продукт и магазин или обща категория.`
      : `Избери конкретен продукт и магазин в ${cityName()} или добави цялата категория.`;
    $("#picker-q").value = "";
    $("#picker-sort").value = "price-asc";

    const d = $("#product-picker-dialog");
    if (d.showModal) {
      if (!d.open) d.showModal();
    } else {
      d.setAttribute("open", "");
    }

    renderProductPicker();

    const reqId = ++picker.requestId;
    const city = state.ekatte_code;
    try {
      const all = catalog.loaded ? catalog.rows : await getCityProducts(city);
      if (reqId !== picker.requestId) return;
      if (!catalog.loaded && city === state.ekatte_code) {
        populateCatalogFromRows(all);
        renderBasket();
      }
      picker.products = (all || []).filter(
        (p) => Number(p.category_id) === cid,
      );
      picker.loading = false;
    } catch (err) {
      if (reqId !== picker.requestId) return;
      console.error("Грешка при зареждане на продуктите за категория:", err);
      picker.loading = false;
      picker.error = true;
    }
    renderProductPicker();
  }

  function closeProductPicker() {
    const d = $("#product-picker-dialog");
    if (!d) return;
    if (d.close) d.close();
    else d.removeAttribute("open");
    picker.replaceItemKey = null;
  }

  function renderProductPicker() {
    const generalSlot = $("#picker-general-slot");
    const chainSelect = $("#picker-chain");
    const countEl = $("#picker-count");
    const listEl = $("#picker-list");
    if (!generalSlot || !chainSelect || !countEl || !listEl) return;

    const cid = picker.categoryId;
    const currentItem = picker.replaceItemKey
      ? findBasketItem(picker.replaceItemKey)
      : null;
    const isCurrentlyGeneral = !!(currentItem && !isSpecificItem(currentItem));

    generalSlot.innerHTML = `<div class="picker-general-card${isCurrentlyGeneral ? " is-selected" : ""}">
      <div class="picker-general-info">
        <strong>Обща категория: ${esc(catName(cid))}</strong>
        <span>Автоматично сравнява най-евтиния наличен вариант във всяка търговска верига.</span>
      </div>
      <button type="button" class="btn ${isCurrentlyGeneral ? "btn-primary" : "btn-soft"} btn-sm" data-picker-choose-general>
        ${isCurrentlyGeneral ? `${icon("check", 14)} Избрано` : picker.replaceItemKey ? "Обща категория" : `${icon("plus", 14)} Добави категорията`}
      </button>
    </div>`;

    const chains = Array.from(
      new Set(picker.products.map((p) => p.chain_name)),
    ).sort((a, b) => displayChain(a).localeCompare(displayChain(b), "bg"));
    chainSelect.innerHTML =
      '<option value="all">Всички магазини (' +
      chains.length +
      ")</option>" +
      chains
        .map(
          (ch) =>
            `<option value="${esc(ch)}">${esc(displayChain(ch))}</option>`,
        )
        .join("");
    if (picker.chain !== "all" && !chains.includes(picker.chain)) {
      picker.chain = "all";
    }
    chainSelect.value = picker.chain;

    if (picker.loading) {
      countEl.textContent = "Зареждане на предложенията…";
      listEl.innerHTML = '<div class="skel" style="height:64px"></div>'.repeat(
        4,
      );
      return;
    }

    if (picker.error) {
      countEl.textContent = "Грешка при зареждане";
      listEl.innerHTML =
        '<div class="state-inline">Не успяхме да заредим продуктите за тази категория.</div>';
      return;
    }

    const q = norm(picker.query);
    let rows = picker.products.filter((p) => {
      if (picker.chain !== "all" && p.chain_name !== picker.chain) return false;
      if (!q) return true;
      return norm(`${p.name} ${displayChain(p.chain_name)}`).includes(q);
    });

    rows = rows.slice();
    if (picker.sort === "price-desc") {
      rows.sort((a, b) => productEffectivePrice(b) - productEffectivePrice(a));
    } else if (picker.sort === "name") {
      rows.sort((a, b) => a.name.localeCompare(b.name, "bg"));
    } else {
      rows.sort((a, b) => productEffectivePrice(a) - productEffectivePrice(b));
    }

    const minPrice = picker.products.length
      ? Math.min(...picker.products.map(productEffectivePrice))
      : null;
    const inBasketQty = new Map(state.items.map((i) => [i.item_key, i.qty]));

    countEl.textContent = `${countLabel(rows.length, "предложение", "предложения")} в ${countLabel(chains.length, "магазин", "магазина")}`;

    if (!rows.length) {
      listEl.innerHTML =
        '<div class="state-inline">Няма продукти, които отговарят на филтъра.</div>';
      return;
    }

    listEl.innerHTML = rows
      .slice(0, 120)
      .map((p) => {
        const reg = Number(p.regular_price) || 0;
        const cur = productEffectivePrice(p);
        const promo =
          state.include_promos &&
          p.promo_price != null &&
          Number(p.promo_price) < reg;
        const isCheapest =
          minPrice != null && Math.abs(cur - minPrice) < 0.000001;
        const pKey = makeItemKey({
          category_id: p.category_id,
          product_id: p.product_id,
          chain_name: p.chain_name,
        });
        const isSelected = !!(
          picker.replaceItemKey && picker.replaceItemKey === pKey
        );
        const addedQty = inBasketQty.get(pKey) || 0;

        return `<div class="picker-item${isCheapest ? " is-cheapest" : ""}${isSelected ? " is-selected" : ""}">
          <div class="picker-item-main">
            ${avatar(p.chain_name)}
            <div class="picker-item-text">
              <span class="picker-item-name">${esc(p.name)}</span>
              <span class="picker-item-sub">
                <span${chainTitleAttr(p.chain_name)}>${esc(displayChain(p.chain_name))}</span>
                ${isCheapest ? '<span class="catalog-cheapest-badge">Най-евтин</span>' : ""}
                ${promo ? '<span class="catalog-promo">Промоция</span>' : ""}
              </span>
            </div>
          </div>
          <div class="picker-item-right">
            <div class="picker-item-price">${promo ? `<s>${eur(reg)}</s>` : ""}<strong class="${promo ? "is-promo" : ""}">${eur(cur)}</strong></div>
            <button type="button" class="btn ${isSelected || addedQty ? "btn-primary" : "btn-soft"} btn-sm" data-picker-pick-prod="${esc(p.product_id)}" data-picker-pick-chain="${esc(p.chain_name)}" data-picker-pick-name="${esc(p.name)}">
              ${
                isSelected
                  ? `${icon("check", 14)} Избран`
                  : picker.replaceItemKey
                    ? "Избери"
                    : addedQty
                      ? `${icon("plus", 14)} ×${addedQty}`
                      : `${icon("plus", 14)} Добави`
              }
            </button>
          </div>
        </div>`;
      })
      .join("");
  }

  /* ───────────────────────── промоции ───────────────────────── */
  async function loadDeals() {
    const d = rt.deals;
    if (d.loading) return;
    const token = ++d.token;
    d.loading = true;
    d.error = false;
    renderDeals();
    const city = state.ekatte_code;
    try {
      const rows = await Data.products({ ekatte_code: city, promo_only: true });
      if (token !== d.token) return;
      if (city !== state.ekatte_code) {
        d.loading = false;
        loadDeals();
        return;
      }
      d.all = rows
        .filter((r) => r.promo_price != null && r.promo_price < r.regular_price)
        .map((r) => {
          const abs = r.regular_price - r.promo_price;
          return Object.assign({}, r, {
            abs,
            pct: r.regular_price ? abs / r.regular_price : 0,
            catName: catName(r.category_id),
          });
        });
      d.loaded = true;
    } catch (e) {
      if (token !== d.token) return;
      console.error(e);
      d.error = true;
    }
    d.loading = false;
    renderDeals();
    verifyVisibleDeals();
  }

  function filteredDeals() {
    const d = rt.deals;
    let list = d.all;
    if (d.chain !== "all") list = list.filter((x) => x.chain_name === d.chain);
    if (d.onlyBasket) {
      const set = new Set(state.items.map((i) => i.category_id));
      list = list.filter((x) => set.has(x.category_id));
    }
    if (d.query) {
      const q = norm(d.query);
      list = list.filter((x) =>
        norm(`${x.name} ${x.catName} ${displayChain(x.chain_name)}`).includes(
          q,
        ),
      );
    }
    list = list.slice();
    if (d.sort === "abs") list.sort((a, b) => b.abs - a.abs);
    else if (d.sort === "price")
      list.sort((a, b) => a.promo_price - b.promo_price);
    else list.sort((a, b) => b.pct - a.pct);
    return list;
  }

  function verifyBadge(st) {
    if (st === "fake") return `${icon("alert", 14)} Съмнителна промоция`;
    if (st === "ok") return `${icon("check", 14)} Без сигнал за манипулация`;
    if (st === "none") return "";
    return `<span class="muted">проверка…</span>`;
  }

  function renderDeals() {
    const d = rt.deals;
    const grid = $("#deals-grid");
    const more = $("#deals-more");
    const count = $("#deals-count");

    const names = Array.from(new Set(d.all.map((x) => x.chain_name)));
    if (d.chain !== "all" && !names.includes(d.chain)) d.chain = "all";
    $("#deals-chains").innerHTML = names.length
      ? `<button type="button" class="chip ${d.chain === "all" ? "on" : ""}" data-dchain="all">Всички</button>` +
        names
          .map(
            (n) =>
              `<button type="button" class="chip ${d.chain === n ? "on" : ""}" data-dchain="${esc(n)}"${chainTitleAttr(n)}>${avatar(n)}<span>${esc(displayChain(n))}</span></button>`,
          )
          .join("")
      : "";

    if (d.loading) {
      count.textContent = "Зареждане на промоциите…";
      grid.innerHTML = Array.from(
        { length: 6 },
        () => `<div class="skel" style="height:200px"></div>`,
      ).join("");
      more.hidden = true;
      return;
    }
    if (d.error) {
      count.textContent = "Грешка при зареждане";
      grid.innerHTML = `<div class="state-inline" style="grid-column:1/-1">Не успяхме да заредим промоциите. <button type="button" class="btn btn-soft btn-sm" data-retry-deals>Опитай отново</button></div>`;
      more.hidden = true;
      return;
    }
    const list = filteredDeals();
    count.textContent = `${countLabel(list.length, "активна промоция", "активни промоции")} в ${cityName()}${list.length !== d.all.length ? ` (от ${d.all.length})` : ""}`;
    if (!list.length) {
      grid.innerHTML = `<div class="state-inline" style="grid-column:1/-1">Няма промоции, които отговарят на филтрите.</div>`;
      more.hidden = true;
      return;
    }
    const inBasketQty = new Map(state.items.map((i) => [i.item_key, i.qty]));
    const shown = list.slice(0, d.shown);
    grid.innerHTML = shown
      .map((x, i) => {
        const st = d.verified.get(x.product_id);
        const pKey = makeItemKey({
          category_id: x.category_id,
          product_id: x.product_id,
          chain_name: x.chain_name,
        });
        const addedQty = inBasketQty.get(pKey) || 0;
        return `<article class="deal${addedQty ? " in-basket" : ""}" data-deal="${esc(x.product_id)}" style="animation-delay:${Math.min(i, 11) * 25}ms">
          <div class="deal-top">${avatar(x.chain_name)}<span class="deal-chain"${chainTitleAttr(x.chain_name)}>${esc(displayChain(x.chain_name))}</span><span class="deal-pct">−${Math.round(x.pct * 100)}%</span></div>
          <h3 class="deal-name">${esc(x.name)}</h3>
          <p class="deal-cat">${esc(x.catName)}</p>
          <div class="deal-price"><strong>${eur(x.promo_price)}</strong><s>${eur(x.regular_price)}</s></div>
          <div class="deal-verify" data-state="${st || "pending"}">${verifyBadge(st)}</div>
          <div class="deal-actions">
            <button type="button" class="btn ${addedQty ? "btn-primary" : "btn-soft"} btn-sm" data-add-prod="${esc(x.product_id)}" data-add-chain="${esc(x.chain_name)}" data-add-cat="${x.category_id}" data-add-name="${esc(x.name)}">${icon(addedQty ? "check" : "plus", 14)} ${addedQty ? `Добавено ×${addedQty}` : "Добави"}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-hist="${esc(x.product_id)}" data-chain="${esc(x.chain_name)}" data-cat="${x.category_id}" data-item-key="${esc(pKey)}" data-name="${esc(x.name)}">${icon("trend-up", 14)} История</button>
          </div>
        </article>`;
      })
      .join("");
    more.hidden = list.length <= d.shown;
    more.textContent = `Покажи още (${list.length - d.shown})`;
  }

  async function verifyVisibleDeals() {
    const d = rt.deals;
    if (!d.loaded) return;
    const token = d.token;
    const todo = filteredDeals()
      .slice(0, d.shown)
      .filter((x) => !d.verified.has(x.product_id));
    await mapLimit(todo, 3, async (x) => {
      if (token !== d.token) return;
      let st = "none";
      try {
        const h = await getHistory(x.product_id);
        if (token !== d.token) return;
        st = h ? (h.fake_discount_warning ? "fake" : "ok") : "none";
      } catch (_) {
        return;
      }
      d.verified.set(x.product_id, st);
      const el = $(
        `[data-deal="${CSS.escape(String(x.product_id))}"] .deal-verify`,
      );
      if (el) {
        el.dataset.state = st;
        el.innerHTML = verifyBadge(st);
      }
    });
  }

  /* ───────────────────────── история ───────────────────────── */
  let chart = null;
  const destroyChart = () => {
    if (chart) {
      chart.destroy();
      chart = null;
    }
  };

  function historySelection() {
    const h = rt.history;
    const v = rt.view;
    const keys = state.items.map((i) => i.item_key);
    let itemKey = h.itemKey;
    let chain = h.chain;

    if (h.focus) {
      itemKey =
        h.focus.item_key ||
        (h.focus.product_id != null
          ? makeItemKey({
              category_id: h.focus.category_id,
              product_id: h.focus.product_id,
              chain_name: h.focus.chain_name,
            })
          : h.focus.category_id != null
            ? `c:${h.focus.category_id}`
            : itemKey);
      chain = h.focus.chain_name;
    }

    if (!itemKey || (!keys.includes(itemKey) && !h.focus)) {
      itemKey = keys.length ? keys[0] : null;
    }

    const basketItem = itemKey ? findBasketItem(itemKey) : null;
    const cat = h.focus
      ? h.focus.category_id
      : basketItem
        ? basketItem.category_id
        : null;

    const byChain = tableMapForItem(v, itemKey, cat);
    const chainNames = v ? v.rk.map((r) => r.chain_name) : [];

    // Винаги включваме магазина на конкретно избрания продукт, дори да не е в пълната класация
    if (
      basketItem &&
      isSpecificItem(basketItem) &&
      basketItem.chain_name &&
      !chainNames.includes(basketItem.chain_name)
    ) {
      chainNames.unshift(basketItem.chain_name);
    }
    if (
      h.focus &&
      h.focus.chain_name &&
      !chainNames.includes(h.focus.chain_name)
    ) {
      chainNames.unshift(h.focus.chain_name);
    }

    if (!chain || !chainNames.includes(chain)) {
      if (basketItem && isSpecificItem(basketItem) && basketItem.chain_name) {
        chain = basketItem.chain_name;
      } else if (v && v.best) {
        chain = v.best.chain_name;
      } else {
        chain = chainNames[0] || null;
      }
    }

    let product = null;
    if (h.focus && h.focus.product_id != null) {
      product = {
        product_id: Number(h.focus.product_id),
        name: h.focus.name,
        chain_name: h.focus.chain_name,
        category_id: h.focus.category_id,
      };
    } else if (
      basketItem &&
      isSpecificItem(basketItem) &&
      (!basketItem.chain_name || basketItem.chain_name === chain)
    ) {
      product = {
        product_id: Number(basketItem.product_id),
        name: basketItem.product_name || catName(basketItem.category_id),
        chain_name: basketItem.chain_name || chain,
        category_id: basketItem.category_id,
      };
    } else if (byChain && chain && byChain.has(chain)) {
      const it = byChain.get(chain);
      product = {
        product_id: Number(it.product_id),
        name: it.product_name,
        chain_name: chain,
        category_id: it.category_id,
      };
    }

    return {
      itemKey,
      basketItem,
      cat,
      chain,
      product,
      keys,
      chainNames,
      byChain,
    };
  }

  function renderHistoryControls() {
    const sel = historySelection();
    const h = rt.history;
    const catSel = $("#h-category");
    const optionItems = state.items.map((it) => ({
      key: it.item_key,
      label: isSpecificItem(it)
        ? `${it.product_name || catName(it.category_id)}${it.chain_name ? ` · ${displayChain(it.chain_name)}` : ""}`
        : catName(it.category_id),
    }));
    if (sel.itemKey && !optionItems.some((o) => o.key === sel.itemKey)) {
      const focusLabel =
        h.focus && h.focus.name
          ? `${h.focus.name}${h.focus.chain_name ? ` · ${displayChain(h.focus.chain_name)}` : ""} (извън кошницата)`
          : `${catName(sel.cat)} (извън кошницата)`;
      optionItems.push({ key: sel.itemKey, label: focusLabel });
    }
    catSel.innerHTML = optionItems.length
      ? optionItems
          .map(
            (o) =>
              `<option value="${esc(o.key)}"${o.key === sel.itemKey ? " selected" : ""}>${esc(o.label)}</option>`,
          )
          .join("")
      : `<option value="">— няма продукти в кошницата —</option>`;
    catSel.disabled = !optionItems.length;

    $("#h-chains").innerHTML = sel.chainNames
      .map((n) => {
        const isPinnedChain = !!(
          sel.basketItem &&
          isSpecificItem(sel.basketItem) &&
          sel.basketItem.chain_name === n
        );
        const available =
          isPinnedChain ||
          !!(sel.byChain && sel.byChain.has(n)) ||
          !!(h.focus && h.focus.chain_name === n);
        return `<button type="button" class="chip ${n === sel.chain && h.view === "single" ? "on" : ""}" data-hchain="${esc(n)}"${available ? "" : " disabled"}${chainTitleAttr(n)}>${avatar(n)}<span>${esc(displayChain(n))}</span></button>`;
      })
      .join("");
    $$("#h-range [data-range]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.range) === h.range),
      ),
    );
    const hasMulti = !!(
      (sel.byChain && sel.byChain.size > 0) ||
      (sel.basketItem && isSpecificItem(sel.basketItem))
    );
    $$("#h-view [data-hview]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.hview === h.view));
      if (b.dataset.hview === "all") b.disabled = !hasMulti;
    });
  }

  function renderFocusNote(sel) {
    const el = $("#h-focus-note");
    const f = rt.history.focus;
    if (f && !sel.keys.includes(sel.itemKey)) {
      el.innerHTML = `<div class="focus-note"><span>${icon("info", 15)} Показан е избран продукт: <b>${esc(f.name)}</b> · ${esc(displayChain(f.chain_name))}</span>
        <span class="chips">${
          f.category_id != null && f.product_id != null
            ? `<button type="button" class="btn btn-soft btn-sm" data-add-prod="${esc(f.product_id)}" data-add-chain="${esc(f.chain_name)}" data-add-cat="${f.category_id}" data-add-name="${esc(f.name)}">${icon("plus", 14)} Добави в кошницата</button>`
            : ""
        }<button type="button" class="btn btn-ghost btn-sm" data-clear-focus>Покажи моята кошница</button></span></div>`;
      return;
    }
    if (
      sel.product &&
      sel.basketItem &&
      isSpecificItem(sel.basketItem) &&
      rt.history.view === "single"
    ) {
      const sameStore =
        !sel.basketItem.chain_name || sel.basketItem.chain_name === sel.chain;
      el.innerHTML = `<div class="focus-note"><span>${icon("info", 15)} ${
        sameStore
          ? `Конкретен продукт от кошницата: <b>${esc(sel.product.name)}</b> · ${esc(displayChain(sel.chain))} <span class="muted">(${esc(catName(sel.cat))})</span>`
          : `Сравнение с най-евтиния продукт от „${esc(catName(sel.cat))}“ в <b>${esc(displayChain(sel.chain))}</b>: ${esc(sel.product.name)}`
      }</span></div>`;
      return;
    }
    el.innerHTML = "";
  }

  const shortDate = (iso) =>
    new Date(ts(iso)).toLocaleDateString("bg-BG", {
      day: "2-digit",
      month: "2-digit",
      timeZone: "UTC",
    });
  const cssVar = (n) =>
    getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function rgba(hex, a) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const stat = (label, val, sub, tone, dotColor) =>
    `<div class="stat"><div class="stat-label">${dotColor ? `<span class="stat-dot" style="background:${dotColor}"></span>` : ""}<span>${label}</span></div><div class="stat-val">${val}</div>${sub ? `<div class="stat-sub ${tone || ""}">${sub}</div>` : ""}</div>`;

  const fakeBandPlugin = {
    id: "fakeBand",
    beforeDatasetsDraw(c, _args, opts) {
      if (!opts || opts.from == null) return;
      const { ctx, chartArea, scales } = c;
      const x0 = scales.x.getPixelForValue(opts.from);
      const x1 = scales.x.getPixelForValue(opts.to);
      ctx.save();
      ctx.fillStyle = opts.fill;
      ctx.fillRect(x0, chartArea.top, Math.max(4, x1 - x0), chartArea.height);
      ctx.fillStyle = opts.text;
      ctx.font = "600 11px Inter, sans-serif";
      ctx.textBaseline = "top";
      const textX = Math.max(
        chartArea.left + 6,
        Math.min(x0 + 6, chartArea.right - 185),
      );
      ctx.fillText(opts.label, textX, chartArea.top + 6);
      ctx.restore();
    },
  };

  function baseChartOptions() {
    const ink = cssVar("--ink");
    const bg = cssVar("--bg");
    const fontScale =
      currentFont === "xlarge" ? 14 : currentFont === "large" ? 13 : 12;
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            usePointStyle: true,
            boxWidth: 9,
            boxHeight: 9,
            padding: 16,
            color: cssVar("--ink-2"),
            font: { weight: "600", size: fontScale },
          },
        },
        tooltip: {
          backgroundColor: ink,
          titleColor: bg,
          bodyColor: bg,
          padding: 10,
          cornerRadius: 10,
          callbacks: {
            label: (c) =>
              c.parsed.y == null
                ? null
                : ` ${c.dataset.label}: ${eur(c.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: cssVar("--muted"),
            maxTicksLimit: 8,
            maxRotation: 0,
            font: { size: fontScale - 1 },
          },
        },
        y: {
          grid: { color: cssVar("--line") },
          ticks: {
            color: cssVar("--muted"),
            callback: (val) => eur(val),
            font: { size: fontScale - 1 },
          },
          grace: "8%",
        },
      },
    };
  }

  async function drawHistory() {
    if (!booted) return;
    const token = ++rt.histToken;
    renderHistoryControls();
    const sel = historySelection();
    const wrap = $("#h-chart-wrap");
    const empty = $("#h-empty");
    const stats = $("#h-stats");
    const verdict = $("#h-verdict");
    const alertEl = $("#fakeDiscountAlert");
    renderFocusNote(sel);

    const showEmpty = (html) => {
      destroyChart();
      wrap.hidden = true;
      stats.innerHTML = "";
      verdict.innerHTML = "";
      alertEl.hidden = true;
      empty.hidden = false;
      empty.innerHTML = html;
    };

    const allEntries = [];
    if (rt.history.view === "all") {
      const seenChains = new Set();
      if (
        sel.basketItem &&
        isSpecificItem(sel.basketItem) &&
        sel.basketItem.chain_name
      ) {
        seenChains.add(sel.basketItem.chain_name);
        allEntries.push([
          sel.basketItem.chain_name,
          { product_id: Number(sel.basketItem.product_id) },
        ]);
      }
      if (sel.byChain) {
        sel.byChain.forEach((it, ch) => {
          if (!seenChains.has(ch)) {
            seenChains.add(ch);
            allEntries.push([ch, it]);
          }
        });
      }
    }
    const allMode = rt.history.view === "all" && allEntries.length > 0;

    if (!allMode && !sel.product) {
      showEmpty(
        state.items.length
          ? "Няма данни за избрания продукт в тази верига."
          : 'Добави продукти в кошницата или избери продукт от <button type="button" class="btn btn-soft btn-sm" data-goto="catalog">Каталог</button> / <button type="button" class="btn btn-soft btn-sm" data-goto="deals">Промоции</button>.',
      );
      return;
    }
    if (typeof Chart === "undefined") {
      showEmpty(
        "Графиката не може да се зареди — Chart.js (CDN) не е достъпен. Провери интернет връзката.",
      );
      return;
    }
    stats.innerHTML = `<div class="skel" style="height:68px;grid-column:1/-1"></div>`;
    const range = rt.history.range;
    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';

    try {
      if (allMode) {
        const hs = await mapLimit(allEntries, 4, ([, it]) =>
          getHistory(it.product_id),
        );
        if (token !== rt.histToken) return;
        const valid = allEntries
          .map(([ch], i) => ({ chain: ch, h: hs[i] }))
          .filter((x) => x.h);
        if (!valid.length) {
          showEmpty("Няма история за този продукт.");
          return;
        }
        const dates = Array.from(new Set(valid.flatMap((x) => x.h.dates)))
          .sort()
          .slice(-range);
        const datasets = valid.map((x) => {
          const m = new Map(
            x.h.dates.map((d, i) => [
              d,
              x.h.promo_prices[i] != null
                ? x.h.promo_prices[i]
                : x.h.regular_prices[i],
            ]),
          );
          const col = chainColor(x.chain);
          return {
            label: displayChain(x.chain),
            data: dates.map((d) => (m.has(d) ? m.get(d) : null)),
            borderColor: col,
            backgroundColor: col,
            borderWidth: 2.6,
            pointRadius: dates.length <= 7 ? 3 : 0,
            pointHoverRadius: 5,
            stepped: "before",
            spanGaps: true,
          };
        });
        const now = valid
          .map((x) => {
            const n = x.h.dates.length - 1;
            const promo = x.h.promo_prices[n] != null;
            return {
              chain: x.chain,
              cur: promo ? x.h.promo_prices[n] : x.h.regular_prices[n],
              promo,
            };
          })
          .sort((a, b) => a.cur - b.cur);
        stats.innerHTML = now
          .map((n, i) =>
            stat(
              esc(displayChain(n.chain)),
              eur(n.cur),
              n.promo ? "промоция" : "базова цена",
              i === 0 ? "good" : "",
              chainColor(n.chain),
            ),
          )
          .join("");
        verdict.innerHTML = "";
        alertEl.hidden = true;
        empty.hidden = true;
        wrap.hidden = false;
        destroyChart();
        chart = new Chart($("#priceHistoryChart"), {
          type: "line",
          data: { labels: dates.map(shortDate), datasets },
          options: baseChartOptions(),
        });
        return;
      }

      const h = await getHistory(sel.product.product_id);
      if (token !== rt.histToken) return;
      if (!h) {
        showEmpty(
          "Няма ценова история за този продукт в избраното населено място.",
        );
        return;
      }
      const a = analyzeHistory(h, range);
      const idx = [];
      for (let i = a.start; i < a.n; i++) idx.push(i);
      const shownDays = idx.length;

      stats.innerHTML =
        stat(
          "Сега",
          eur(a.cur),
          a.promoActive ? `промоция −${pct0(a.adv)}` : "базова цена",
          a.promoActive ? "good" : "",
        ) +
        stat("Базова цена", eur(a.regNow)) +
        stat(
          `Най-ниска · ${shownDays} ${plural(shownDays, "ден", "дни")}`,
          eur(a.min),
        ) +
        stat(
          "Средна",
          eur(a.avg),
          `${fmtPct(a.vsAvg)} спрямо средната`,
          a.vsAvg < -0.005 ? "good" : a.vsAvg > 0.005 ? "bad" : "",
        ) +
        stat("Най-висока", eur(a.max));

      if (h.fake_discount_warning) {
        alertEl.hidden = false;
        const chLabel = displayChain(h.chain_name);
        $("#fakeDiscountText").textContent = a.hike
          ? `Във верига ${chLabel} базовата цена на „${h.product_name}“ е била повишена от ${eur(a.hike.from)} на ${eur(a.hike.to)} през 7-те дни преди началото на промоцията (${eur(a.promoNow)}).`
          : `Във верига ${chLabel} е засечено повишение на базовата цена на „${h.product_name}“ непосредствено преди промоцията.`;
      } else {
        alertEl.hidden = true;
      }

      const vd = verdictFor(h, a);
      verdict.innerHTML = `<div class="verdict ${vd.tone}">${icon(vd.tone === "good" ? "check" : vd.tone === "warn" ? "alert" : "info", 20)}<div><strong>${esc(vd.title)}</strong><p>${esc(vd.text)}</p></div></div>`;

      const good = cssVar("--good") || cssVar("--accent");
      const warn = cssVar("--warn");
      let band = {};
      if (h.fake_discount_warning && a.hike) {
        band = {
          from: Math.max(0, a.hike.fromIdx - a.start),
          to: Math.max(0, a.hike.toIdx - a.start),
          fill: rgba(
            warn.startsWith("#") && warn.length === 7 ? warn : "#f59e0b",
            0.16,
          ),
          text: warn,
          label: "Повишение преди промоцията",
        };
      }
      const opts = baseChartOptions();
      opts.plugins.fakeBand = band;
      empty.hidden = true;
      wrap.hidden = false;
      destroyChart();
      chart = new Chart($("#priceHistoryChart"), {
        type: "line",
        data: {
          labels: idx.map((i) => shortDate(h.dates[i])),
          datasets: [
            {
              label: "Базова цена",
              data: idx.map((i) => h.regular_prices[i]),
              borderColor: cssVar("--muted"),
              borderDash: [6, 4],
              borderWidth: 2,
              stepped: "before",
              pointRadius: idx.length <= 7 ? 3 : 0,
              pointHoverRadius: 4,
            },
            {
              label: "Промоционална цена",
              data: idx.map((i) => h.promo_prices[i]),
              borderColor: good,
              backgroundColor: rgba(good.length === 7 ? good : "#10b981", 0.18),
              borderWidth: 3,
              stepped: "before",
              pointRadius: 3,
              pointBackgroundColor: good,
              fill: "-1",
              spanGaps: false,
            },
          ],
        },
        options: opts,
        plugins: [fakeBandPlugin],
      });
    } catch (e) {
      console.error(e);
      if (token === rt.histToken)
        showEmpty("Грешка при зареждане на историята.");
    }
  }

  function openHistory(t) {
    const pid =
      t.product_id != null && t.product_id !== "" ? Number(t.product_id) : null;
    rt.history.focus = {
      item_key: t.item_key || null,
      product_id: pid,
      chain_name: t.chain_name,
      name: t.name,
      category_id: t.category_id,
    };
    rt.history.view = "single";
    rt.history.itemKey = t.item_key || null;
    rt.history.category = t.category_id;
    rt.history.chain = t.chain_name;
    closeDrawer();
    setTab("history");
  }

  /* ───────────────────────── кошници: шаблони и запазени ───────────────────────── */
  function updateTemplateModeUI() {
    const cb = $("#template-auto-cheapest");
    const sub = $("#template-mode-sub");
    if (cb) cb.checked = !!state.template_auto_cheapest;
    if (sub) {
      sub.textContent = state.template_auto_cheapest
        ? `Включено: при зареждане избира най-евтиния конкретен продукт и магазин в ${cityName()} за всяка категория.`
        : "Изключено: добавя общи категории, за да сравняваш всички вериги равнопоставено.";
    }
  }

  function renderBasketsDialog() {
    updateTemplateModeUI();
    const saved = state.saved;
    $("#saved-list").innerHTML = saved.length
      ? saved
          .map(
            (b) =>
              `<li class="saved-item" data-saved="${esc(b.id)}"><div class="si-main"><b>${esc(b.name)}</b><small>${countLabel(b.items.length, "продукт", "продукта")}${(rt.settlementByCode.get(b.ekatte_code) || {}).name ? " · " + esc(rt.settlementByCode.get(b.ekatte_code).name) : ""}</small></div>
          <button type="button" class="btn btn-soft btn-sm" data-load-saved="${esc(b.id)}">Зареди</button>
          <button type="button" class="icon-btn sm danger" data-del-saved="${esc(b.id)}" aria-label="Изтрий ${esc(b.name)}">${icon("trash", 14)}</button></li>`,
          )
          .join("")
      : `<li class="muted">Още нямаш запазени кошници. Въведи име по-горе и натисни „Запази“.</li>`;
    $("#template-grid").innerHTML = (rt.templates || [])
      .map(
        (t) =>
          `<button type="button" class="template-card" data-template="${t.id}"${templateLoading ? " disabled" : ""}><span class="tc-emoji">${t.emoji}</span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small><small class="tc-count">${countLabel(t.items.length, "продукт", "продукта")}</small><span class="tc-mode">${state.template_auto_cheapest ? "Най-евтин конкретен продукт" : "Общи категории"}</span></button>`,
      )
      .join("");
  }
  function openBaskets() {
    renderBasketsDialog();
    const d = $("#baskets-dialog");
    if (d.showModal) {
      if (!d.open) d.showModal();
    } else d.setAttribute("open", "");
  }
  function closeBaskets() {
    const d = $("#baskets-dialog");
    if (d.close) d.close();
    else d.removeAttribute("open");
  }
  async function loadTemplate(id) {
    if (templateLoading) return;
    const t = (rt.templates || []).find((x) => x.id === id);
    if (!t) return;

    if (!state.template_auto_cheapest) {
      replaceBasket(clone(t.items), `Заредена кошница: ${t.name}`);
      closeBaskets();
      setTab("compare");
      return;
    }

    templateLoading = true;
    renderBasketsDialog();
    try {
      const city = state.ekatte_code;
      const rows = catalog.loaded ? catalog.rows : await getCityProducts(city);
      if (!catalog.loaded && city === state.ekatte_code) {
        populateCatalogFromRows(rows);
      }
      const specificItems = resolveTemplateItemsWithCheapest(t.items, rows);
      replaceBasket(
        specificItems,
        `Заредена кошница: ${t.name} (най-евтини конкретни продукти)`,
      );
    } catch (err) {
      console.error(err);
      replaceBasket(
        clone(t.items),
        `Заредена кошница: ${t.name} (общи категории)`,
      );
      toast(
        "Не успяхме да подберем конкретните продукти — заредени са общите категории.",
        { type: "warn" },
      );
    } finally {
      templateLoading = false;
      closeBaskets();
      setTab("compare");
    }
  }

  /* ───────────────────────── споделяне, експорт ───────────────────────── */
  function shareUrl() {
    const base = location.href.split("#")[0];
    const params = new URLSearchParams();
    params.set(
      "b",
      state.items
        .map((i) =>
          isSpecificItem(i)
            ? `${i.category_id}.${i.qty}.${i.product_id}`
            : `${i.category_id}.${i.qty}`,
        )
        .join(","),
    );
    const pinnedMeta = state.items.filter(isSpecificItem).map((i) => ({
      c: i.category_id,
      q: i.qty,
      p: i.product_id,
      n: i.product_name || "",
      s: i.chain_name || "",
    }));
    if (pinnedMeta.length) {
      params.set("sp", JSON.stringify(pinnedMeta));
    }
    params.set("c", state.ekatte_code);
    params.set("p", state.include_promos ? "1" : "0");
    return `${base}#${params.toString()}`;
  }
  async function shareBasket() {
    if (!state.items.length) {
      toast("Добави продукти, за да споделиш кошницата.");
      return;
    }
    const ok = await copyText(shareUrl());
    toast(
      ok ? "Линкът към кошницата е копиран" : "Не успяхме да копираме линка",
      ok ? {} : { type: "warn" },
    );
  }
  function applyHashState() {
    const raw = location.hash.replace(/^#/, "");
    if (!/(^|&)b=/.test(raw)) return;
    const p = new URLSearchParams(raw);
    const metaByKey = new Map();
    if (p.get("sp")) {
      try {
        const arr = JSON.parse(p.get("sp"));
        if (Array.isArray(arr)) {
          arr.forEach((m) => {
            metaByKey.set(`${m.c}:${m.p}`, m);
          });
        }
      } catch (_) {
        /* ignore malformed sp */
      }
    }
    const items = [];
    (p.get("b") || "").split(",").forEach((tok) => {
      if (!tok) return;
      const parts = tok.split(".");
      const cid = Number(parts[0]);
      const qty = parseInt(parts[1] || "1", 10) || 1;
      const pid = parts[2] != null && parts[2] !== "" ? Number(parts[2]) : null;
      if (!Number.isFinite(cid)) return;
      if (pid != null && Number.isFinite(pid)) {
        const m = metaByKey.get(`${cid}:${pid}`);
        items.push({
          category_id: cid,
          qty,
          product_id: pid,
          product_name: (m && m.n) || null,
          chain_name: (m && m.s) || null,
        });
      } else {
        items.push({ category_id: cid, qty });
      }
    });
    const clean = cleanItems(items);
    if (!clean.length) return;
    state.items = clean;
    state.seededMode = "custom";
    if (p.get("c")) state.ekatte_code = p.get("c");
    if (p.has("p")) state.include_promos = p.get("p") !== "0";
    saveState();
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch (_) {
      /* file:// */
    }
    rt.sharedLoaded = true;
  }
  function exportCsv() {
    const v = rt.view;
    if (!v) return;
    const cols = v.rk.map((r) => r.chain_name);
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const num = (n) => Number(n).toFixed(2).replace(".", ",");
    const rows = [
      ["Продукт", "Категория", "Количество"]
        .concat(cols.map(displayChain))
        .map(q)
        .join(";"),
    ];
    state.items.forEach((i) => {
      const byChain = tableMapForItem(v, i.item_key, i.category_id);
      if (!byChain) return;
      rows.push(
        [
          q(
            isSpecificItem(i)
              ? `${i.product_name || catName(i.category_id)}${i.chain_name ? ` (${displayChain(i.chain_name)})` : ""}`
              : catName(i.category_id),
          ),
          q(catName(i.category_id)),
          i.qty,
        ]
          .concat(
            cols.map((c) =>
              byChain.get(c) ? num(byChain.get(c).line_total) : "",
            ),
          )
          .join(";"),
      );
    });
    rows.push(
      [q("ОБЩО"), "", ""].concat(v.rk.map((r) => num(r.total_cost))).join(";"),
    );
    const blob = new Blob(["\ufeff" + rows.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kolko-struva-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("CSV файлът е изтеглен");
  }

  /* ───────────────────────── табове, drawer ───────────────────────── */
  function setTab(name, opts = {}) {
    if (!["compare", "catalog", "plan", "deals", "history"].includes(name))
      name = "compare";
    state.tab = name;
    saveState();
    $$(".tab").forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    $$(".view").forEach((v) => {
      v.hidden = v.id !== `view-${name}`;
    });
    if (!booted) return;
    if (name === "deals") {
      if (!rt.deals.loaded && !rt.deals.loading) loadDeals();
      else {
        renderDeals();
        verifyVisibleDeals();
      }
    }
    if (name === "catalog") {
      if (!catalog.loaded && !catalog.loading) loadCatalog();
      else renderCatalog();
    }
    if (name === "history") drawHistory();
    if (name === "plan") renderPlan();
    if (!opts.noScroll) {
      const top = $("#main").getBoundingClientRect().top + window.scrollY - 76;
      if (window.scrollY > top + 40)
        window.scrollTo({ top, behavior: REDUCED ? "auto" : "smooth" });
    }
  }
  function openDrawer() {
    document.body.classList.add("drawer-open");
    $("#mobile-open").setAttribute("aria-expanded", "true");
  }
  function closeDrawer() {
    document.body.classList.remove("drawer-open");
    const b = $("#mobile-open");
    if (b) b.setAttribute("aria-expanded", "false");
  }
  function focusSearch() {
    if (mobileMQ.matches) openDrawer();
    setTimeout(() => $("#add-input").focus(), mobileMQ.matches ? 80 : 0);
  }

  /* ───────────────────────── синхронизация на контролите ───────────────────────── */
  function syncControls() {
    $("#city-input").value = cityName();
    $("#promo-toggle").checked = state.include_promos;
    $("#budget-input").value = state.budget ? String(state.budget) : "";
    const budgetBox = $("#budget-box");
    if (budgetBox && state.budget) budgetBox.open = true;
    $("#deals-sort").value = rt.deals.sort;
    $("#deals-only-basket").checked = rt.deals.onlyBasket;
    updateTemplateModeUI();
  }

  async function reconnect() {
    const btn = $("#api-status");
    btn.disabled = true;
    $("#api-status-text").textContent = "Свързване…";
    const wasLive = rt.mode === "live";
    const ok = await connect();
    btn.disabled = false;
    if (ok) {
      sanitizeState({ items: true });
      syncControls();
      rt.deals.token++;
      rt.deals.loaded = false;
      rt.deals.loading = false;
      rt.deals.all = [];
      rt.deals.verified.clear();
      rt.excludedOpen = false;
      rt.excludedDiag = null;
      resetCatalogCache();
      if (state.tab === "catalog") loadCatalog();
      toast(
        wasLive
          ? "Връзката с API-то е наред"
          : "Свързано с API-то — зареждаме реални цени",
      );
      updateStatus();
      renderBasket();
      await refresh();
      if (state.tab === "deals") loadDeals();
    } else {
      updateStatus();
      toast(
        wasLive
          ? "Връзката с API-то е нестабилна"
          : "Няма връзка с API-то. Остават демо данните.",
        { type: "warn" },
      );
    }
  }

  hooks.offline = () => {
    updateStatus();
    syncControls();
    renderBasket();
    rt.deals.loaded = false;
    resetCatalogCache();
    toast("Няма връзка с API-то — показваме демо данни.", {
      type: "warn",
      action: { label: "Опитай пак", fn: reconnect },
    });
  };

  /* ───────────────────────── събития ───────────────────────── */
  function bindEvents() {
    /* табове */
    $("#tabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tab]");
      if (b) setTab(b.dataset.tab);
    });
    $("#tabs").addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const tabs = $$(".tab");
      const i = tabs.findIndex(
        (t) => t.getAttribute("aria-selected") === "true",
      );
      const next =
        tabs[
          (i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length
        ];
      next.focus();
      setTab(next.dataset.tab, { noScroll: true });
    });

    /* тема и размер на текста */
    $("#font-toggle").addEventListener("click", cycleFont);
    $("#theme-toggle").addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = $("#theme-menu");
      setThemeMenuOpen(menu.hidden);
    });
    $("#theme-menu").addEventListener("click", (e) => {
      const opt = e.target.closest("[data-theme-id]");
      if (!opt) return;
      applyTheme(opt.dataset.themeId, true);
      setThemeMenuOpen(false);
    });
    document.addEventListener("click", (e) => {
      if (!$("#theme-picker").contains(e.target)) {
        setThemeMenuOpen(false);
      }
    });

    /* глобални действия */
    document.addEventListener("click", (e) => {
      const t = e.target;
      let el;
      if ((el = t.closest("[data-goto]"))) return setTab(el.dataset.goto);
      if (t.closest("[data-open-baskets]")) return openBaskets();
      if ((el = t.closest("[data-template]")))
        return loadTemplate(el.dataset.template);
      if ((el = t.closest("[data-hist]"))) {
        return openHistory({
          item_key: el.dataset.itemKey || null,
          product_id: el.dataset.hist,
          chain_name: el.dataset.chain,
          name: el.dataset.name,
          category_id: el.dataset.cat ? Number(el.dataset.cat) : null,
        });
      }
      if ((el = t.closest("[data-pick-cat]"))) {
        return openProductPicker(Number(el.dataset.pickCat));
      }
      if ((el = t.closest("button[data-add-prod]"))) {
        addSpecificProduct({
          product_id: Number(el.dataset.addProd),
          chain_name: el.dataset.addChain,
          category_id: Number(el.dataset.addCat),
          name: el.dataset.addName,
        });
        if (state.tab === "history") drawHistory();
        return;
      }
      if (
        (el = t.closest("[data-offer-card]")) &&
        !t.closest("button, a, input, select")
      ) {
        addSpecificProduct({
          product_id: Number(el.dataset.addProd),
          chain_name: el.dataset.addChain,
          category_id: Number(el.dataset.addCat),
          name: el.dataset.addName,
        });
        return;
      }
      if ((el = t.closest("[data-catalog-offers-toggle]"))) {
        const key = el.dataset.catalogOffersToggle;
        if (catalog.expandedStores.has(key)) catalog.expandedStores.delete(key);
        else catalog.expandedStores.add(key);
        return renderCatalog();
      }
      if ((el = t.closest("[data-catalog-stores-toggle]"))) {
        const id = Number(el.dataset.catalogStoresToggle);
        if (catalog.expandedChainGroups.has(id))
          catalog.expandedChainGroups.delete(id);
        else catalog.expandedChainGroups.add(id);
        return renderCatalog();
      }
      if ((el = t.closest("[data-catalog-collapse]"))) {
        const id = Number(el.dataset.catalogCollapse);
        if (catalog.collapsedGroups.has(id)) catalog.collapsedGroups.delete(id);
        else catalog.collapsedGroups.add(id);
        return renderCatalog();
      }
      if ((el = t.closest("[data-quick]")))
        return addCategory(Number(el.dataset.quick));
      if ((el = t.closest("button[data-add-cat]"))) {
        addCategory(Number(el.dataset.addCat));
        if (state.tab === "history") drawHistory();
        return;
      }
      if (t.closest("[data-diagnose-excluded]"))
        return diagnoseExcludedChains();
      if (t.closest("[data-retry]")) return refresh();
      if (t.closest("[data-retry-catalog]")) return loadCatalog();
      if (t.closest("[data-retry-deals]")) return loadDeals();
      if ((el = t.closest("[data-remove-cat]")))
        return removeCategoryItems(Number(el.dataset.removeCat));
      if (t.closest("[data-focus-search]")) return focusSearch();
      if (t.closest("[data-clear-focus]")) {
        rt.history.focus = null;
        return drawHistory();
      }
    });

    /* кошница */
    const basketListEl = $("#basket-items");
    basketListEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const li = btn.closest("[data-item-key]");
      if (!li) return;
      const key = li.dataset.itemKey;
      const catId = Number(li.dataset.cat);
      if (btn.dataset.act === "inc") changeQty(key, 1);
      else if (btn.dataset.act === "dec") changeQty(key, -1);
      else if (btn.dataset.act === "pick")
        openProductPicker(catId, { replaceItemKey: key });
      else removeItem(key);
    });
    basketListEl.addEventListener("focusin", (e) => {
      const inp = e.target.closest("[data-qty-input]");
      if (!inp) return;
      inp.dataset.prev = inp.value;
      inp.select();
    });
    basketListEl.addEventListener("mouseup", (e) => {
      const inp = e.target.closest("[data-qty-input]");
      if (
        inp &&
        document.activeElement === inp &&
        inp.selectionStart === 0 &&
        inp.selectionEnd === inp.value.length
      ) {
        e.preventDefault();
      }
    });
    basketListEl.addEventListener("input", (e) => {
      const inp = e.target.closest("[data-qty-input]");
      if (!inp) return;
      const digits = inp.value.replace(/\D+/g, "").slice(0, 2);
      if (inp.value !== digits) inp.value = digits;
      if (!digits) return;
      const n = parseInt(digits, 10);
      if (n >= 1 && n <= 99) {
        const key = inp.closest("[data-item-key]").dataset.itemKey;
        setQty(key, n, { live: true });
      }
    });
    basketListEl.addEventListener("keydown", (e) => {
      const inp = e.target.closest("[data-qty-input]");
      if (!inp) return;
      const key = inp.closest("[data-item-key]").dataset.itemKey;
      if (e.key === "Enter") {
        e.preventDefault();
        inp.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (inp.dataset.prev) {
          inp.value = inp.dataset.prev;
          setQty(key, inp.dataset.prev, { live: true });
        }
        inp.blur();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const next = clamp((parseInt(inp.value, 10) || 0) + 1, 1, 99);
        inp.value = String(next);
        setQty(key, next, { live: true });
        inp.select();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = clamp((parseInt(inp.value, 10) || 2) - 1, 1, 99);
        inp.value = String(next);
        setQty(key, next, { live: true });
        inp.select();
      }
    });
    basketListEl.addEventListener("focusout", (e) => {
      const inp = e.target.closest("[data-qty-input]");
      if (!inp) return;
      const li = inp.closest("[data-item-key]");
      if (!li) return;
      const key = li.dataset.itemKey;
      const it = findBasketItem(key);
      if (!it) return;
      const digits = inp.value.replace(/\D+/g, "");
      if (!digits) {
        inp.value = String(it.qty);
        return;
      }
      const n = parseInt(digits, 10);
      if (n === 0) {
        removeItem(key);
        return;
      }
      const clamped = clamp(n, 1, 99);
      inp.value = String(clamped);
      if (it.qty !== clamped) {
        setQty(key, clamped, { warnMax: true });
      }
    });
    $("#promo-toggle").addEventListener("change", (e) => {
      state.include_promos = e.target.checked;
      saveState();
      if (state.tab === "catalog" && catalog.loaded) renderCatalog();
      scheduleRefresh(0);
    });
    let lastBudgetClampToast = 0;
    const budgetInput = $("#budget-input");
    budgetInput.addEventListener("keydown", (e) => {
      if (["e", "E", "+", "-"].includes(e.key)) e.preventDefault();
    });
    budgetInput.addEventListener("input", (e) => {
      const raw = String(e.target.value || "")
        .trim()
        .replace(",", ".");
      const num = raw ? Number(raw) : NaN;
      const exceeded =
        raw !== "" && (!Number.isFinite(num) || num > MAX_BUDGET);
      if (exceeded) {
        state.budget = MAX_BUDGET;
        e.target.value = String(MAX_BUDGET);
        const now = Date.now();
        if (now - lastBudgetClampToast > 2500) {
          lastBudgetClampToast = now;
          toast(`Максималният бюджет е ${eur(MAX_BUDGET)}`, { type: "warn" });
        }
      } else {
        state.budget = cleanBudget(raw);
      }
      saveState();
      renderBudget();
      if (rt.view) $("#hero").innerHTML = heroHTML(rt.view);
    });
    budgetInput.addEventListener("blur", (e) => {
      e.target.value = state.budget ? String(state.budget) : "";
    });
    $("#reset-basket-btn").addEventListener("click", clearBasket);
    $("#share-basket").addEventListener("click", shareBasket);
    $("#open-baskets").addEventListener("click", openBaskets);
    $("#open-search").addEventListener("click", focusSearch);

    /* drawer */
    $("#mobile-open").addEventListener("click", () =>
      document.body.classList.contains("drawer-open")
        ? closeDrawer()
        : openDrawer(),
    );
    $("#close-drawer").addEventListener("click", closeDrawer);
    $("#scrim").addEventListener("click", closeDrawer);
    const onMq = () => {
      if (!mobileMQ.matches) closeDrawer();
    };
    if (mobileMQ.addEventListener) mobileMQ.addEventListener("change", onMq);

    /* статус */
    $("#api-status").addEventListener("click", reconnect);

    /* сравнение */
    $("#rank-seg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-rank]");
      if (!b) return;
      rt.rankView = b.dataset.rank;
      renderCompare();
    });
    $("#chain-filter").addEventListener("click", (e) => {
      if (e.target.closest("#toggle-excluded-chains")) {
        rt.excludedOpen = !rt.excludedOpen;
        renderChainFilter();
        return;
      }
      const b = e.target.closest("[data-chain]");
      if (!b || b.disabled) return;
      const name = b.dataset.chain;
      const ex = new Set(state.excluded_chains);
      if (ex.has(name)) ex.delete(name);
      else {
        const visible = rt.result.rankings.filter(
          (r) => !ex.has(r.chain_name),
        ).length;
        if (visible <= 1) {
          toast("Поне една верига трябва да остане видима", { type: "warn" });
          return;
        }
        ex.add(name);
      }
      state.excluded_chains = Array.from(ex);
      saveState();
      renderAll();
      loadTrend();
    });
    $("#trend-card").addEventListener("change", (e) => {
      const sel = e.target.closest("#trend-chain-select");
      if (!sel) return;
      rt.trendChain = sel.value;
      loadTrend();
    });
    $("#store-results").addEventListener(
      "toggle",
      (e) => {
        if (!e.target.matches || !e.target.matches("details.rank")) return;
        rt.openTouched = true;
        rt.openChains = new Set(
          $$("details.rank[open]", $("#store-results")).map(
            (d) => d.dataset.chain,
          ),
        );
      },
      true,
    );
    $("#export-csv").addEventListener("click", exportCsv);

    /* план */
    $("#plan-opts").addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]");
      if (!b) return;
      state.max_stores = Number(b.dataset.k);
      saveState();
      renderPlan();
    });
    $("#plan-lists").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-check]");
      if (!cb) return;
      if (cb.checked) state.checked[cb.dataset.check] = true;
      else delete state.checked[cb.dataset.check];
      saveState();
      renderPlan();
    });
    $("#plan-copy").addEventListener("click", async () => {
      const ok = await copyText(planText());
      toast(
        ok
          ? "Списъкът е копиран — постави го в съобщение"
          : "Не успяхме да копираме списъка",
        ok ? {} : { type: "warn" },
      );
    });
    $("#plan-print").addEventListener("click", () => window.print());
    $("#plan-reset").addEventListener("click", () => {
      state.checked = {};
      saveState();
      renderPlan();
    });

    /* промоции */
    let dealsTimer = null;
    $("#deals-q").addEventListener("input", (e) => {
      clearTimeout(dealsTimer);
      dealsTimer = setTimeout(() => {
        rt.deals.query = e.target.value.trim();
        rt.deals.shown = 12;
        renderDeals();
        verifyVisibleDeals();
      }, 180);
    });
    $("#deals-sort").addEventListener("change", (e) => {
      rt.deals.sort = e.target.value;
      rt.deals.shown = 12;
      renderDeals();
      verifyVisibleDeals();
    });
    $("#deals-only-basket").addEventListener("change", (e) => {
      rt.deals.onlyBasket = e.target.checked;
      rt.deals.shown = 12;
      renderDeals();
      verifyVisibleDeals();
    });
    $("#deals-chains").addEventListener("click", (e) => {
      const b = e.target.closest("[data-dchain]");
      if (!b) return;
      rt.deals.chain = b.dataset.dchain;
      rt.deals.shown = 12;
      renderDeals();
      verifyVisibleDeals();
    });
    $("#deals-more").addEventListener("click", () => {
      rt.deals.shown += 12;
      renderDeals();
      verifyVisibleDeals();
    });

    /* продуктов каталог */
    let catalogTimer = null;
    $("#catalog-q").addEventListener("input", (e) => {
      clearTimeout(catalogTimer);
      catalogTimer = setTimeout(() => {
        catalog.query = e.target.value.trim();
        catalog.shown = 12;
        renderCatalog();
      }, 240);
    });
    $("#catalog-category").addEventListener("change", (e) => {
      catalog.group = e.target.value;
      catalog.shown = 12;
      renderCatalog();
    });
    $("#catalog-more").addEventListener("click", () => {
      catalog.shown += 12;
      renderCatalog();
    });
    $("#catalog-grid").addEventListener("change", (e) => {
      const select = e.target.closest("[data-catalog-sort-stores]");
      if (!select) return;
      catalog.storeSortByCategory.set(
        Number(select.dataset.catalogSortStores),
        select.value,
      );
      renderCatalog();
    });

    /* история */
    $("#h-category").addEventListener("change", (e) => {
      rt.history.focus = null;
      rt.history.itemKey = e.target.value || null;
      const bi = rt.history.itemKey ? findBasketItem(rt.history.itemKey) : null;
      rt.history.category = bi ? bi.category_id : null;
      rt.history.chain = bi && bi.chain_name ? bi.chain_name : null;
      drawHistory();
    });
    $("#h-chains").addEventListener("click", (e) => {
      const b = e.target.closest("[data-hchain]");
      if (!b || b.disabled) return;
      if (rt.history.focus && rt.history.focus.chain_name !== b.dataset.hchain)
        rt.history.focus = null;
      rt.history.chain = b.dataset.hchain;
      rt.history.view = "single";
      drawHistory();
    });
    $("#h-range").addEventListener("click", (e) => {
      const b = e.target.closest("[data-range]");
      if (!b) return;
      rt.history.range = Number(b.dataset.range);
      drawHistory();
    });
    $("#h-view").addEventListener("click", (e) => {
      const b = e.target.closest("[data-hview]");
      if (!b || b.disabled) return;
      rt.history.view = b.dataset.hview;
      if (rt.history.view === "all") rt.history.focus = null;
      drawHistory();
    });

    /* диалог: кошници */
    $("#dialog-close").addEventListener("click", closeBaskets);
    $("#baskets-dialog").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeBaskets();
    });
    $("#template-auto-cheapest").addEventListener("change", (e) => {
      state.template_auto_cheapest = e.target.checked;
      saveState();
      renderBasketsDialog();
    });
    $("#save-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#save-name").value.trim();
      if (!name) return;
      if (!state.items.length) {
        toast("Кошницата е празна — няма какво да се запази", { type: "warn" });
        return;
      }
      state.saved.unshift({
        id: Math.random().toString(36).slice(2, 10),
        name,
        ekatte_code: state.ekatte_code,
        include_promos: state.include_promos,
        items: clone(state.items),
        created: Date.now(),
      });
      state.saved = state.saved.slice(0, 20);
      saveState();
      $("#save-name").value = "";
      renderBasketsDialog();
      toast(`Запазена: ${name}`);
    });
    $("#saved-list").addEventListener("click", (e) => {
      const load = e.target.closest("[data-load-saved]");
      const del = e.target.closest("[data-del-saved]");
      if (load) {
        const b = state.saved.find((x) => x.id === load.dataset.loadSaved);
        if (!b) return;
        if (b.ekatte_code && rt.settlementByCode.has(b.ekatte_code))
          setCity(b.ekatte_code, { silent: true });
        if (typeof b.include_promos === "boolean") {
          state.include_promos = b.include_promos;
          $("#promo-toggle").checked = b.include_promos;
        }
        replaceBasket(b.items, `Заредена: ${b.name}`);
        closeBaskets();
        setTab("compare");
      } else if (del) {
        state.saved = state.saved.filter((x) => x.id !== del.dataset.delSaved);
        saveState();
        renderBasketsDialog();
      }
    });

    /* диалог: избор на конкретен продукт и магазин */
    $("#picker-close").addEventListener("click", closeProductPicker);
    $("#product-picker-dialog").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) return closeProductPicker();
      if (e.target.closest("[data-picker-choose-general]")) {
        if (picker.replaceItemKey) {
          replaceItemSelection(picker.replaceItemKey, {
            category_id: picker.categoryId,
            product_id: null,
          });
        } else {
          addCategory(picker.categoryId);
        }
        closeProductPicker();
        return;
      }
      const btn = e.target.closest("[data-picker-pick-prod]");
      if (!btn) return;
      const picked = {
        category_id: picker.categoryId,
        product_id: Number(btn.dataset.pickerPickProd),
        chain_name: btn.dataset.pickerPickChain,
        name: btn.dataset.pickerPickName,
      };
      if (picker.replaceItemKey) {
        replaceItemSelection(picker.replaceItemKey, picked);
        closeProductPicker();
      } else {
        addSpecificProduct(picked);
        renderProductPicker();
      }
    });
    let pickerTimer = null;
    $("#picker-q").addEventListener("input", (e) => {
      clearTimeout(pickerTimer);
      pickerTimer = setTimeout(() => {
        picker.query = e.target.value.trim();
        renderProductPicker();
      }, 160);
    });
    $("#picker-chain").addEventListener("change", (e) => {
      picker.chain = e.target.value;
      renderProductPicker();
    });
    $("#picker-sort").addEventListener("change", (e) => {
      picker.sort = e.target.value;
      renderProductPicker();
    });

    /* клавиатура */
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toUpperCase();
      const typing =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        e.target.isContentEditable;
      if (
        (e.key === "k" && (e.metaKey || e.ctrlKey)) ||
        (e.key === "/" && !typing)
      ) {
        e.preventDefault();
        focusSearch();
      } else if (e.key === "Escape") {
        setThemeMenuOpen(false);
        closeDrawer();
      }
    });
  }

  function initCombos() {
    const cityInput = $("#city-input");
    createCombo({
      input: cityInput,
      list: $("#city-list"),
      getOptions: cityOptions,
      onPick: (o) => {
        setCity(o.value.code);
        cityInput.value = cityName();
        cityInput.blur();
      },
    });
    cityInput.addEventListener("blur", () => {
      setTimeout(() => {
        cityInput.value = cityName();
      }, 140);
    });
    const addInput = $("#add-input");
    addComboRef = createCombo({
      input: addInput,
      list: $("#add-list"),
      keepOpen: true,
      onFocus: warmCityProductsForSearch,
      getOptions: categoryOptions,
      onPick: (o) => {
        if (o.kind === "product") {
          addSpecificProduct(o.value, 1, { silent: false });
        } else {
          addCategory(o.value.id, 1, { silent: true });
        }
        addInput.value = "";
      },
    });
  }

  /* ───────────────────────── старт ───────────────────────── */
  async function boot() {
    hydrateIcons(document);
    applyTheme(currentTheme, false);
    applyFont(currentFont, false);
    bindEvents();
    setTab(state.tab, { noScroll: true });
    $("#hero").innerHTML = `<div class="skel skel-hero"></div>`;

    const live = await connect();
    if (!live) SB.useDemo(false);
    applyHashState();
    sanitizeState({ items: true });
    initCombos();
    syncControls();
    updateStatus();
    booted = true;
    renderBasket();
    if (rt.sharedLoaded) toast("Заредена е споделена кошница");
    else if (!live)
      toast(
        "Показваме демо данни — стартирай бекенда, за да видиш реални цени.",
        { type: "warn" },
      );
    await refresh();
    if (state.tab === "catalog") loadCatalog();
    if (state.tab === "deals") loadDeals();
    if (state.tab === "history") drawHistory();
  }

  boot().catch((err) => {
    console.error(err);
    const hero = $("#hero");
    if (hero)
      hero.innerHTML = `<div class="state-card warn"><div class="state-ic">${icon("alert", 30)}</div><h3>Нещо се обърка при стартирането</h3><p>${esc(err && err.message)}</p></div>`;
  });
})();
