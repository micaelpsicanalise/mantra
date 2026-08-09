/**
 * flash-decor-mantra.js, Mantra
 * Portado da técnica de "fractal de flash" do Caos Astral (múltiplas
 * passagens decrescentes preenchem cada buraco deixado pela passagem
 * anterior), com três ajustes pro Mantra:
 *   1. Mandalas, yantras e o símbolo Om no lugar de flash de tatuagem
 *      ou símbolos astrológicos.
 *   2. Cor já embutida no próprio SVG (índigo do Mantra), sem precisar
 *      de filtro CSS pra tingir.
 *   3. Só decora elementos marcados com [data-decor-zone] — nunca
 *      varre a página inteira sozinho, pra nunca cobrir formulário,
 *      card ou botão sem querer.
 *
 * Fonte de dado: Supabase, tabela `mandala_decor` (image_url text,
 * decor boolean). Enquanto a tabela estiver vazia (ou não existir
 * ainda), este script não faz nada, sem quebrar nada, sem símbolo
 * nenhum aparecendo. Ver mantra_mandala_decor_migration.sql.
 *
 * Uso: em qualquer página, marcar o(s) elemento(s) que devem servir
 * de "tela de fundo" com data-decor-zone, e incluir este script.
 *   <section data-decor-zone style="position:relative; overflow:hidden;">
 */
