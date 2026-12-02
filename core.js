/* Oshxona — core: состояние, API (сервер/демо), навигация, UI-утилиты */
'use strict';

/* ============================== состояние ============================== */
const S = {
  mode: null,            // 'server' | 'demo' | 'supabase'
  token: localStorage.getItem('oshxona.token') || null,
  user: null,
  boot: null,            // {buildings, categories, settings}
  cart: {},              // {userId: {buildingId: {dishId: qty}}}
  menuBuilding: parseInt(localStorage.getItem('oshxona.building') || '0') || null,
};
const SUPABASE_URL = 'https://ejidvemevqtxopwidxjs.supabase.co';
let sb = null;
async function supabaseConfig() {
  if (window.__OSHXONA_CONFIG__ && window.__OSHXONA_CONFIG__.url && window.__OSHXONA_CONFIG__.key) return window.__OSHXONA_CONFIG__;
  try {
    const j = JSON.parse(localStorage.getItem('oshxona.supabase.config') || 'null');
    if (j && j.url && j.key) return j;
  } catch (e) {}
  // Optional deployment config: put config.json next to index.html (never commit the service key).
  // The anon key is public by design; the service-role key must never be used in the browser.
  try {
    const res = await fetch('config.json', { cache: 'no-store' });
    if (res.ok) {
      const j = await res.json();
      if (j && j.url && j.key) return j;
    }
  } catch (e) {}
  return null;
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      if (existing.dataset.loaded === '1') { resolve(); return; }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('SCRIPT_LOAD_FAIL: ' + src)), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => { s.dataset.loaded = '1'; resolve(); };
    s.onerror = () => reject(new Error('SCRIPT_LOAD_FAIL: ' + src));
    document.head.appendChild(s);
  });
}
async function initSupabase() {
  const cfg = await supabaseConfig();
  if (!cfg) return null;
  try { await loadScript('vendor/supabase.min.js?v=1'); } catch (e) { return null; }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
  if (!sb) sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, storageKey: 'oshxona.supabase.session' } });
  return sb;
}

/* ============================== утилиты ============================== */
const $ = (sel, root) => (root || document).querySelector(sel);
const app = () => document.getElementById('app');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const fmtNum = n => Number(n || 0).toLocaleString('ru-RU');
const cur = () => (S.boot && S.boot.settings.currency) || '₽';
const money = n => fmtNum(n) + ' ' + cur();
const pad2 = n => String(n).padStart(2, '0');

/* Разбирает дату сервера/демо. Строки без часового пояса считаем локальными:
   так работают и старый SQLite-сервер, и демо; ISO с Z/смещением переводим в местное время. */
