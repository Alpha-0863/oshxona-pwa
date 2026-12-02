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