(function () {
  'use strict';

  const SUPABASE_URL = window.MANTRA_SUPABASE_URL || 'https://aewcxqzpbipwcdpsjfht.supabase.co';
  const SUPABASE_KEY = window.MANTRA_SUPABASE_KEY || 'sb_publishable_mINpOQLVbi0pilHc9bEtBA_l1a0o6c6';
  const CACHE_KEY = 'mantra_mandala_decor_v1';

  // ── Pool ────────────────────────────────────────────────────
  const poolCache = {};
  async function getPool(tone) {
    const cacheKey = CACHE_KEY + ':' + tone;
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
    try {
      const url = `${SUPABASE_URL}/rest/v1/mandala_decor?select=image_url&decor=eq.true&tone=eq.${tone}`;
      const r = await fetch(url, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
        cache: 'no-store'
      });
      if (!r.ok) throw new Error('tabela mandala_decor ainda não existe ou está vazia');
      const rows = await r.json();
      const pool = (Array.isArray(rows) ? rows : [])
        .map(row => row.image_url)
        .filter(Boolean);
      sessionStorage.setItem(cacheKey, JSON.stringify(pool));
      return pool;
    } catch {
      // Sem tabela/dado ainda, decoração fica desligada, sem quebrar nada.
      return [];
    }
  }

  // ── Utilitários ─────────────────────────────────────────────
  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ── Passagens fractais ───────────────────────────────────────
  // Cada passagem: [raio de colisão px, largura CSS, faixa de opacidade, quantidade base]
  // Bem discreto: decoração de fundo, nunca o assunto da tela.
  const OVERLAP = 1.5;

  const PASSES = [
    [ 110, 'clamp(110px,15vw,200px)', [0.05, 0.08], 2 ],
    [  65, 'clamp(64px,9vw,120px)',   [0.05, 0.07], 4 ],
    [  38, 'clamp(38px,5vw,70px)',    [0.04, 0.06], 6 ],
    [  20, 'clamp(20px,3vw,38px)',    [0.04, 0.06], 9 ],
  ];

  function overlaps(placed, cx, cy, r) {
    for (const p of placed) {
      const dx = cx - p.cx, dy = cy - p.cy;
      if (Math.sqrt(dx * dx + dy * dy) < (r + p.r) * OVERLAP) return true;
    }
    return false;
  }

  function inGuard(cx, cy, r, guardRects, elLeft, elTop) {
    for (const g of guardRects) {
      if ((elLeft + cx) > g.left  - r && (elLeft + cx) < g.right  + r &&
          (elTop  + cy) > g.top   - r && (elTop  + cy) < g.bottom + r) return true;
    }
    return false;
  }

  function runPass(el, pool, placed, passR, passCss, opRange, nBase, guardRects) {
    const rect = el.getBoundingClientRect();
    const W = rect.width  || el.offsetWidth  || window.innerWidth;
    const H = rect.height || el.offsetHeight || 400;
    if (W < 10 || H < 10) return;

    const elLeft = rect.left + window.scrollX;
    const elTop  = rect.top  + window.scrollY;

    const area = W * H;
    const refArea = 960 * 500;
    const n = Math.round(nBase * Math.min(2.2, Math.max(0.4, area / refArea)));
    const imgs = shuffle(pool).slice(0, Math.min(n * 3, pool.length));
    let placedCount = 0;

    for (const src of imgs) {
      if (placedCount >= n) break;
      const MAX = 200;
      for (let t = 0; t < MAX; t++) {
        const cx = rnd(passR, W - passR);
        const cy = rnd(passR, H - passR);
        if (overlaps(placed, cx, cy, passR)) continue;
        if (guardRects.length && inGuard(cx, cy, passR, guardRects, elLeft, elTop)) continue;

        placed.push({ cx, cy, r: passR });
        placedCount++;

        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.dataset.mantraDecor = '1';

        const rot = rnd(-25, 25).toFixed(1);
        const op = (opRange[0] + Math.random() * (opRange[1] - opRange[0])).toFixed(3);

        img.style.cssText = [
          'position:absolute',
          'pointer-events:none',
          'user-select:none',
          'height:auto',
          'z-index:0',
          `width:${passCss}`,
          `opacity:${op}`,
          `left:${((cx / W) * 100).toFixed(2)}%`,
          `top:${((cy / H) * 100).toFixed(2)}%`,
          `transform:translate(-50%,-50%) rotate(${rot}deg)`,
        ].join(';');

        el.appendChild(img);
        break;
      }
    }
  }

  // ── Guard rects, evita cobrir conteúdo real ──────────────────
  function getGuardRects(el) {
    const guards = [];
    el.querySelectorAll(
      'img:not([data-decor]), svg, form, input, textarea, select, button, a, ' +
      '.btn, .quick-card, .day-card, .list-item, .stat, .pillar-card, .yantra-frame, ' +
      '.method-toggle, .toggle-btn, .cat-tab, .tab, .sidebar-nav, .hero, [data-decor-zone]'
    ).forEach(child => {
      const r = child.getBoundingClientRect();
      if (r.width > 40 && r.height > 20) {
        guards.push({
          top:    r.top    + window.scrollY - 14,
          left:   r.left   + window.scrollX - 14,
          bottom: r.bottom + window.scrollY + 14,
          right:  r.right  + window.scrollX + 14,
        });
      }
    });
    return guards;
  }

  // ── Init ────────────────────────────────────────────────────
  async function decorate() {
    const zones = document.querySelectorAll('[data-decor-zone]');
    if (!zones.length) return;

    const zonesByTone = { dark: [], light: [] };
    zones.forEach(el => {
      const dynamic = el.hasAttribute('data-decor-dynamic');
      // zonas "dinâmicas" (ex.: o corpo de um app cujo conteúdo muda de
      // tela pra tela) sempre redecoram; zonas estáticas decoram uma vez só.
      if (!dynamic && el.dataset.decorDone) return;
      const tone = el.dataset.decorZone === 'light' ? 'light' : 'dark';
      zonesByTone[tone].push(el);
    });

    for (const tone of ['dark', 'light']) {
      const els = zonesByTone[tone];
      if (!els.length) continue;
      const pool = await getPool(tone);
      if (!pool.length) continue; // sem mandala cadastrada nesse tom ainda

      await new Promise(r => setTimeout(r, 150));

      requestAnimationFrame(() => {
        els.forEach(el => {
          const dynamic = el.hasAttribute('data-decor-dynamic');
          if (dynamic) {
            // remove as mandalas da decoração anterior antes de recalcular,
            // já que o conteúdo por trás mudou (troca de tela do app).
            el.querySelectorAll(':scope > img[data-mantra-decor]').forEach(img => img.remove());
          } else {
            el.dataset.decorDone = '1';
          }

          const pos = getComputedStyle(el).position;
          if (pos === 'static') el.style.position = 'relative';
          // nunca trava overflow em body/html: isso quebraria a rolagem
          // da página em telas que crescem (ex.: catálogo com muitos itens).
          const isPageLevel = el === document.body || el === document.documentElement;
          if (!isPageLevel && getComputedStyle(el).overflow === 'visible') el.style.overflow = 'hidden';

          const guards = getGuardRects(el);
          const placed = [];
          PASSES.forEach(([r, css, opRange, nBase]) => {
            runPass(el, pool, placed, r, css, opRange, nBase, guards);
          });
        });
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorate);
  } else {
    decorate();
  }

  // reaplica quando o app troca de tela (SPA), se a função showView existir
  if (typeof window.showView === 'function' && !window.__mantraDecorPatched) {
    window.__mantraDecorPatched = true;
    const original = window.showView;
    window.showView = function (...args) {
      const ret = original.apply(this, args);
      setTimeout(decorate, 60);
      return ret;
    };
  }
})();