function parseDateValue(iso) {
  if (iso instanceof Date) return isNaN(iso.getTime()) ? null : iso;
  if (!iso) return null;
  const s = String(iso).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (m) {
    if (!m[7]) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return new Date(s.replace(' ', 'T'));
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function localStamp(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' +
    pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}
function dayKey(value) {
  const d = parseDateValue(value);
  if (!d) return String(value || '').slice(0, 10);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function todayKey() { return dayKey(new Date()); }

function fmtTime(iso) {
  const d = parseDateValue(iso);
  if (!d) return '';
  // "27.11, 14:05" в местном времени
  return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function fmtDateLong(iso) {
  const d = parseDateValue(iso);
  if (!d) return '';
  const M = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  return d.getDate() + ' ' + M[d.getMonth()] + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function quickTopUps() {
  const c = cur();
  if (/₽|руб/i.test(c)) return [100, 200, 500];
  if (/сум|so.?m|uzs/i.test(c)) return [10000, 20000, 50000];
  if (/\$|usd|€|eur/i.test(c)) return [5, 10, 20];
  return [100, 200, 500];
}
const initials = name => (name || '?').trim().split(/\s+/).filter(w => w && w !== '·')
  .slice(0, 2).map(w => (w[0] || '').toUpperCase()).join('');
const haptic = ms => { try { navigator.vibrate && navigator.vibrate(ms || 12); } catch (e) {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STATUS = {
  created:  { txt: 'Не оплачен',   pill: 'gray' },
  paid:     { txt: 'Оплачен · на выдаче', pill: 'green' },
  issued:   { txt: 'Выдан',        pill: 'blue' },
  cancelled:{ txt: 'Отменён',      pill: 'red' },
};
const PAY_METHODS = { balance: 'Баланс', card: 'Банковская карта' };

/* иконки (SVG, стиль SF Symbols) */
const IC = {
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5L12 4l8 7.5"/><path d="M6 10v9.5h12V10"/></svg>',
  menuTab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h13l-1.4 8.5a2 2 0 0 1-2 1.5H9.2a2 2 0 0 1-2-1.6L5.5 4.5A1.5 1.5 0 0 0 4 3.2H3"/><circle cx="9.5" cy="20.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="16" cy="20.5" r="1.15" fill="currentColor" stroke="none"/></svg>',
  orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h11l3 3.5v13.5H5z"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4.5"/></svg>',
  profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.2" r="3.7"/><path d="M4.5 20.5c1.4-3.6 4.2-5.3 7.5-5.3s6.1 1.7 7.5 5.3"/></svg>',
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/><path d="M14 13.5v3.2M17 13.5v3M20.5 13.5v7M14 20.5h3.2"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5V5.5a2 2 0 0 1 2-2h2M16.5 3.5h2a2 2 0 0 1 2 2v2M20 16.5v2a2 2 0 0 1-2 2h-2M7.5 20.5h-2a2 2 0 0 1-2-2v-2"/><path d="M4 12h16"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5a2.5 2.5 0 0 1 2.5-2.5h10.5v3"/><rect x="3.5" y="8" width="17" height="12" rx="2.5"/><circle cx="16.5" cy="14" r="1.3" fill="currentColor" stroke="none"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M6.5 14.5h4"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5c1.1-2.9 3.4-4.4 6.2-4.4s5.1 1.5 6.2 4.4"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.5 15.2c2.2.2 3.9 1.4 4.8 3.6"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3.5"/></svg>',
  dish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M7.5 8.2c0-1 .8-1 .8-2s-.8-1-.8-2M12 8.2c0-1 .8-1 .8-2s-.8-1-.8-2M16.5 8.2c0-1 .8-1 .8-2s-.8-1-.8-2"/></svg>',
  building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V5.5A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.5V21"/><path d="M3 21h18M9 8h2M13 8h2M9 12h2M13 12h2M10.5 21v-4h3v4"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M9 8l-4 4 4 4M5 12h11"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.2 5.2l1.9 1.9M16.9 16.9l1.9 1.9M18.8 5.2l-1.9 1.9M7.1 16.9l-1.9 1.9"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5a2 2 0 0 1 2-2h1.6l1.3-2h6.2l1.3 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/></svg>',
  emptyCart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h13l-1.4 8.5a2 2 0 0 1-2 1.5H9.2a2 2 0 0 1-2-1.6L5.5 4.5A1.5 1.5 0 0 0 4 3.2H3"/><circle cx="9.5" cy="20.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="16" cy="20.5" r="1.15" fill="currentColor" stroke="none"/></svg>',
  emptyOrders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
  warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.2M12 17.2v.1"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M6.5 7l1 12.2A1.8 1.8 0 0 0 9.3 21h5.4a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/><path d="M10 11v6M14 11v6"/></svg>',
  install: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5"/><path d="M4.5 20h15"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l7 2.5v5.5c0 4.6-3 7.6-7 9.5-4-1.9-7-4.9-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>',
};
const LOGO = '<svg class="logo" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F84FF"/><stop offset="1" stop-color="#0A54C8"/></linearGradient></defs><rect width="100" height="100" rx="24" fill="url(#lg)"/><text x="50" y="72" text-anchor="middle" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="62" font-weight="700" fill="#fff">O</text></svg>';

/* ============================== тосты, шторки ============================== */
function toast(text, ms) {
  const root = document.getElementById('overlay-root');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  root.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, ms || 2100);
}

function sheet(html, opts) {
  const root = document.getElementById('overlay-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  const sh = document.createElement('div');
  sh.className = 'sheet';
  sh.innerHTML = '<div class="grabber"></div><div class="sheet-body">' + html + '</div>';
  root.appendChild(backdrop); root.appendChild(sh);
  const close = (cb) => {
    sh.classList.add('out');
    backdrop.style.animation = 'fadeOut .2s forwards';
    setTimeout(() => { backdrop.remove(); sh.remove(); cb && cb(); }, 240);
  };
  backdrop.onclick = () => close(opts && opts.onDismiss);
  if (!(opts && opts.noGrabberClose)) return { el: sh, close };
  return { el: sh, close };
}

function actionSheet(buttons) {
  // buttons: [{txt, red, onClick}]
  const root = document.getElementById('overlay-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  const wrap = document.createElement('div');
  wrap.className = 'action-sheet';
  const g = document.createElement('div');
  g.className = 'action-group';
  buttons.forEach(b => {
    const btn = document.createElement('button');
    if (b.red) btn.className = 'red';
    btn.textContent = b.txt;
    btn.onclick = () => { cleanup(); b.onClick && b.onClick(); };
    g.appendChild(btn);
  });
  const cancel = document.createElement('div');
  cancel.className = 'action-cancel';
  cancel.textContent = 'Отмена';
  cancel.onclick = cleanup;
  wrap.appendChild(g); wrap.appendChild(cancel);
  root.appendChild(backdrop); root.appendChild(wrap);
  backdrop.onclick = cleanup;
  function cleanup() { backdrop.remove(); wrap.remove(); }
}

function confirmAction(title, message, okTxt, onOk, danger) {
  const { close } = sheet(
    '<div class="sheet-title">' + esc(title) + '</div>' +
    (message ? '<div style="font-size:15px;color:var(--txt2);padding-bottom:16px;line-height:1.4">' + esc(message) + '</div>' : '') +
    '<button class="btn ' + (danger ? 'red' : '') + '" id="cf-ok">' + esc(okTxt) + '</button>' +
    '<div style="height:10px"></div>' +
    '<button class="btn gray" id="cf-no">Отмена</button>'
  );
  $('.sheet-body #cf-ok').onclick = () => { close(); onOk(); };
  $('.sheet-body #cf-no').onclick = () => close();
}

/* ============================== навигация ============================== */
const Nav = {
  stack: [],
  onPop: null,
  current() { return this.stack[this.stack.length - 1]; },
  push(view) {
    const prev = this.current();
    if (prev && prev.willPause) prev.willPause();
    const scr = view.render();
    scr.classList.add('push');
    app().appendChild(scr);
    this.stack.push(view);
  },
  pop() {
    const view = this.stack.pop();
    if (!view) return;
    if (view.willPause) view.willPause();
    if (view.destroy) view.destroy();
    const scr = view.el;
    scr.classList.remove('push');
    scr.classList.add('pop-out');
    setTimeout(() => scr.remove(), 270);
    const prev = this.current();
    if (prev && prev.willResume) prev.willResume();
  },
  popToRoot() {
    while (this.stack.length > 1) this.pop();
  },
  reset(views) {
    app().innerHTML = '';
    this.stack = [];
    views.forEach(v => {
      const scr = v.render();
      app().appendChild(scr);
      this.stack.push(v);
    });
  },
};

/* корневой шелл с таб-баром */
let activeTab = 0;
function renderShell(tabs, tabIndex) {
  // tabs: [{key, title, icon, render(view)}]
  activeTab = tabIndex;
  const view = {
    isRoot: true,
    el: null,
    tabs, tab: tabIndex,
    render() {
      const scr = document.createElement('div');
      scr.className = 'screen fade';
      scr.innerHTML = '<div class="content-holder" style="position:absolute;inset:0"></div>' + tabBarHtml(tabs, tabIndex);
      this.el = scr;
      const holder = $('.content-holder', scr);
      const v = this.tabs[tabIndex].make();
      const vs = v.render();
      vs.classList.add('fade');
      holder.appendChild(vs);
      holder._view = v;
      scr._bindTabs = () => {
        $$('.tab', scr).forEach((t, i) => {
          t.onclick = () => {
            if (i === this.tab) return;
            switchTab(i);
          };
        });
      };
      scr._bindTabs();
      return scr;
    },
    destroy() { const v = $('.content-holder', this.el)._view; v && v.destroy && v.destroy(); },
    refreshBadge() {
      const n = cartCount();
      const cartTab = $('.tab[data-key="cart"]', this.el);
      if (!cartTab) return;
      let b = $('.badge', cartTab);
      if (n > 0) {
        if (!b) { b = document.createElement('div'); b.className = 'badge'; cartTab.appendChild(b); }
        b.textContent = n;
      } else if (b) b.remove();
    },
  };
  function switchTab(i) {
    const old = $('.content-holder', view.el)._view;
    old && old.destroy && old.destroy();
    activeTab = i;
    view.tab = i;
    $$('.tab', view.el).forEach((t, k) => t.classList.toggle('active', k === i));
    const holder = $('.content-holder', view.el);
    holder.innerHTML = '';
    const v = view.tabs[i].make();
    const vs = v.render();
    vs.classList.add('fade');
    holder.appendChild(vs);
    holder._view = v;
    view.refreshBadge && view.refreshBadge();
  }
  view.goTab = switchTab;
  return view;
}
function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

function tabBarHtml(tabs, active) {
  return '<div class="tabbar">' + tabs.map((t, i) =>
    '<button class="tab' + (i === active ? ' active' : '') + '" data-key="' + t.key + '">' +
    (t.icon || IC[t.key]) +
    (t.key === 'cart' ? '<div class="badge" style="display:' + (cartCount() ? 'flex' : 'none') + '">' + cartCount() + '</div>' : '') +
    '<span>' + t.title + '</span></button>'
  ).join('') + '</div>';
}

/* ============================== корзина ============================== */
function cartStore() {
  const uid = S.user ? S.user.id : 'guest';
  if (!S.cart[uid]) S.cart[uid] = {};
  return S.cart[uid];
}
function cartFor(buildingId) {
  const st = cartStore();
  if (!st[buildingId]) st[buildingId] = { items: {} };
  return st[buildingId];
}
function cartCount(buildingId) {
  const st = cartStore();
  let n = 0;
  Object.keys(st).forEach(b => {
    if (buildingId && Number(b) !== Number(buildingId)) return;
    Object.values(st[b].items).forEach(q => { n += q; });
  });
  return n;
}
function cartTotal(buildingId, menu) {
  const c = cartFor(buildingId);
  let sum = 0;
  Object.entries(c.items).forEach(([id, q]) => {
    const d = (menu || []).find(x => x.id === Number(id));
    if (d) sum += d.price * q;
  });
  return sum;
}
function saveCart() {
  if (S.user) localStorage.setItem('oshxona.cart', JSON.stringify(S.cart));
  Nav.current() && Nav.current().refreshBadge && Nav.current().refreshBadge();
}
(function loadCart() {
  try { S.cart = JSON.parse(localStorage.getItem('oshxona.cart') || '{}'); } catch (e) { S.cart = {}; }
})();

/* ============================== картинки ============================== */
const CAT_EMOJI = {
  'горячее': '🍛', 'супы': '🥣', 'салаты': '🥗', 'напитки': '🥤',
  'выпечка': '🥐', 'десерты': '🍰', 'гарниры': '🍚',
};
function catEmoji(catName) {
  return CAT_EMOJI[(catName || '').toLowerCase()] || '🍽️';
}
function placeholderImg(catName) {
  const e = catEmoji(catName);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
    '<rect width="120" height="120" rx="0" fill="#EDEDF2"/>' +
    '<text x="60" y="76" text-anchor="middle" font-size="52">' + e + '</text></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function dishImg(dish) {
  if (dish.image) return dish.image;
  const cat = (S.boot.categories || []).find(c => c.id === dish.category_id);
  return placeholderImg(cat ? cat.name : '');
}
function imgHtml(dish, cls) {
  return '<img class="' + (cls || 'ph') + '" src="' + dishImg(dish) + '" alt="" loading="lazy">';
}

/* сжатие выбранного файла -> dataURL jpeg */
function fileToDataURL(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('READ_FAIL'));
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width: w, height: h } = img;
        const m = maxSide || 720;
        if (w > m || h > m) { const k = m / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL('image/jpeg', quality || 0.82));
      };
      img.onerror = () => reject(new Error('IMG_FAIL'));
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* ============================== QR ============================== */
async function drawQR(canvas, text, px) {
  if (!window.qrcode) {
    try { await loadScript('vendor/qrcode.min.js?v=3'); } catch (e) { return; }
  }
  if (!window.qrcode) return;
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2;
  const total = n + quiet * 2;
  const cell = Math.max(2, Math.floor(px * (window.devicePixelRatio || 1) / total));
  const size = cell * total;
  canvas.width = size; canvas.height = size;
  canvas.style.width = (px) + 'px'; canvas.style.height = (px) + 'px';
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
}
function orderQRText(order) {
  return JSON.stringify({ t: 'oshxona', c: order.code, s: order.sig });
}

/* ============================== установка приложения (PWA) ============================== */
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  document.dispatchEvent(new CustomEvent('oshxona.installable'));
});
window.addEventListener('appinstalled', () => { installEvt = null; });
const isStandalone = () =>
  (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
  window.navigator.standalone === true;
const canInstall = () => !!installEvt;
async function promptInstall() {
  if (!installEvt) return false;
  const evt = installEvt;
  installEvt = null;
  try {
    evt.prompt();
    const r = await evt.userChoice;
    return r && r.outcome === 'accepted';
  } catch (e) {
    return false;  // например, вызов без жеста пользователя — покажем подсказку
  }
}
/* https-адрес этого же сервера: порт на 1 больше http-порта */
function httpsOrigin() {
  try {
    const u = new URL(location.origin);
    if (u.protocol === 'https:') return location.origin;
    if (u.protocol === 'http:' && /^\d+$/.test(u.port)) {
      u.protocol = 'https:';
      u.port = String(Number(u.port) + 1);
      return u.origin;
    }
  } catch (e) {}
  return null;
}

/* ============================== API: сервер ============================== */
async function apiFetch(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: Object.assign(
        S.token ? { 'Authorization': 'Bearer ' + S.token } : {},
        body ? { 'Content-Type': 'application/json' } : {}
      ),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw { error: 'NETWORK', message: 'Нет соединения с сервером' };
  }
  let j;
  try { j = await res.json(); } catch (e) { throw { error: 'BAD_RESPONSE', message: 'Некорректный ответ сервера' }; }
  if (!j.ok) throw j;
  return j.data;
}

/* ============================== API: демо-режим (localStorage) ============================== */
const DEMO_KEY = 'oshxona.demo.v2';
function migrateDemo(dbj) {
  if (dbj.meta && dbj.meta.demoVersion >= 3) return dbj;
  // До v3 демо писало время в UTC без суффикса. Один раз переводим старые записи в местное время.
  const shift = s => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) return s;
    const raw = s.replace(' ', 'T');
    const d = /(Z|[+-]\d{2}:?\d{2})$/.test(raw) ? new Date(raw) : new Date(raw + 'Z');
    return isNaN(d.getTime()) ? s : localStamp(d);
  };
  (dbj.users || []).forEach(u => { u.created_at = shift(u.created_at); });
  (dbj.dishes || []).forEach(d => { d.created_at = shift(d.created_at); });
  (dbj.images || []).forEach(i => { i.created_at = shift(i.created_at); });
  (dbj.orders || []).forEach(o => {
    o.created_at = shift(o.created_at);
    o.paid_at = shift(o.paid_at);
    o.issued_at = shift(o.issued_at);
  });
  // Старый демо-сид был в сумах; по ТЗ — рубли. Пересчитываем суммы один раз.
  if (dbj.settings && dbj.settings.currency === 'сум') {
    const conv = n => Math.max(0, Math.round(Number(n || 0) / 100));
    dbj.settings.currency = '₽';
    (dbj.users || []).forEach(u => { u.balance = conv(u.balance); });
    (dbj.dishes || []).forEach(d => { d.price = conv(d.price); });
    (dbj.orders || []).forEach(o => {
      o.total = conv(o.total);
      (o.items || []).forEach(i => { i.price = conv(i.price); });
    });
  }
  dbj.meta = Object.assign({}, dbj.meta, { demoVersion: 3, localTimes: true });
  return dbj;
}
function demoDb() {
  let dbj = null;
  try { dbj = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch (e) { dbj = null; }
  if (!dbj) dbj = demoSeed();
  else if (!dbj.meta || dbj.meta.demoVersion < 3) { migrateDemo(dbj); demoSave(dbj); }
  return dbj;
}
function demoSave(dbj) { localStorage.setItem(DEMO_KEY, JSON.stringify(dbj)); }
function demoHash(s) {
  // простая синхронная подпись для демо-режима (не для продакшена)
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
function demoSeed() {
  const t = localStamp();
  const dbj = {
    meta: { demoVersion: 3, localTimes: true },
    seq: { user: 5, dish: 33, order: 1, receipt: 0, img: 1 },
    settings: { app_name: 'Oshxona', currency: '₽' },
    buildings: [
      { id: 1, name: 'Пролетарский 3', address: 'ул. Пролетарский, 3', active: 1 },
      { id: 2, name: 'Мелик-Карамова 64', address: 'ул. Мелик-Карамова, 64', active: 1 },
    ],
    categories: [
      { id: 1, name: 'Горячее', sort: 10 }, { id: 2, name: 'Супы', sort: 20 },
      { id: 3, name: 'Салаты', sort: 30 }, { id: 4, name: 'Напитки', sort: 40 },
      { id: 5, name: 'Выпечка', sort: 50 }, { id: 6, name: 'Десерты', sort: 60 },
    ],
    images: [],
    users: [],
    dishes: [],
    orders: [],
    sessions: {},
  };
  const mk = (login, pwd, name, role, bid, balance) => dbj.users.push({
    id: dbj.seq.user++, login, pass: demoHash(pwd), name, role,
    building_id: bid || null, balance: balance || 0, blocked: 0, created_at: t,
  });
  mk('admin', 'admin123', 'Администратор', 'admin', null, 0);
  mk('kassa1', 'kassa123', 'Касса · Пролетарский 3', 'cashier', 1, 0);
  mk('kassa2', 'kassa123', 'Касса · Мелик-Карамова 64', 'cashier', 2, 0);
  mk('student', 'student123', 'Азиз Каримов', 'student', 1, 500);
  const menu = [
    ['Ош (плов)', 'Классический узбекский плов с говядиной', 180, 1],
    ['Лагман', 'Домашняя тянутая лапша с мясом и овощами', 160, 1],
    ['Манты (3 шт)', 'На пару, с говядиной и луком', 120, 1],
    ['Шашлык куриный', 'Подаётся с луком и лавашом', 200, 1],
    ['Шурпа', 'Наваристый суп с говядиной и овощами', 130, 2],
    ['Мастава', 'Рисовый суп на говяжьем бульоне', 120, 2],
    ['Ачичук', 'Томатный салат с луком и базиликом', 70, 3],
    ['Салат «Ташкент»', 'Зелёная редька, говядина, хрустящий лук', 140, 3],
    ['Чай зелёный (пиала)', '', 30, 4],
    ['Чай чёрный (пиала)', '', 30, 4],
    ['Кофе 3-в-1', '', 50, 4],
    ['Морс ягодный', '', 60, 4],
    ['Самса с говядиной', 'Из тандыра', 100, 5],
    ['Патир', 'Слоёная лепёшка', 50, 5],
    ['Чак-чак', '', 70, 6],
    ['Шоколадное печенье', '', 60, 6],
  ];
  dbj.buildings.forEach(b => {
    menu.forEach(([name, desc, price, cat]) => {
      dbj.dishes.push({
        id: dbj.seq.dish++, name, description: desc, price, category_id: cat,
        building_id: b.id, image_id: null, available: 1, created_at: t,
      });
    });
  });
  demoSave(dbj);
  return dbj;
}
function demoErr(code, message, status) { throw { error: code, message, demo: true }; }
function demoNow() { return localStamp(); }
function demoUser(u) {
  return { id: u.id, login: u.login, name: u.name, role: u.role, building_id: u.building_id, balance: u.balance, blocked: !!u.blocked };
}
function demoDishImg(dbj, dish) {
  if (dish.image_id != null) {
    const im = dbj.images.find(i => i.id === dish.image_id);
    if (im) return im.data;
  }
  return null;
}
function demoOrderPublic(dbj, o, withItems) {
  const b = dbj.buildings.find(x => x.id === o.building_id);
  const s = dbj.users.find(x => x.id === o.student_id);
  const out = {
    id: o.id, code: o.code, sig: o.sig, status: o.status, total: o.total,
    pay_method: o.pay_method, receipt_no: o.receipt_no,
    building_id: o.building_id, building_name: b ? b.name : '',
    student_id: o.student_id, student_name: s ? s.name : '',
    created_at: o.created_at, paid_at: o.paid_at, issued_at: o.issued_at,
  };
  if (withItems !== false) {
    out.items = o.items.map(i => ({
      name: i.name, price: i.price, qty: i.qty,
      image: i.image_id != null ? (dbj.images.find(x => x.id === i.image_id) || {}).data || null : null,
    }));
  }
  return out;
}

const Local = {
  async req(method, path, body) {
    const dbj = demoDb();
    const p0 = path.split('?')[0]; // путь без query-строки
    const parts = path.split('/').filter(Boolean);
    await sleep(120); // имитация сети
    // --- health/bootstrap
    if (p0 === '/api/health') return { mode: 'demo' };
    if (path === '/api/bootstrap') return {
      buildings: dbj.buildings.map(b => ({ id: b.id, name: b.name, address: b.address, active: !!b.active })),
      categories: dbj.categories.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).map(c => ({ id: c.id, name: c.name })),
      settings: { app_name: dbj.settings.app_name, currency: dbj.settings.currency },
    };
    // --- auth
    if (path === '/api/login' && method === 'POST') {
      const u = dbj.users.find(x => x.login.toLowerCase() === String(body.login).toLowerCase());
      if (!u || u.pass !== demoHash(String(body.password))) demoErr('BAD_CREDENTIALS', 'Неверный логин или пароль', 401);
      if (u.blocked) demoErr('BLOCKED', 'Аккаунт заблокирован', 403);
      const token = 'demo-' + Math.random().toString(36).slice(2, 12);
      dbj.sessions[token] = u.id; demoSave(dbj);
      return { token, user: demoUser(u) };
    }
    if (path === '/api/register' && method === 'POST') {
      const name = String(body.name || '').trim();
      const login = String(body.login || '').trim().toLowerCase();
      const pwd = String(body.password || '');
      if (name.length < 2) demoErr('BAD_NAME', 'Укажите имя');
      if (!/^[a-z0-9_.]{3,24}$/.test(login)) demoErr('BAD_LOGIN', 'Логин: 3–24 символа, латиница/цифры');
      if (pwd.length < 6) demoErr('BAD_PASSWORD', 'Пароль минимум 6 символов');
      if (dbj.users.some(x => x.login.toLowerCase() === login)) demoErr('LOGIN_TAKEN', 'Такой логин уже занят');
      const u = {
        id: dbj.seq.user++, login, pass: demoHash(pwd), name, role: 'student',
        building_id: Number(body.building_id) || null, balance: 0, blocked: 0, created_at: demoNow(),
      };
      dbj.users.push(u);
      const token = 'demo-' + Math.random().toString(36).slice(2, 12);
      dbj.sessions[token] = u.id; demoSave(dbj);
      return { token, user: demoUser(u) };
    }
    // --- image
    if (path === '/api/images' && method === 'POST') {
      this._adminOnly(dbj);
      const id = dbj.seq.img++;
      dbj.images.push({ id, data: String(body.data || ''), created_at: demoNow() });
      demoSave(dbj);
      return { id };
    }
    // --- menu
    if (p0 === '/api/menu') {
      const bid = Number(new URLSearchParams(path.split('?')[1] || '').get('building_id'));
      return {
        dishes: dbj.dishes.filter(d => d.building_id === bid).map(d => ({
          id: d.id, name: d.name, description: d.description, price: d.price,
          category_id: d.category_id, building_id: d.building_id, image_id: d.image_id,
          image: demoDishImg(dbj, d), available: !!d.available,
        })),
      };
    }
    // --- orders create
    if (path === '/api/orders' && method === 'POST') {
      const u = this._student(dbj);
      const bid = Number(body.building_id);
      const items = body.items || [];
      if (!items.length) demoErr('BAD_ITEMS', 'Корзина пуста');
      let total = 0;
      const its = items.map(it => {
        const d = dbj.dishes.find(x => x.id === Number(it.dish_id) && x.building_id === bid && x.available);
        if (!d) demoErr('BAD_ITEMS', 'Блюдо недоступно');
        const q = Math.max(1, Math.min(20, Number(it.qty) || 1));
        total += d.price * q;
        return { dish_id: d.id, name: d.name, price: d.price, qty: q, image_id: d.image_id };
      });
      const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
      const o = {
        id: dbj.seq.order++, code, sig: demoHash('oshxona:' + code + 'demo').slice(0, 20),
        student_id: u.id, building_id: bid, status: 'created', total,
        pay_method: null, receipt_no: null, cashier_id: null,
        created_at: demoNow(), paid_at: null, issued_at: null, items: its,
      };
      dbj.orders.unshift(o); demoSave(dbj);
      return { order: demoOrderPublic(dbj, o) };
    }
    // --- redeem
    if (path === '/api/orders/redeem' && method === 'POST') {
      this._staff(dbj);
      const code = String(body.code || '').toUpperCase().trim();
      const o = dbj.orders.find(x => x.code === code);
      if (!o) demoErr('ORDER_NOT_FOUND', 'Заказ не найден', 404);
      if (body.sig && body.sig !== o.sig) demoErr('BAD_SIG', 'Код заказа недействителен', 403);
      return { order: demoOrderPublic(dbj, o), unpaid: o.status === 'created' };
    }
    // --- orders list
    if (p0 === '/api/orders' && method === 'GET') {
      const u = this._user(dbj);
      let list = dbj.orders.slice().sort((a, b) => b.id - a.id);
      if (u.role === 'student') list = list.filter(o => o.student_id === u.id);
      if (new URLSearchParams(path.split('?')[1] || '').get('status')) {
        const st = new URLSearchParams(path.split('?')[1] || '').get('status');
        list = list.filter(o => o.status === st);
      }
      return { orders: list.slice(0, 100).map(o => demoOrderPublic(dbj, o)) };
    }
    // --- order detail / pay / issue / cancel
    const om = path.match(/^\/api\/orders\/(\d+)(\/(pay|issue|cancel))?$/);
    if (om) {
      const o = dbj.orders.find(x => x.id === Number(om[1]));
      if (!o) demoErr('ORDER_NOT_FOUND', 'Заказ не найден', 404);
      if (om[3] === 'pay' && method === 'POST') {
        const u = this._student(dbj);
        if (o.status !== 'created') demoErr('ALREADY_PAID', 'Заказ уже оплачен или отменён', 409);
        if (body.method === 'balance') {
          if (u.balance < o.total) demoErr('NO_MONEY', 'Недостаточно средств на балансе', 402);
          u.balance -= o.total;
        } else if (body.method !== 'card') demoErr('BAD_METHOD', 'Выберите способ оплаты');
        dbj.seq.receipt++;
        o.status = 'paid';
        o.pay_method = body.method;
        o.paid_at = demoNow();
        o.receipt_no = demoNow().slice(2, 10).replace(/-/g, '') + '-' + String(dbj.seq.receipt).padStart(6, '0');
        demoSave(dbj);
        const out = { order: demoOrderPublic(dbj, o), balance: u.balance };
        return out;
      }
      if (om[3] === 'issue' && method === 'POST') {
        this._staff(dbj);
        if (o.status !== 'paid') demoErr('NOT_PAID', 'Заказ не оплачен', 409);
        o.status = 'issued'; o.issued_at = demoNow();
        demoSave(dbj);
        return { order: demoOrderPublic(dbj, o) };
      }
      if (om[3] === 'cancel' && method === 'POST') {
        const u = this._student(dbj);
        if (o.student_id !== u.id) demoErr('ORDER_NOT_FOUND', 'Заказ не найден', 404);
        if (o.status !== 'created') demoErr('CANT_CANCEL', 'Отменить можно только неоплаченный заказ', 409);
        o.status = 'cancelled'; demoSave(dbj);
        return { order: demoOrderPublic(dbj, o) };
      }
      if (!om[3] && method === 'GET') {
        const u = this._user(dbj);
        if (u.role === 'student' && o.student_id !== u.id) demoErr('ORDER_NOT_FOUND', 'Заказ не найден', 404);
        return { order: demoOrderPublic(dbj, o) };
      }
    }
    // --- students search
    if (path.startsWith('/api/students')) {
      this._staff(dbj);
      const q = (new URLSearchParams(path.split('?')[1] || '').get('query') || '').toLowerCase();
      return {
        students: dbj.users.filter(u => u.role === 'student' &&
          (!q || u.name.toLowerCase().includes(q) || u.login.toLowerCase().includes(q)))
          .slice(0, 20).map(demoUser),
      };
    }
    // --- balance
    const bm = path.match(/^\/api\/users\/(\d+)\/balance$/);
    if (bm && method === 'POST') {
      const staff = this._staff(dbj);
      const u = dbj.users.find(x => x.id === Number(bm[1]) && x.role === 'student');
      if (!u) demoErr('NOT_FOUND', 'Студент не найден', 404);
      const d = Number(body.delta) || 0;
      if (!d) demoErr('BAD_DELTA', 'Некорректная сумма');
      if (d < 0 && staff.role !== 'admin') demoErr('FORBIDDEN', 'Снимать баланс может только админ', 403);
      if (u.balance + d < 0) demoErr('BAD_DELTA', 'Баланс не может быть отрицательным');
      u.balance += d; demoSave(dbj);
      return { user: demoUser(u) };
    }
    // --- admin: dishes
    if (path === '/api/dishes' && method === 'POST') {
      this._adminOnly(dbj);
      const f = this._dishFields(body, dbj);
      const d = Object.assign({ id: dbj.seq.dish++, image_id: null, available: 1, created_at: demoNow() }, f);
      dbj.dishes.push(d); demoSave(dbj);
      return { dish: this._dishPublic(dbj, d) };
    }
    const dm = path.match(/^\/api\/dishes\/(\d+)$/);
    if (dm) {
      this._adminOnly(dbj);
      const d = dbj.dishes.find(x => x.id === Number(dm[1]));
      if (!d) demoErr('NOT_FOUND', 'Блюдо не найдено', 404);
      if (method === 'PUT') { Object.assign(d, this._dishFields(body, dbj, d)); demoSave(dbj); }
      if (method === 'DELETE') { dbj.dishes = dbj.dishes.filter(x => x.id !== d.id); demoSave(dbj); return {}; }
      return { dish: this._dishPublic(dbj, d) };
    }
    // --- admin: buildings
    if (path === '/api/buildings' && method === 'POST') {
      this._adminOnly(dbj);
      const name = String(body.name || '').trim();
      if (name.length < 2) demoErr('BAD_NAME', 'Укажите название корпуса');
      const b = { id: Date.now(), name, address: String(body.address || ''), active: 1 };
      dbj.buildings.push(b); demoSave(dbj);
      return { building: { id: b.id, name: b.name, address: b.address, active: true } };
    }
    const bdm = path.match(/^\/api\/buildings\/(\d+)$/);
    if (bdm) {
      this._adminOnly(dbj);
      const bid = Number(bdm[1]);
      const b = dbj.buildings.find(x => x.id === bid);
      if (!b) demoErr('NOT_FOUND', 'Корпус не найден', 404);
      if (method === 'DELETE') {
        if (dbj.dishes.some(x => x.building_id === bid) ||
            dbj.orders.some(x => x.building_id === bid) ||
            dbj.users.some(x => x.building_id === bid))
          demoErr('BLD_IN_USE', 'Сначала перенесите или удалите блюда, заказы и пользователей этого корпуса', 409);
        dbj.buildings = dbj.buildings.filter(x => x.id !== bid);
        demoSave(dbj);
        return {};
      }
      if (method === 'PUT') {
        b.name = String(body.name || b.name).trim() || b.name;
        b.address = String(body.address != null ? body.address : b.address);
        b.active = body.active === false ? 0 : 1;
        demoSave(dbj);
        return { building: { id: b.id, name: b.name, address: b.address, active: !!b.active } };
      }
    }
    // --- admin: categories
    if (path === '/api/categories' && method === 'POST') {
      this._adminOnly(dbj);
      const name = String(body.name || '').trim();
      if (name.length < 2) demoErr('BAD_NAME', 'Укажите название категории');
      const c = { id: Date.now(), name, sort: 100 };
      dbj.categories.push(c); demoSave(dbj);
      return { category: { id: c.id, name: c.name } };
    }
    const cm = path.match(/^\/api\/categories\/(\d+)$/);
    if (cm) {
      this._adminOnly(dbj);
      const c = dbj.categories.find(x => x.id === Number(cm[1]));
      if (!c) demoErr('NOT_FOUND', 'Категория не найдена', 404);
      if (method === 'PUT') {
        c.name = String(body.name || c.name).trim() || c.name;
        demoSave(dbj);
        return { category: { id: c.id, name: c.name } };
      }
      if (method === 'DELETE') {
        const used = dbj.dishes.filter(d => d.category_id === c.id).length;
        if (used) demoErr('CAT_IN_USE', 'Сначала удалите или перенесите блюда этой категории (' + used + ')');
        dbj.categories = dbj.categories.filter(x => x.id !== c.id);
        demoSave(dbj);
        return {};
      }
    }
    // --- admin: users
    if (p0 === '/api/users' && method === 'GET') {
      this._adminOnly(dbj);
      const p = new URLSearchParams(path.split('?')[1] || '');
      const q = (p.get('query') || '').toLowerCase();
      const role = p.get('role');
      return {
        users: dbj.users.filter(u => (!role || u.role === role) &&
          (!q || u.name.toLowerCase().includes(q) || u.login.toLowerCase().includes(q)))
          .map(demoUser),
      };
    }
    if (path === '/api/users' && method === 'POST') {
      this._adminOnly(dbj);
      const login = String(body.login || '').trim().toLowerCase();
      if (!/^[a-z0-9_.]{3,24}$/.test(login)) demoErr('BAD_LOGIN', 'Логин: 3–24 символа, латиница/цифры');
      if (String(body.password || '').length < 6) demoErr('BAD_PASSWORD', 'Пароль минимум 6 символов');
      if (dbj.users.some(x => x.login.toLowerCase() === login)) demoErr('LOGIN_TAKEN', 'Такой логин уже занят');
      const u = {
        id: dbj.seq.user++, login, pass: demoHash(String(body.password)),
        name: String(body.name || '').trim(), role: body.role,
        building_id: body.building_id ? Number(body.building_id) : null,
        balance: Number(body.balance) || 0, blocked: 0, created_at: demoNow(),
      };
      dbj.users.push(u); demoSave(dbj);
      return { user: demoUser(u) };
    }
    const um = path.match(/^\/api\/users\/(\d+)$/);
    if (um) {
      const me = this._adminOnly(dbj);
      const uid = Number(um[1]);
      const u = dbj.users.find(x => x.id === uid);
      if (!u) demoErr('NOT_FOUND', 'Пользователь не найден', 404);
      if (method === 'PUT') {
        if (body.name != null) u.name = String(body.name).trim() || u.name;
        if (body.building_id !== undefined) u.building_id = body.building_id ? Number(body.building_id) : null;
        if (body.blocked !== undefined) u.blocked = body.blocked ? 1 : 0;
        if (body.password) u.pass = demoHash(String(body.password));
        demoSave(dbj);
        return { user: demoUser(u) };
      }
      if (method === 'DELETE') {
        if (uid === me.id) demoErr('CANT_DELETE_SELF', 'Нельзя удалить свой аккаунт');
        if (u.role === 'admin' && dbj.users.filter(x => x.role === 'admin').length <= 1)
          demoErr('LAST_ADMIN', 'Нельзя удалить последнего администратора');
        Object.keys(dbj.sessions).forEach(tk => { if (dbj.sessions[tk] === uid) delete dbj.sessions[tk]; });
        dbj.users = dbj.users.filter(x => x.id !== uid);
        demoSave(dbj);
        return {};
      }
    }
    // --- stats
    if (path === '/api/stats' && method === 'GET') {
      this._adminOnly(dbj);
      const today = todayKey();
      const paid = dbj.orders.filter(o => ['paid', 'issued'].includes(o.status) &&
        dayKey(o.paid_at || o.created_at) === today);
      const week = [];
      for (let i = 6; i >= 0; i--) {
        const day = dayKey(new Date(Date.now() - i * 86400000));
        const dd = dbj.orders.filter(o => ['paid', 'issued'].includes(o.status) &&
          dayKey(o.paid_at || o.created_at) === day);
        week.push({ date: day, orders: dd.length, revenue: dd.reduce((s, o) => s + o.total, 0) });
      }
      return {
        today: {
          orders: paid.length,
          revenue: paid.reduce((s, o) => s + o.total, 0),
          issued: dbj.orders.filter(o => o.status === 'issued' && dayKey(o.issued_at) === today).length,
          students: dbj.users.filter(u => u.role === 'student').length,
        },
        week,
      };
    }
    // --- settings
    if (path === '/api/settings' && method === 'GET') {
      this._adminOnly(dbj);
      return { settings: Object.assign({}, dbj.settings) };
    }
    if (path === '/api/settings' && method === 'PUT') {
      this._adminOnly(dbj);
      if (body.app_name && body.app_name.length >= 2) dbj.settings.app_name = String(body.app_name);
      if (body.currency && body.currency.length >= 1) dbj.settings.currency = String(body.currency);
      demoSave(dbj);
      return { settings: Object.assign({}, dbj.settings) };
    }
    if (path === '/api/me') { return { user: demoUser(this._user(dbj)) }; }
    if (path === '/api/logout') {
      delete dbj.sessions[S.token]; demoSave(dbj); return {};
    }
    demoErr('NOT_FOUND', 'Функция недоступна в демо-режиме', 404);
  },
  _user(dbj) {
    const uid = dbj.sessions[S.token];
    const u = uid && dbj.users.find(x => x.id === uid);
    if (!u || u.blocked) demoErr('UNAUTHORIZED', 'Требуется вход', 401);
    return u;
  },
  _student(dbj) { const u = this._user(dbj); if (u.role !== 'student') demoErr('FORBIDDEN', 'Недостаточно прав', 403); return u; },
  _staff(dbj) { const u = this._user(dbj); if (!['cashier', 'admin'].includes(u.role)) demoErr('FORBIDDEN', 'Недостаточно прав', 403); return u; },
  _adminOnly(dbj) { const u = this._user(dbj); if (u.role !== 'admin') demoErr('FORBIDDEN', 'Недостаточно прав', 403); return u; },
  _dishFields(body, dbj, existing) {
    const name = String(body.name || '').trim();
    if (name.length < 2) demoErr('BAD_NAME', 'Укажите название блюда');
    const price = Number(body.price);
    if (!price || price <= 0) demoErr('BAD_PRICE', 'Некорректная цена');
    if (!dbj.categories.some(c => c.id === Number(body.category_id))) demoErr('BAD_CATEGORY', 'Выберите категорию');
    if (!dbj.buildings.some(b => b.id === Number(body.building_id))) demoErr('BAD_BUILDING', 'Выберите корпус');
    const f = {
      name, description: String(body.description || ''), price,
      category_id: Number(body.category_id), building_id: Number(body.building_id),
      available: body.available === false ? 0 : 1,
    };
    if (body.image_id !== undefined) f.image_id = body.image_id ? Number(body.image_id) : null;
    return f;
  },
  _dishPublic(dbj, d) {
    return {
      id: d.id, name: d.name, description: d.description, price: d.price,
      category_id: d.category_id, building_id: d.building_id, image_id: d.image_id,
      image: demoDishImg(dbj, d), available: !!d.available,
    };
  },
};

/* ============================== Supabase-адаптер ============================== */
const SUPABASE_ERROR_TEXT = {
  BAD_CREDENTIALS: 'Неверный логин или пароль',
  BLOCKED: 'Аккаунт заблокирован',
  BAD_NAME: 'Укажите корректное имя',
  BAD_LOGIN: 'Логин: 3–24 символа, латиница/цифры',
  BAD_PASSWORD: 'Пароль минимум 6 символов',
  BAD_BUILDING: 'Выберите корпус',
  LOGIN_TAKEN: 'Такой логин уже занят',
  BAD_ROLE: 'Некорректная роль',
  BAD_DELTA: 'Некорректная сумма',
  BAD_IMAGE: 'Не удалось загрузить фото',
  BAD_ITEMS: 'Корзина пуста или блюдо недоступно',
  BAD_METHOD: 'Выберите способ оплаты',
  BAD_PRICE: 'Некорректная цена',
  BAD_CATEGORY: 'Выберите категорию',
  BAD_SIG: 'Код заказа недействителен',
  ORDER_NOT_FOUND: 'Заказ не найден',
  ALREADY_PAID: 'Заказ уже оплачен или отменён',
  NOT_PAID: 'Заказ не оплачен',
  CANT_CANCEL: 'Отменить можно только неоплаченный заказ',
  NO_MONEY: 'Недостаточно средств на балансе',
  FORBIDDEN: 'Недостаточно прав',
  UNAUTHORIZED: 'Требуется вход',
  CAT_IN_USE: 'Сначала удалите или перенесите блюда этой категории',
  BLD_IN_USE: 'Сначала перенесите или удалите блюда, заказы и пользователей этого корпуса',
  CANT_DELETE_SELF: 'Нельзя удалить свой аккаунт',
  LAST_ADMIN: 'Нельзя удалить последнего администратора',
  CONFIRM_EMAIL: 'Подтвердите email или отключите подтверждение в Supabase',
  NO_BACKEND: 'Нет соединения с базой данных',
  CODE_FAIL: 'Не удалось создать код заказа',
  NOT_FOUND: 'Не найдено',
  BAD_JSON: 'Некорректные данные',
  SERVER_ERROR: 'Ошибка сервера',
};
function supaErrCode(e) {
  const msg = String((e && (e.message || e.msg || e.error_description)) || '');
  if (SUPABASE_ERROR_TEXT[msg]) return msg;
  const low = msg.toLowerCase();
  if (low.includes('invalid login credentials')) return 'BAD_CREDENTIALS';
  if (low.includes('jwt') || low.includes('not authenticated')) return 'UNAUTHORIZED';
  if (e && e.status === 401) return 'UNAUTHORIZED';
  if (e && e.status === 403) return 'FORBIDDEN';
  if (e && e.status === 404) return 'NOT_FOUND';
  return 'SERVER_ERROR';
}
function supaErrStatus(code) {
  return ({ UNAUTHORIZED:401, BAD_CREDENTIALS:401, NO_MONEY:402, FORBIDDEN:403, BAD_SIG:403, BLOCKED:403, ORDER_NOT_FOUND:404, NOT_FOUND:404, ALREADY_PAID:409, NOT_PAID:409, CANT_CANCEL:409 })[code] || 400;
}
function supaThrow(e) {
  const code = supaErrCode(e);
  throw { ok:false, error:code, message: SUPABASE_ERROR_TEXT[code] || String((e && (e.message || e.msg)) || 'Ошибка сервера'), status: supaErrStatus(code) };
}
function supaBaseUrl() {
  const c = (typeof window !== 'undefined' && window.__OSHXONA_CONFIG__) || null;
  if (c && c.url) return c.url;
  return SUPABASE_URL;
}
function supaFullImage(p) {
  if (!p) return null;
  if (String(p).startsWith('http')) return p;
  if (String(p).startsWith('/storage/')) return supaBaseUrl() + p;
  return p;
}
function supaProfile(row) {
  return { id: row.id, login: row.login, name: row.name, role: row.role, building_id: row.building_id, balance: row.balance, blocked: !!row.blocked };
}
function supaDish(row) {
  const sp = row.images && row.images.storage_path ? row.images.storage_path : null;
  return {
    id: row.id, name: row.name, description: row.description, price: row.price,
    category_id: row.category_id, building_id: row.building_id, image_id: row.image_id,
    image: sp ? (supaBaseUrl() + '/storage/v1/object/public/dish-images/' + sp) : null,
    available: !!row.available,
  };
}
function supaOrder(row) {
  if (!row) return null;
  const items = (row.order_items || []).map(oi => ({
    name: oi.name, price: oi.price, qty: oi.qty,
    image: oi.images && oi.images.storage_path ? (SUPABASE_URL + '/storage/v1/object/public/dish-images/' + oi.images.storage_path)
          : (oi.image_id ? null : null),
  }));
  // image stored relative in order_to_json; convert if needed
  (row.order_items || []).forEach((oi, i) => {
    if (items[i].image == null && oi.image) items[i].image = supaFullImage(oi.image);
  });
  return {
    id: row.id, code: row.code, sig: row.sig, status: row.status, total: row.total,
    pay_method: row.pay_method, receipt_no: row.receipt_no,
    building_id: row.building_id, building_name: row.buildings ? row.buildings.name : (row.building_name || ''),
    student_id: row.student_id, student_name: row.profiles ? row.profiles.name : (row.student_name || ''),
    created_at: row.created_at, paid_at: row.paid_at, issued_at: row.issued_at,
    items,
  };
}
const Supa = {
  async call(method, path, body) {
    const client = sb || await initSupabase();
    if (!client) throw { ok:false, error:'SERVER_ERROR', message:'Supabase не настроен', status:500 };
    const p0 = path.split('?')[0];
    const qs = new URLSearchParams(path.split('?')[1] || '');
    try {
      // health
      if (p0 === '/api/health') {
        const { error } = await client.from('keepalive').select('id').limit(1);
        if (error) supaThrow(error);
        return { mode:'server', app:'Oshxona', version:'1' };
      }
      // bootstrap
      if (path === '/api/bootstrap') {
        const [br, cr, sr] = await Promise.all([
          client.from('buildings').select('id,name,address,active').eq('active', true),
          client.from('categories').select('id,name').order('sort'),
          client.from('settings').select('key,value').in('key', ['app_name','currency']),
        ]);
        if (br.error) supaThrow(br.error);
        if (cr.error) supaThrow(cr.error);
        if (sr.error) supaThrow(sr.error);
        const settings = { app_name:'Oshxona', currency:'₽' };
        (sr.data || []).forEach(r => { if (r.key === 'app_name') settings.app_name = r.value; if (r.key === 'currency') settings.currency = r.value; });
        return { buildings: br.data || [], categories: cr.data || [], settings };
      }
      // auth: login
      if (path === '/api/login' && method === 'POST') {
        const { data, error } = await client.auth.signInWithPassword({ email: String(body.login).trim().toLowerCase() + '@oshxona.app', password: String(body.password || '') });
        if (error) supaThrow(error);
        const { data: prof, error: pe } = await client.from('profiles').select('*').eq('id', data.user.id).single();
        if (pe) supaThrow(pe);
        if (prof.blocked) throw { ok:false, error:'BLOCKED', message: SUPABASE_ERROR_TEXT.BLOCKED, status:403 };
        S.token = data.session.access_token;
        return { token: data.session.access_token, user: supaProfile(prof) };
      }
      // register
      if (path === '/api/register' && method === 'POST') {
        const login = String(body.login || '').trim().toLowerCase();
        const { data, error } = await client.auth.signUp({
          email: login + '@oshxona.app',
          password: String(body.password || ''),
          options: { data: { name: String(body.name || '').trim(), building_id: body.building_id ? Number(body.building_id) : null, role: 'student', balance: 0 } }
        });
        if (error) supaThrow(error);
        let session = data.session;
        if (!session) { const s = await client.auth.getSession(); session = s.data.session; }
        if (!session) {
          // включено подтверждение email — вход без подтверждения невозможен
          throw { ok:false, error:'CONFIRM_EMAIL', message:'Регистрация выполнена, но для входа нужно подтвердить email. Отключите «Confirm email» в Supabase (Authentication → Providers → Email) или подтвердите почту по ссылке из письма.', status:403 };
        }
        const uid = data.user ? data.user.id : (session ? session.user.id : null);
        const { data: prof, error: pe } = await client.from('profiles').select('*').eq('id', uid).single();
        if (pe) supaThrow(pe);
        if (session) S.token = session.access_token;
        return { token: session ? session.access_token : null, user: supaProfile(prof) };
      }
      // logout
      if (path === '/api/logout' && method === 'POST') {
        await client.auth.signOut();
        S.token = null;
        return {};
      }
      // me
      if (path === '/api/me') {
        const { data: u } = await client.auth.getUser();
        if (!u || !u.user) throw { ok:false, error:'UNAUTHORIZED', message: SUPABASE_ERROR_TEXT.UNAUTHORIZED, status:401 };
        const { data: prof, error } = await client.from('profiles').select('*').eq('id', u.user.id).single();
        if (error) supaThrow(error);
        return { user: supaProfile(prof) };
      }
      // menu
      if (p0 === '/api/menu') {
        const bid = Number(qs.get('building_id'));
        const { data, error } = await client.from('dishes').select('id,name,description,price,category_id,building_id,image_id,available,images(storage_path)').eq('building_id', bid);
        if (error) supaThrow(error);
        return { dishes: (data || []).map(supaDish) };
      }
      // orders create
      if (path === '/api/orders' && method === 'POST') {
        const { data, error } = await client.rpc('create_order', { p_building_id: Number(body.building_id), p_items: body.items || [] });
        if (error) supaThrow(error);
        return { order: supaOrder(data.order || data) };
      }
      // redeem
      if (path === '/api/orders/redeem' && method === 'POST') {
        const { data, error } = await client.rpc('redeem_order', { p_code: String(body.code || ''), p_sig: String(body.sig || '') });
        if (error) supaThrow(error);
        return { order: supaOrder(data.order || data), unpaid: !!(data.unpaid) };
      }
      // orders list
      if (p0 === '/api/orders' && method === 'GET') {
        const { data: u } = await client.auth.getUser();
        const uid = u && u.user ? u.user.id : null;
        const { data: prof } = uid ? await client.from('profiles').select('role').eq('id', uid).single() : { data: null };
        const role = prof ? prof.role : null;
        let q = client.from('orders').select('*, buildings(name), profiles!orders_student_id_fkey(name), order_items(*, images(storage_path))').order('id', { ascending: false }).limit(100);
        if (role === 'student' && uid) q = q.eq('student_id', uid);
        const st = qs.get('status');
        if (st) q = q.eq('status', st);
        const { data, error } = await q;
        if (error) supaThrow(error);
        return { orders: (data || []).map(supaOrder) };
      }
      // order detail / pay / issue / cancel
      let om = path.match(/^\/api\/orders\/(\d+)(\/(pay|issue|cancel))?$/);
      if (om) {
        const oid = Number(om[1]);
        if (om[3] === 'pay' && method === 'POST') {
          const { data, error } = await client.rpc('pay_order', { p_order_id: oid, p_method: body.method });
          if (error) supaThrow(error);
          return { order: supaOrder(data.order || data), balance: data.balance };
        }
        if (om[3] === 'issue' && method === 'POST') {
          const { data, error } = await client.rpc('issue_order', { p_order_id: oid });
          if (error) supaThrow(error);
          return { order: supaOrder(data.order || data) };
        }
        if (om[3] === 'cancel' && method === 'POST') {
          const { data, error } = await client.rpc('cancel_order', { p_order_id: oid });
          if (error) supaThrow(error);
          return { order: supaOrder(data.order || data) };
        }
        if (!om[3] && method === 'GET') {
          const { data, error } = await client.from('orders').select('*, buildings(name), profiles!orders_student_id_fkey(name), order_items(*, images(storage_path))').eq('id', oid).single();
          if (error) supaThrow(error);
          return { order: supaOrder(data) };
        }
      }
      // images upload
      if (path === '/api/images' && method === 'POST') {
        const dataUrl = String(body.data || '');
        const m = dataUrl.match(/^data:(.*);base64,(.*)$/);
        const mime = m ? m[1] : 'image/jpeg';
        const b64 = m ? m[2] : dataUrl;
        const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        const storagePath = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())) + '.jpg';
        const { error: upErr } = await client.storage.from('dish-images').upload(storagePath, bytes, { contentType: mime, upsert: false });
        if (upErr) supaThrow(upErr);
        const { data: img, error: ie } = await client.from('images').insert({ storage_path: storagePath, mime }).select('id').single();
        if (ie) supaThrow(ie);
        return { id: img.id };
      }
      // students
      if (path.startsWith('/api/students')) {
        const q = (qs.get('query') || '').toLowerCase();
        let query = client.from('profiles').select('id,login,name,role,building_id,balance,blocked').eq('role','student').limit(20);
        if (q) query = query.or('name.ilike.%' + q + '%,login.ilike.%' + q + '%');
        const { data, error } = await query;
        if (error) supaThrow(error);
        return { students: (data || []).map(supaProfile) };
      }
      // balance
      let bm = path.match(/^\/api\/users\/([^/]+)\/balance$/);
      if (bm && method === 'POST') {
        const { data, error } = await client.rpc('adjust_balance', { p_user_id: bm[1], p_delta: Number(body.delta) || 0 });
        if (error) supaThrow(error);
        return { user: supaProfile(data.user || data) };
      }
      // dishes
      if (path === '/api/dishes' && method === 'POST') {
        const payload = {
          name: body.name, description: body.description || '', price: body.price,
          category_id: body.category_id, building_id: body.building_id,
          image_id: body.image_id ? Number(body.image_id) : null,
          available: body.available === false ? false : true,
        };
        const { data, error } = await client.from('dishes').insert(payload).select('id,name,description,price,category_id,building_id,image_id,available,images(storage_path)').single();
        if (error) supaThrow(error);
        return { dish: supaDish(data) };
      }
      let dm = path.match(/^\/api\/dishes\/(\d+)$/);
      if (dm) {
        const did = Number(dm[1]);
        if (method === 'PUT') {
          const payload = {};
          if (body.name != null) payload.name = body.name;
          if (body.description != null) payload.description = body.description;
          if (body.price != null) payload.price = body.price;
          if (body.category_id != null) payload.category_id = body.category_id;
          if (body.building_id != null) payload.building_id = body.building_id;
          if (body.image_id !== undefined) payload.image_id = body.image_id ? Number(body.image_id) : null;
          if (body.available !== undefined) payload.available = !!body.available;
          const { data, error } = await client.from('dishes').update(payload).eq('id', did).select('id,name,description,price,category_id,building_id,image_id,available,images(storage_path)').single();
          if (error) supaThrow(error);
          return { dish: supaDish(data) };
        }
        if (method === 'DELETE') {
          const { error } = await client.from('dishes').delete().eq('id', did);
          if (error) supaThrow(error);
          return {};
        }
        const { data, error } = await client.from('dishes').select('id,name,description,price,category_id,building_id,image_id,available,images(storage_path)').eq('id', did).single();
        if (error) supaThrow(error);
        return { dish: supaDish(data) };
      }
      // buildings
      if (path === '/api/buildings' && method === 'POST') {
        const { data, error } = await client.from('buildings').insert({ name: body.name, address: body.address || '', active: true }).select('id,name,address,active').single();
        if (error) supaThrow(error);
        return { building: data };
      }
      let bdm = path.match(/^\/api\/buildings\/(\d+)$/);
      if (bdm) {
        const bid = Number(bdm[1]);
        if (method === 'DELETE') {
          const { error } = await client.from('buildings').delete().eq('id', bid);
          if (error) {
            if (error.code === '23503') throw { ok:false, error:'BLD_IN_USE', message: SUPABASE_ERROR_TEXT.BLD_IN_USE, status:409 };
            supaThrow(error);
          }
          return {};
        }
        if (method === 'PUT') {
          const payload = { name: body.name, address: body.address != null ? body.address : undefined, active: body.active === false ? false : true };
          if (payload.address === undefined) delete payload.address;
          const { data, error } = await client.from('buildings').update(payload).eq('id', bid).select('id,name,address,active').single();
          if (error) supaThrow(error);
          return { building: data };
        }
      }
      // categories
      if (path === '/api/categories' && method === 'POST') {
        const { data, error } = await client.from('categories').insert({ name: body.name, sort: 100 }).select('id,name').single();
        if (error) supaThrow(error);
        return { category: data };
      }
      let cm = path.match(/^\/api\/categories\/(\d+)$/);
      if (cm) {
        const cid = Number(cm[1]);
        if (method === 'PUT') {
          const { data, error } = await client.from('categories').update({ name: body.name }).eq('id', cid).select('id,name').single();
          if (error) supaThrow(error);
          return { category: data };
        }
        if (method === 'DELETE') {
          const { error } = await client.from('categories').delete().eq('id', cid);
          if (error) {
            if (error.code === '23503') throw { ok:false, error:'CAT_IN_USE', message: SUPABASE_ERROR_TEXT.CAT_IN_USE, status:409 };
            supaThrow(error);
          }
          return {};
        }
      }
      // users
      if (p0 === '/api/users' && method === 'GET') {
        const role = qs.get('role');
        const q = (qs.get('query') || '').toLowerCase();
        let query = client.from('profiles').select('id,login,name,role,building_id,balance,blocked');
        if (role) query = query.eq('role', role);
        if (q) query = query.or('name.ilike.%' + q + '%,login.ilike.%' + q + '%');
        const { data, error } = await query;
        if (error) supaThrow(error);
        return { users: (data || []).map(supaProfile) };
      }
      if (path === '/api/users' && method === 'POST') {
        const { data, error } = await client.rpc('admin_create_user', {
          p_login: body.login, p_password: body.password, p_name: body.name,
          p_role: body.role, p_building_id: body.building_id ? Number(body.building_id) : null,
          p_balance: Number(body.balance) || 0,
        });
        if (error) supaThrow(error);
        return { user: supaProfile(data.user || data) };
      }
      let um = path.match(/^\/api\/users\/([^/]+)$/);
      if (um) {
        const uid = um[1];
        if (method === 'PUT') {
          // Password changes go through a security-definer RPC: the browser never
          // has the service-role key and cannot write auth.users directly.
          const { data, error } = await client.rpc('admin_update_user', {
            p_user_id: uid,
            p_name: body.name != null ? body.name : null,
            p_building_id: body.building_id !== undefined
              ? (body.building_id ? Number(body.building_id) : null)
              : null,
            p_blocked: body.blocked !== undefined ? !!body.blocked : null,
            p_password: body.password ? String(body.password) : null,
          });
          if (error) supaThrow(error);
          return { user: supaProfile(data.user || data) };
        }
        if (method === 'DELETE') {
          const { error } = await client.rpc('admin_delete_user', { p_user_id: uid });
          if (error) supaThrow(error);
          return {};
        }
      }
      // stats
      if (path === '/api/stats' && method === 'GET') {
        const { data, error } = await client.rpc('get_stats');
        if (error) supaThrow(error);
        return data;
      }
      // settings
      if (path === '/api/settings' && method === 'GET') {
        const { data, error } = await client.from('settings').select('key,value').in('key', ['app_name','currency']);
        if (error) supaThrow(error);
        const settings = { app_name:'Oshxona', currency:'₽' };
        (data || []).forEach(r => { if (r.key === 'app_name') settings.app_name = r.value; if (r.key === 'currency') settings.currency = r.value; });
        return { settings };
      }
      if (path === '/api/settings' && method === 'PUT') {
        const rows = [];
        if (body.app_name) rows.push({ key:'app_name', value: String(body.app_name) });
        if (body.currency) rows.push({ key:'currency', value: String(body.currency) });
        if (rows.length) {
          const { error } = await client.from('settings').upsert(rows);
          if (error) supaThrow(error);
        }
        return this.call('GET', '/api/settings');
      }
      throw { ok:false, error:'NOT_FOUND', message: SUPABASE_ERROR_TEXT.NOT_FOUND, status:404 };
    } catch (e) {
      if (e && e.ok === false) throw e;
      supaThrow(e);
    }
  }
};

/* единая точка вызова API */
const API = {
  call(method, path, body) {
    if (S.mode === 'demo') return Local.req(method, path, body || {});
    if (S.mode === 'supabase') return Supa.call(method, path, body || {});
    return apiFetch(method, path, body);
  },
  get(path) { return this.call('GET', path); },
  post(path, body) { return this.call('POST', path, body || {}); },
  put(path, body) { return this.call('PUT', path, body || {}); },
  del(path) { return this.call('DELETE', path); },
};
function apiErrText(e) {
  return (e && e.message) || 'Что-то пошло не так';
}

/* ============================== запуск ============================== */
async function detectMode() {
  // сервер есть, если отвечаем сами себе (страница открыта с сервера) — проверяем health
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1800);
    const res = await fetch('/api/health', { signal: ctl.signal });
    clearTimeout(t);
    if (res.ok) { const j = await res.json(); if (j.ok && j.data && j.data.mode === 'server') return 'server'; }
  } catch (e) { /* нет сервера */ }
  const sbClient = await initSupabase();
  if (sbClient) {
    try {
      const { error } = await sbClient.from('keepalive').select('id').limit(1);
      // 42P01/PGRST205 — таблицы пока нет, но база отвечает: работаем в режиме Supabase
      if (!error || error.code === '42P01' || error.code === 'PGRST205') return 'supabase';
    } catch (e) { /* ошибка сети */ }
    // конфиг задан, но база недоступна — не откатываемся молча в демо
    throw { error: 'NO_BACKEND', message: 'Нет соединения с базой данных. Проверьте интернет и откройте приложение ещё раз.' };
  }
  return 'demo';
}

async function boot() {
  S.mode = await detectMode();
  if (S.mode === 'server') localStorage.removeItem('oshxona.demo.session');
  if (S.mode === 'supabase' && sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) { S.token = data.session.access_token; localStorage.setItem('oshxona.token', S.token); }
    } catch (e) {}
  }
  // bootstrap
  S.boot = await API.get('/api/bootstrap');
  // сессия
  if (S.token) {
    try {
      const me = await API.get('/api/me');
      S.user = me.user;
      if (S.user.role === 'student' && !S.menuBuilding && S.user.building_id) S.menuBuilding = S.user.building_id;
      openShell();
      if (S.mode === 'supabase' && sb) {
        try {
          const uid = S.user.id;
          const ch = sb.channel('orders-realtime');
          ch.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
            const v = Nav.current(); if (v && typeof v.willResume === 'function') v.willResume();
          });
          ch.subscribe();
        } catch (e) {}
      }
      return;
    } catch (e) {
      S.token = null; localStorage.removeItem('oshxona.token');
      if (S.mode === 'supabase' && sb) { try { await sb.auth.signOut(); } catch (e2) {} }
    }
  }
  renderLogin();
}
function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  boot().catch(e => {
    console.error(e);
    app().innerHTML = '<div class="screen"><div class="empty" style="margin-top:40vh">' +
      '<div style="font-size:17px;font-weight:600;color:var(--txt)">Не удалось запустить</div>' +
      '<div style="margin-top:6px">' + esc(apiErrText(e)) + '</div></div></div>';
  });
});
