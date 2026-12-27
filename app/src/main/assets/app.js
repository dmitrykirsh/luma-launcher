'use strict';
/* Luma Launcher. Главный экран собирается из блоков, баннер сверху из любых блоков (кроме приложений и каналов).
   Источники: приложения, Luma (лента, которую публикует Luma TV), каналы других приложений Google TV (YouTube, Зона, Lampa…). */
const N = typeof Native !== 'undefined' ? Native : null;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const setText = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };

/* ---------- настройки ---------- */
/* Настройки по умолчанию: ряды и их порядок, источники баннера, приложения в ряду. Новые, ещё не известные блоки добавляются в конец выключенными. */
const DEFAULTS = {"sections": ["apps", "cont", "favs", "l:tm0", "wn", "c:com.google.android.youtube.tv|Рекомендовано вам", "c:com.google.android.youtube.tv|В тренде", "c:free.zona|Популярные фильмы", "c:free.zona|Популярные сериалы", "c:ru.yourok.torrserve|Торренты", "c:ru.yourok.num|История", "c:top.rootu.lamps|Рекомендации", "c:top.rootu.lamps|История", "c:tv.twitch.android.app|Рекомендованные трансляции", "c:tv.twitch.android.app|Рекомендуемые игры", "c:ru.yourok.num|Новые фильмы", "c:ru.yourok.num|Новые сериалы", "c:ru.yourok.num|Мультфильмы", "c:ru.yourok.num|Мультсериалы", "c:ru.yourok.num|Лучшие фильмы", "c:ru.yourok.num|Фильмы в 4К", "c:ru.yourok.num|Аниме", "c:com.google.android.youtube.tv|YouTube Music", "l:rNew", "l:tm2", "l:tm3", "l:tm4", "l:tm1", "l:rSer", "l:rTop", "l:rCar", "l:rAni", "l:rShow", "tv"], "on": ["apps", "cont", "l:rNew", "l:tm1"], "banner": ["cont", "l:tm0", "favs", "wn", "c:com.google.android.youtube.tv|Рекомендовано вам", "c:com.google.android.youtube.tv|В тренде", "c:free.zona|Популярные фильмы", "c:free.zona|Популярные сериалы", "c:ru.yourok.torrserve|Торренты", "c:ru.yourok.num|История", "c:top.rootu.lamps|Рекомендации", "c:top.rootu.lamps|История", "c:tv.twitch.android.app|Рекомендованные трансляции", "c:tv.twitch.android.app|Рекомендуемые игры", "c:ru.yourok.num|Новые фильмы", "c:ru.yourok.num|Новые сериалы", "c:ru.yourok.num|Мультфильмы", "c:ru.yourok.num|Мультсериалы", "c:ru.yourok.num|Лучшие фильмы", "c:ru.yourok.num|Фильмы в 4К", "c:ru.yourok.num|Аниме", "c:com.google.android.youtube.tv|YouTube Music", "l:tm1", "l:tm2", "l:tm3", "l:tm4", "l:rNew", "l:rSer", "l:rTop", "l:rCar", "l:rAni", "l:rShow"], "bannerOn": ["l:tm0"], "appsOrder": ["ws.luma.tv", "top.rootu.lamps", "com.google.android.youtube.tv", "tv.twitch.android.app", "io.lift.app", "com.instagram.airwave", "io.github.romanvht.byedpi", "free.zona", "com.mitv.gallery", "com.xiaomi.mitv.mediaexplorer", "com.android.tv.settings", "com.android.vending", "com.falcofemoralis.hdrezkaapp", "to.pda.falcofemoralis.hdrezkaapp", "com.cxinventor.file.explorer", "com.xiaomi.mitv.smartshare", "com.limelight", "ru.yourok.num", "com.google.android.play.games", "ru.rutube.app", "com.yablio.sendfilestotv", "com.ottplay.ottplay", "ru.yourok.torrserve", "org.videolan.vlc"], "pin": ["ws.luma.tv", "top.rootu.lamps", "com.google.android.youtube.tv", "com.falcofemoralis.hdrezkaapp", "io.lift.app", "com.instagram.airwave", "tv.twitch.android.app", "io.github.romanvht.byedpi"]};
const DEF_SECTIONS = DEFAULTS.on, DEF_BANNER = DEFAULTS.bannerOn;
const PIN_DEFAULT = DEFAULTS.pin;
function freshCfg(dismiss) {
  return { view: 'simple', hero: true, luma: true, channels: true, weather: true,
    sections: DEFAULTS.sections.map((id) => ({ id, on: DEFAULTS.on.includes(id) })),
    banner: { order: DEFAULTS.banner.map((id) => ({ id, on: DEFAULTS.bannerOn.includes(id) })) },
    apps: { order: [...DEFAULTS.appsOrder], pin: Object.fromEntries(DEFAULTS.pin.map((p) => [p, 1])) }, dismiss: dismiss || {} };
}
const cfg = jget('lc.cfg', null) || freshCfg();
for (const k of ['hero', 'luma', 'channels', 'weather']) cfg[k] = cfg[k] !== false;
cfg.sections = (cfg.sections || []).map((s) => (s.id === 'trend' ? { id: 'l:tm0', on: s.on } : s));
cfg.banner = cfg.banner || { order: [] };
cfg.apps = cfg.apps || { order: [], pin: null };
cfg.dismiss = cfg.dismiss || {};
const saveCfg = () => { cfg.savedAt = Date.now(); jset('lc.cfg', cfg); };

/* ---------- данные ---------- */
const LUMA_SECTIONS = [['tm0', 'В тренде на этой неделе'], ['tm1', 'Сериалы в тренде'], ['tm2', 'Сейчас в кино'], ['tm3', 'Лучшие фильмы всех времён'], ['tm4', 'Скоро выйдут'],
  ['rNew', 'Новинки кино'], ['rSer', 'Новые сериалы'], ['rTop', 'Лучшее по Кинопоиску'], ['rCar', 'Мультфильмы'], ['rAni', 'Аниме'], ['rShow', 'ТВ-шоу']];
let apps = [], feed = jget('lc.feed', {}), lumaOn = false, tv = { channels: [], next: [] }, snap = '', REG = {};
let dataRequest = 0, pendingData = 0, dataTimer = 0, pendingRefresh = false;
let feedKey = '';
function applyData(data) {
  if (Array.isArray(data.apps)) apps = data.apps;
  if (typeof data.lumaOn === 'boolean') lumaOn = data.lumaOn;
  if (data.feed?.v) feed = data.feed;
  if (!cfg.channels) tv = { channels: [], next: [] };
  else if (data.tv) tv = data.tv;
  // Luma republishes the same catalogue with a fresh timestamp on every exit.
  const { at, ...content } = feed;
  const key = JSON.stringify(content);
  const next = JSON.stringify([apps, lumaOn, tv]);
  if (snap === next && feedKey === key) return false;
  if (feed.v && key !== feedKey) jset('lc.feed', feed);
  if (snap !== next && apps.length) jset('lc.apps', { apps, lumaOn });
  snap = next; feedKey = key;
  if (!cfg.apps.pin && apps.length) {   // первый запуск: в ряд попадают привычные приложения, остальные в «Все приложения»
    cfg.apps.pin = {}; for (const p of PIN_DEFAULT) if (apps.some((a) => a.p === p)) cfg.apps.pin[p] = 1;
    if (Object.keys(cfg.apps.pin).length < 3) for (const a of apps) if (a.tv) cfg.apps.pin[a.p] = 1;
    saveCfg();
  }
  buildReg();
  return true;
}
function readData() {
  if (!N) return false;
  pendingData = 0; pendingRefresh = false;
  clearTimeout(dataTimer);
  const data = {};
  try { data.apps = JSON.parse(N.apps()); } catch {}
  try { data.lumaOn = N.lumaInstalled(); } catch {}
  try { data.feed = JSON.parse(N.feed()); } catch {}
  if (cfg.channels) { try { data.tv = JSON.parse(N.channels()); } catch { data.tv = { error: 'ERR' }; } }
  const changed = applyData(data);
  if (!changed) buildReg();
  return changed;
}
function refreshData() {
  if (!N || pendingData) return;
  if (!N.refreshHome) { if (readData()) rebuild(true); return; }
  pendingRefresh = false;
  const id = pendingData = ++dataRequest;
  dataTimer = setTimeout(() => { if (pendingData === id) pendingData = 0; }, 8000);
  try { N.refreshHome(!!cfg.channels, id); }
  catch { if (readData()) rebuild(true); }
}
window.lumaDataReady = (id, text) => {
  if (pendingData !== id || !id) return;
  clearTimeout(dataTimer);
  pendingData = 0;
  if (mode !== 'home' || press || appMove) { pendingRefresh = true; return; }
  let data;
  try { data = JSON.parse(text); } catch { return; }
  if (data && applyData(data)) rebuild(true);
};
function resumeRefresh() {
  if (pendingRefresh && mode === 'home' && !appMove && !press) refreshData();
}
const lumaFeed = () => cfg.luma && lumaOn;
const sub = (h) => h.season ? 'Сезон ' + h.season + (h.episode ? ' · серия ' + h.episode : '') : '';
const imgUrl = (u) => (!u ? '' : /^https?:/.test(u) ? u : 'tvimg?u=' + encodeURIComponent(u));
const feedSections = () => feed.sections || (feed.hero ? { tm0: { items: feed.hero } } : {});

/* Реестр блоков: id → {title, src, items:[карточка]}. Карточка: {key,name,sub,img,cls,pct,bd,poster,overview,genres,tag,act,more,rm}. */
function buildReg() {
  const R = {}, put = (b) => { if (b.apps || (b.items && b.items.length)) R[b.id] = b; };
  put({ id: 'apps', title: 'Приложения', src: 'Лаунчер', apps: true, nobanner: true });
  if (lumaFeed()) {
    const bd = new Map();
    for (const s of Object.values(feedSections())) for (const h of s.items || []) if (h.backdrop && !bd.has(h.id)) bd.set(h.id, h);
    const card = (h, o = {}) => {
      const b = h.backdrop ? h : bd.get(h.id) || {};
      const id = String(h.id), sourceVideo = /^(?:vk|rutube):/.test(id);
      return { key: 'luma:' + h.id, ts: h.ts || 0, name: h.name, sub: sub(h) || h.year || '', cls: o.cls || 'poster', img: o.land && b.backdrop ? b.backdrop : h.poster || '', bd: b.backdrop || '', poster: h.poster || '',
        pct: h.pct || 0, season: h.season, episode: h.episode, year: h.year, rating: h.rating, overview: b.overview || h.overview || '', genres: b.genres || h.genres || [], tag: o.tag,
        act: () => N && N.openLuma(id, sourceVideo || o.play === true), play: () => N && N.openLuma(id, true), more: sourceVideo ? null : () => N && N.openLuma(id, false), rm: o.rm };
    };
    put({ id: 'cont', title: 'Продолжить просмотр', src: 'Luma', items: (feed.cont || []).filter((h) => !((cfg.dismiss['luma:' + h.id] || 0) >= (h.ts || 0) && cfg.dismiss['luma:' + h.id])).map((h) => card(h, { play: true, rm: true })) });
    const chan = (c) => ({ key: 'tv:' + c.id, name: c.name, sub: c.group || '', cls: 'chan', img: c.logo || '', act: () => N && N.openLumaTv(c.id), more: null });
    put({ id: 'tv', title: 'Недавние каналы', src: 'Luma', nobanner: true, items: (feed.tv || []).map(chan) });
    put({ id: 'tvfav', title: 'Избранные каналы', src: 'Luma', nobanner: true, items: (feed.tvfav || []).map(chan) });
    put({ id: 'favs', title: 'Избранное из Luma', src: 'Luma', items: (feed.favs || []).map((h) => card(h, {})) });
    const secs = feedSections();
    for (const [id, title] of LUMA_SECTIONS) {
      const items = (secs[id] && secs[id].items) || [];
      const land = items.filter((h) => h.backdrop).length * 2 >= items.length;
      put({ id: 'l:' + id, title, src: 'Luma', items: items.map((h) => card(h, { cls: land ? 'land' : 'poster', land, tag: title })) });
    }
  }
  if (cfg.channels && tv.next) {
    const nx = tv.next.map((it) => chCard(it, it.app, 'Продолжить', 'wn:' + it.app + it.t)).filter((c) => !cfg.dismiss[c.key]);
    put({ id: 'wn', title: 'Продолжить в приложениях', name: 'Продолжить просмотр', src: 'Google TV', items: nx });
  }
  if (cfg.channels) for (const ch of tv.channels || []) put({ id: 'c:' + ch.p + '|' + ch.name, title: ch.app === ch.name ? ch.name : `${ch.app} · ${ch.name}`, name: ch.name, src: ch.app, items: ch.items.map((it) => chCard(it, ch.app, ch.name, 'c:' + ch.p + it.t)) });
  REG = R;
  // порядок и видимость: новые блоки добавляются в конец, включены только привычные
  for (const [list, defs, banner] of [[cfg.sections, DEF_SECTIONS, false], [cfg.banner.order, DEF_BANNER, true]]) {
    for (const id of Object.keys(R)) if (!list.some((s) => s.id === id) && !(banner && R[id].nobanner)) list.push({ id, on: defs.includes(id) });
  }
}
function chCard(it, app, chName, key) {
  const ar = it.ar, cls = ar <= 2 ? 'land' : ar === 3 ? 'sq' : 'poster', u = imgUrl(it.img);
  return { key, name: it.t, sub: '', cls, img: u, bd: ar <= 2 ? u : '', poster: ar > 2 ? u : '', pct: it.pct || 0, overview: it.d || '', genres: [], tag: app + ' · ' + chName,
    act: () => N && N.openUri(it.uri), more: null, rm: key.startsWith('wn:'), resume: key.startsWith('wn:') };
}
const shown = (list) => list.filter((s) => REG[s.id]);
const blockList = () => shown(cfg.sections);
const bannerList = () => shown(cfg.banner.order).filter((s) => !REG[s.id].nobanner);

/* ---------- баннер ---------- */
const HERO = { items: [], i: 0, timer: 0, cur: null };
function heroItems() {
  if (!cfg.hero) return [];
  const out = [], seen = new Set();
  for (const s of bannerList()) {
    if (!s.on) continue;
    const b = REG[s.id]; let n = 0;
    for (const it of b.items) {
      if (n >= (s.id === 'cont' ? 3 : cfg.bannerPer || 5)) break;
      if (s.id === 'cont' && !(it.pct > 0 || it.season)) continue;
      if (seen.has(it.key)) continue;
      seen.add(it.key); n++;
      out.push({ ...it, tag: s.id === 'cont' ? 'Продолжить просмотр' : it.tag || b.title, resume: s.id === 'cont' || it.resume, star: s.id !== 'cont' });
    }
  }
  return out.slice(0, 12);
}
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>';
function paintHero() {
  const box = $('#hero'), h = HERO.items[HERO.i]; if (!box || !h) return;
  // новый слой появляется поверх старого только когда картинка уже декодирована: без морганий при смене
  const layers = $('.hbgs', box);
  const layer = document.createElement('div');
  layer.className = 'hb' + (h.bd ? '' : ' hbp');
  const src = h.bd || h.poster;
  const im = new Image(); im.alt = ''; im.decoding = 'async'; im.className = h.bd ? 'hbi' : 'hbq';
  if (src) layer.appendChild(im);
  HERO.cur = layer;
  for (const old of $$('.hb:not(.on)', layers)) old.remove();
  layers.appendChild(layer);
  const show = () => {
    if (HERO.cur !== layer) { layer.remove(); return; }
    requestAnimationFrame(() => {
      if (HERO.cur !== layer) return;
      layer.classList.add('on');
      setTimeout(() => {
        if (layer === HERO.cur) while (layer.previousElementSibling) layer.previousElementSibling.remove();
      }, 280);
    });
  };
  function load(url) {
    if (HERO.cur !== layer) return;
    if (!url) { im.remove(); layer.classList.add('hbp'); show(); return; }
    const fail = () => {
      if (HERO.cur !== layer) return;
      layer.classList.add('hbp');
      im.className = 'hbq';
      load(url === h.bd && h.poster !== h.bd ? h.poster : '');
    };
    if (!im.decode) { im.onload = show; im.onerror = fail; }
    im.src = url;
    if (im.decode) im.decode().then(show, fail);
  }
  load(src);
  $('.htag', box).innerHTML = (h.star ? STAR : '') + `<span>${esc(h.tag)}</span>`;
  setText($('.htitle', box), h.name);
  $('.hmeta', box).innerHTML = [h.year && `<span>${esc(h.year)}</span>`, h.rating > 0 && `<span class="g">★ ${Number(h.rating).toFixed(1)}</span>`, sub(h) && `<span>${esc(sub(h))}</span>`,
    ...(h.genres || []).slice(0, 3).map((g) => `<span class="c">${esc(g)}</span>`)].filter(Boolean).join('');
  setText($('.hdesc', box), h.overview || '');
  const pr = $('.hprog', box), has = h.pct > 0; pr.style.display = has ? '' : 'none'; $('i', pr).style.width = clamp(h.pct || 0, 2, 100) + '%';
  setText($('[data-a="hero:play"] span', box), has || (h.resume && h.season) ? 'Продолжить' : 'Смотреть');
  $('[data-a="hero:more"]', box).hidden = !h.more;
  $('.hdots', box).innerHTML = HERO.items.length > 1 ? HERO.items.map((_, k) => `<i class="${k === HERO.i ? 'on' : ''}"></i>`).join('') : '';
  const row = rows.findIndex((r) => r.id === 'hero');
  if (row >= 0) {
    rows[row].items = $$('.f:not([hidden])', box);
    if (mode === 'home' && R === row && C >= rows[row].items.length) focus(R, 0);
  }
}
function slideHero(d) { if (HERO.items.length < 2) return; HERO.i = (HERO.i + d + HERO.items.length) % HERO.items.length; paintHero(); kickHero(); }
function kickHero() {
  clearInterval(HERO.timer);
  if (HERO.items.length > 1) HERO.timer = setInterval(() => {
    if (mode === 'home' && pageY === 0 && rows[R]?.id !== 'hero' && !press && !appMove && !document.hidden) slideHero(1);
  }, 10000);
}

/* ---------- главный экран ---------- */
let pageY = 0, ACTS = [], appMove = null;
const ph = (t) => `<span class="ph">${esc(t)}</span>`;
function card(cls, item, inner, lab) {
  const i = ACTS.push(item) - 1;
  return `<button type="button" class="c f ${cls}" tabindex="-1" data-i="${i}" data-focus-key="${esc(item.key)}" aria-label="${esc(item.name)}"><span class="cw" aria-hidden="true">${inner}</span>${lab ? `<span class="lab" aria-hidden="true">${lab}</span>` : ''}</button>`;
}
const cimg = (src, alt) => (alt ? ph(alt) : '') + (src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onload="this.previousElementSibling?.remove()" onerror="this.remove()">` : '');
const ALL_ICON = '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>';
const appCard = (a) => card('app', { key: 'app:' + a.p, name: a.l, go: () => N && N.launch(a.p), menu: () => appMenu(a) }, cimg(`icon/${a.p}.png`, [...a.l][0] || '?'), esc(a.l));
const pinned = () => appList().filter((a) => cfg.apps.pin && cfg.apps.pin[a.p]);
function appList(order = appMove?.order || cfg.apps.order || []) {
  const idx = new Map(order.map((p, i) => [p, i]));
  const key = (a) => (idx.has(a.p) ? idx.get(a.p) : 1e5 + (a.p === 'ws.luma.tv' ? 0 : 1e4) + (a.tv ? 0 : 1e3));
  return [...apps].sort((a, b) => key(a) - key(b) || a.l.localeCompare(b.l, 'ru'));
}
function sectionHtml(s) {
  const b = REG[s.id];
  if (b.apps) return appDockHtml('apps');
  const items = b.items.slice(0, 30).map((it) => {
    const item = { key: it.key, name: [it.name, it.sub].filter(Boolean).join(', '), go: it.act, menu: it.rm ? () => itemMenu(it) : null };
    const lt = it.cls === 'land' ? `<span class="lt">${esc(it.name)}</span>` : '';
    const bar = it.pct > 0 ? `<span class="pb"><i style="width:${clamp(it.pct, 3, 100)}%"></i></span>` : '';
    return card(it.cls, item, cimg(it.img, lt ? '' : it.name) + lt + bar, it.cls === 'land' ? esc(it.sub) : `${esc(it.name)}<small>${esc(it.sub)}</small>`);
  }).join('');
  return `<section class="sec" data-id="${esc(s.id)}"><h2 class="rl">${esc(b.title)}</h2><div class="track">${items}</div></section>`;
}
function appDockHtml(id) {
  const tiles = pinned().map(appCard).join('');
  return `<section class="sec app-dock${id === 'dock' ? ' sdock' : ''}" data-id="${id}" aria-labelledby="appFavoritesTitle"><div class="app-row-head"><h2 class="rl app-row-title" id="appFavoritesTitle">Избранные</h2><button type="button" class="btn f app-row-action" data-a="all-apps" tabindex="-1">${ALL_ICON}<span>Все приложения</span></button></div>${tiles ? `<div class="track">${tiles}</div>` : '<p class="app-row-empty">'+(apps.length ? 'Закрепите приложения долгим нажатием OK.' : 'Нет приложений для запуска')+'</p>'}</section>`;
}
function sectionRows(sec) {
  if (sec.classList.contains('app-dock')) return [
    { id: 'apps:all', el: sec, items: $$('.app-row-action', sec), scroll: false },
    { id: sec.dataset.id, el: sec, items: $$('.track .f', sec), sx: 0 }
  ];
  return [{ id: sec.dataset.id, el: sec, items: $$('.f', sec), sx: 0 }];
}
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>';
const isSimple = () => cfg.view === 'simple';
const GEAR = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>';
const HERO_HTML = `<section id="hero" class="HASOFF"><div class="hbgs"></div><div class="hshade"></div><div class="hin">
    <div class="htag"></div><h1 class="htitle"></h1><div class="hmeta"></div><p class="hdesc"></p><div class="hprog"><i></i></div>
    <div class="hbtns"><button class="btn primary f" data-a="hero:play">${PLAY}<span>Смотреть</span></button><button class="btn f" data-a="hero:more"><span>Подробнее</span></button></div></div><div class="hdots"></div></section>`;
/** Простой вид (как на Apple TV): сверху баннер «В тренде на этой неделе» из Luma, ниже избранные приложения, ещё ниже все остальные. Без рядов и рекомендаций, только лёгкие плитки. */
function buildHomeSimple() {
  ACTS = [];
  document.body.classList.add('simple');
  const tm = REG['l:tm0'];
  HERO.items = tm && cfg.hero !== false && lumaFeed() ? tm.items.slice(0, 6).map((it) => ({ ...it, tag: 'В тренде на этой неделе', star: true })) : [];
  if (HERO.i >= HERO.items.length) HERO.i = 0;
  const has = HERO.items.length > 0;
  const all = appList(), inDock = new Set(pinned().map((a) => a.p));
  const tiles = all.filter((a) => !inDock.has(a.p)).map((a) => appCard(a));
  const restTitle = tiles.length ? '<h2 class="rl app-rest-title">Приложения</h2>' : '';
  tiles.push(card('app allc', { key: 'settings-tile', name: 'Настройки', go: () => openSet('home') }, `<span class="allbox">${GEAR}</span>`, 'Настройки'));
  let h = HERO_HTML.replace('HASOFF', has ? '' : 'off') + appDockHtml('dock') + restTitle;
  for (let i = 0; i < tiles.length; i += 6) h += `<div class="sgrid" data-id="g${i / 6}">${tiles.slice(i, i + 6).join('')}</div>`;
  $('#page').innerHTML = h;
  rows = [{ id: 'top', items: $$('#top .f') }];
  if (has) rows.push({ id: 'hero', items: $$('#hero .f') });
  rows.push(...sectionRows($('.sdock')));
  for (const g of $$('#page .sgrid')) rows.push({ id: g.dataset.id, el: g, items: $$('.f', g), c: 0 });
  if (has) { paintHero(); kickHero(); } else clearInterval(HERO.timer);
}
function buildHome() {
  if (isSimple()) return buildHomeSimple();
  document.body.classList.remove('simple');
  ACTS = [];
  HERO.items = heroItems(); if (HERO.i >= HERO.items.length) HERO.i = 0;
  const has = HERO.items.length > 0;
  let h = `<section id="hero" class="${has ? '' : 'off'}"><div class="hbgs"></div><div class="hshade"></div><div class="hin">
    <div class="htag"></div><h1 class="htitle"></h1><div class="hmeta"></div><p class="hdesc"></p><div class="hprog"><i></i></div>
    <div class="hbtns"><button class="btn primary f" data-a="hero:play">${PLAY}<span>Смотреть</span></button><button class="btn f" data-a="hero:more"><span>Подробнее</span></button></div></div><div class="hdots"></div></section>`;
  const enabled = blockList().filter(s => s.on);
  if (!has && !enabled.length) h += appDockHtml('apps');
  for (const s of enabled) h += sectionHtml(s);
  $('#page').innerHTML = h;
  rows = [{ id: 'top', items: $$('#top .f') }];
  if (has) rows.push({ id: 'hero', items: $$('#hero .f') });
  for (const sec of $$('#page .sec')) rows.push(...sectionRows(sec));
  if (has) { paintHero(); kickHero(); } else clearInterval(HERO.timer);
}
/** Поверх главной открываются настройки и «Все приложения»: сама главная на это время не рисуется (экономит память плиток WebView). */
function overlay(on) {
  for (const selector of ['#page', '#top']) {
    const el = $(selector); el.style.visibility = on ? 'hidden' : ''; el.inert = on;
  }
  document.body.classList.toggle('ov', on);
}

/* ---------- лёгкий режим: на слабых ТВ отключает движущийся фон и укорачивает переходы ---------- */
const liteOn = () => cfg.perf === 'on' || (cfg.perf !== 'off' && lsGet('lc.lite') === '1');
const applyLite = () => document.body.classList.toggle('lite', liteOn());
function setPerf(v) { cfg.perf = v; if (v === 'auto') { try { localStorage.removeItem('lc.lite'); } catch {} setTimeout(() => probeFps(0), 4000); } saveCfg(); applyLite(); }
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
/** Замер плавности: если в покое кадры тянутся дольше ~33 мс (меньше 30 к/с), включаем лёгкий режим; для надёжности нужно два плохих замера подряд. */
function probeFps(n) {
  if (cfg.perf === 'on' || cfg.perf === 'off' || lsGet('lc.lite') === '1') return;
  if (mode !== 'home') { setTimeout(() => probeFps(n), 15000); return; }
  const ts = []; const t0 = performance.now();
  const step = (t) => { ts.push(t); if (t - t0 < 2500) requestAnimationFrame(step); else done(); };
  const done = () => {
    const d = ts.slice(3).map((t, i) => t - ts[i + 2]).filter((x) => x > 0).sort((a, b) => a - b), med = d[d.length >> 1] || 16;
    if (med > 33) { if (n >= 1) { try { localStorage.setItem('lc.lite', '1'); } catch {} applyLite(); } else setTimeout(() => probeFps(n + 1), 20000); }
  };
  requestAnimationFrame(step);
}
setTimeout(() => { applyLite(); }, 0);
setTimeout(() => probeFps(0), 12000);

/* ---------- фокус и навигация пультом ---------- */
let mode = 'home', rows = [], R = 0, C = 0, focusedElement = null;
const selectedElement = () => rows[R]?.items[C];
const elementKey = (el) => el?.dataset.focusKey || el?.dataset.a;
function focusPosition() {
  return { row: rows[R]?.id, key: elementKey(selectedElement()), r: R, c: C };
}
function restoreFocus(position) {
  if (!position) return false;
  const row = rows.findIndex((item) => item.id === position.row);
  if (position.key) {
    const within = rows[row]?.items.findIndex((el) => elementKey(el) === position.key) ?? -1;
    if (within >= 0) { focus(row, within); return true; }
    if (rows[row]?.items.length && position.key.startsWith('luma:')) { focus(row, position.c); return true; }
    const elsewhere = rows.findIndex((item) => item.items.some((el) => elementKey(el) === position.key));
    if (elsewhere >= 0) { focus(elsewhere, rows[elsewhere].items.findIndex((el) => elementKey(el) === position.key)); return true; }
  }
  if (rows[row]?.items.length) { focus(row, position.c); return true; }
  if (position.row === 'dock' || position.row === 'apps') {
    const action = rows.findIndex((item) => item.id === 'apps:all');
    if (action >= 0) { focus(action, 0); return true; }
  }
  return false;
}
function focus(r, c) {
  if (!rows.length) return;
  R = clamp(r, 0, rows.length - 1); C = clamp(c, 0, Math.max(0, rows[R].items.length - 1));
  const el = selectedElement();
  if (focusedElement !== el) {
    if (focusedElement) { focusedElement.classList.remove('on'); focusedElement.tabIndex = -1; }
    focusedElement = el || null;
  }
  if (!el) return;
  el.classList.add('on'); el.tabIndex = 0; rows[R].c = C;
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  if (mode === 'home') { scrollPage(); scrollRow(rows[R]); }
  else if (mode === 'set') setFocused(el);
  else if (mode === 'all') scrollList('#all .ag', rows[R].el.offsetHeight, 3);
}
function scrollPage() {
  const row = rows[R], page = $('#page');
  if (page._row === row) return;
  page._row = row;
  let y = 0;
  if (isSimple()) {   // баннер и избранные всегда на экране, прокручиваются только строки «Все приложения»
    if (/^g\d/.test(row.id || '')) y = clamp(row.el.offsetTop - 130, 0, Math.max(0, page.offsetHeight - 1080));
    pageY = y; page.style.transform = `translate3d(0,${-y}px,0)`; $('#top').style.opacity = y > 0 ? 0 : 1;
    return;
  }
  if (row.el && row.el !== $('#page .sec')) y = clamp(row.el.offsetTop - 130, 0, Math.max(0, page.offsetHeight - 1080));
  pageY = y; page.style.transform = `translate3d(0,${-y}px,0)`;
  $('#top').style.opacity = y > 0 ? 0 : 1;
}
function scrollRow(row) {
  const tr = row.scroll !== false && row.el && $('.track', row.el); if (!tr) return;
  const el = row.items[C], l = el.offsetLeft, w = el.offsetWidth, old = row.sx;
  const lo = isSimple() ? 0 : 96, hi = isSimple() ? 1728 : 1824;
  if (l - row.sx < lo) row.sx = Math.max(0, l - lo); else if (l + w - row.sx > hi) row.sx = l + w - hi;
  if (old !== row.sx) tr.style.transform = `translate3d(${-row.sx}px,0,0)`;
}
function scrollList(sel, step, keep) { const el = $(sel); if (el) el.style.transform = `translate3d(0,${-Math.max(0, R - keep) * step}px,0)`; }
/** Номер плитки в строке, центр которой ближе всего по горизонтали к центру элемента el. */
function nearestCol(row, el) {
  const b = el.getBoundingClientRect(), cx = b.left + b.width / 2; let best = 0, bd = 1e9;
  row.items.forEach((it, i) => { const q = it.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - cx); if (d < bd) { bd = d; best = i; } });
  return best;
}
function move(dr, dc) {
  if (appMove) { if (dc && moveApp(appMove.app, dc)) refreshAppLayout(); return; }
  if (mode === 'set') return setMove(dr, dc);   // настройки: см. settings.js
  if (!rows[R]?.items.length) return;
  if (dc) {
    const c = C + dc;
    if (c < 0 || c >= rows[R].items.length) { if (mode === 'home' && rows[R].id === 'hero' && HERO.items.length > 1) slideHero(dc); return; }
    focus(R, c);
  } else {
    let r = R + dr; while (r >= 0 && r < rows.length && !rows[r].items.length) r += dr;
    if (r < 0 || r >= rows.length) return;
    let c = mode === 'home' ? rows[r].c || 0 : C;
    const content = (row) => !['top', 'hero', 'apps:all'].includes(row.id);
    if ((mode === 'home' || mode === 'all') && content(rows[R]) && content(rows[r])) c = nearestCol(rows[r], selectedElement());
    focus(r, c);
  }
}
function selection(el) {
  if (!el) return {};
  if (el._f) return { go: el._f };
  const it = el.dataset.i !== undefined ? ACTS[+el.dataset.i] : null;
  if (it) return it;
  const a = el.dataset.a || '';
  if (a === 'settings') return { go: () => openSet('home') };
  if (a === 'all-apps') return { go: openAll };
  if (a.startsWith('hero:')) {
    const h = HERO.items[HERO.i];
    return { go: a === 'hero:play' ? h?.play || h?.act : h?.more };
  }
  return {};
}
let press = null;
function clearPress() { if (press) clearTimeout(press.timer); press = null; }
document.addEventListener('keydown', (e) => {
  const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (d) { clearPress(); move(d[0], d[1]); }
  else if (e.key === 'Enter' || e.key === ' ') {   // OK срабатывает при отпускании, долгое нажатие открывает меню
    if (e.repeat && press?.hold) press.hold();
    else if (!e.repeat && !press) {
      const el = selectedElement();
      const { go, menu } = appMove ? { go: () => finishAppMove(true) } : selection(el);
      const input = press = { el, go, consumed: false };
      if (menu) {
        input.hold = () => {
          if (press !== input || input.consumed || selectedElement() !== el) return;
          input.consumed = true;
          clearTimeout(input.timer);
          menu();
        };
        input.timer = setTimeout(input.hold, 600);
      }
    }
  } else if (e.key === 'Escape' || e.key === 'Backspace') window.lumaBack();
  else return;
  e.preventDefault();
});
document.addEventListener('keyup', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const input = press;
  clearPress();
  if (input && !input.consumed && selectedElement() === input.el) input.go?.();
  resumeRefresh();
  e.preventDefault();
});
document.addEventListener('click', (e) => {
  const el = e.target.closest('.f');
  const row = el && rows.findIndex((item) => item.items.includes(el));
  if (row == null || row < 0) return;
  if (appMove) { if (el === selectedElement()) finishAppMove(true); return; }
  focus(row, rows[row].items.indexOf(el));
  selection(el).go?.();
});
addEventListener('blur', clearPress);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearPress(); });

function focusStart() {
  const priorities = isSimple() ? ['dock', 'apps:all'] : ['hero', 'apps', 'apps:all'];
  const preferred = priorities.map((id) => rows.findIndex((row) => row.id === id && row.items.length)).find((i) => i >= 0);
  focus(preferred ?? Math.max(0, rows.findIndex((row) => row.id !== 'top' && row.items.length)), 0);
}
function rebuild(keep) {
  const was = keep ? focusPosition() : null;
  buildHome();
  if (!restoreFocus(was)) focusStart();
  resumeRefresh();
}

/* ---------- меню по долгому OK ---------- */
let saved = null;
function menuBackground(inert) {
  const targets = { home: ['#page', '#top'], all: ['#all'], set: ['#set'] }[saved?.mode] || [];
  for (const target of targets) $(target).inert = inert;
}
function openMenu(title, opts, description = '') {
  saved = { mode, rows, R, C };
  menuBackground(true);
  const box = $('#menu'); box.classList.remove('hidden');
  box.innerHTML = `<div class="mb" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${description ? '<p>' + esc(description) + '</p>' : ''}${opts.map((o, i) => `<button type="button" class="btn f${i ? '' : ' primary'}" tabindex="-1">${esc(o.t)}</button>`).join('')}</div>`;
  const items = $$('.f', box); items.forEach((b, i) => { b._f = () => { closeMenu(); try { opts[i].f && opts[i].f(); } catch {} }; });
  rows = items.map((b, i) => ({ id: 'm' + i, items: [b] })); mode = 'menu'; focus(0, 0);
}
function closeMenu() {
  $('#menu').classList.add('hidden');
  if (!saved) return;
  menuBackground(false);
  mode = saved.mode; rows = saved.rows; focus(saved.R, saved.C); saved = null;
  resumeRefresh();
}
function cancelMenu() {
  const cancel = saved?.onCancel;
  closeMenu();
  cancel?.();
}
/** Код входа Google (device flow): большой текст + кнопка отмены, тот же каркас, что у openMenu. */
function openCodeBox(title, body, cancelLabel, onCancel) {
  if (!saved) saved = { mode, rows, R, C };
  saved.onCancel = onCancel;
  menuBackground(true);
  const box = $('#menu'); box.classList.remove('hidden');
  box.innerHTML = `<div class="mb" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${body}<button type="button" class="btn f primary" tabindex="-1">${esc(cancelLabel)}</button></div>`;
  const items = $$('.f', box); items.forEach((b) => { b._f = cancelMenu; });
  rows = items.map((b, i) => ({ id: 'm' + i, items: [b] })); mode = 'menu'; focus(0, 0);
}
function itemMenu(it) {
  openMenu(it.name, [{ t: 'Убрать из списка', f: () => { cfg.dismiss[it.key] = Date.now(); saveCfg(); buildReg(); if (mode === 'home') rebuild(true); } }, { t: 'Отмена' }]);
}
function appMenu(a) {
  const on = cfg.apps.pin && cfg.apps.pin[a.p];
  const options = [];
  if (on && pinned().length > 1) options.push({ t: 'Переместить', f: () => beginAppMove(a) });
  options.push({ t: on ? 'Убрать из избранных' : 'Добавить в избранные', f: () => { pinApp(a, !on); refreshAppLayout(); } }, { t: 'Отмена' });
  openMenu(a.l, options);
}
function refreshAppLayout() {
  if (mode === 'all') renderAll(focusPosition());
  else if (mode === 'set') structural();
  else rebuild(true);
}
function beginAppMove(a) {
  appMove = { app: a, order: installedAppOrder() };
  document.body.classList.add('app-moving');
  $('#stage').insertAdjacentHTML('beforeend', `<p class="app-move-hint" role="status"><b>${esc(a.l)}</b><span>← → переместить · OK сохранить · Назад отменить</span></p>`);
}
function finishAppMove(commit) {
  if (!appMove) return false;
  if (commit) { cfg.apps.order = appMove.order; saveCfg(); }
  appMove = null;
  document.body.classList.remove('app-moving');
  $('.app-move-hint')?.remove();
  refreshAppLayout();
  return true;
}

/* ---------- все приложения ---------- */
let allReturn = null;
function openAll() { allReturn = focusPosition(); mode = 'all'; overlay(true); $('#all').classList.remove('hidden'); renderAll(); }
function closeAll() {
  $('#all').classList.add('hidden'); overlay(false); mode = 'home'; buildHome();
  if (!restoreFocus(allReturn)) focusStart();
  allReturn = null;
  resumeRefresh();
}
function renderAll(position = null) {
  ACTS = [];
  const list = appList(), box = $('#all');
  let h = '<h2>Все приложения</h2><div class="hint">Долгое нажатие OK открывает действия с приложением</div><div class="abox"><div class="ag">';
  for (let i = 0; i < list.length; i += 6) h += `<div class="agrow">${list.slice(i, i + 6).map((a) => appCard(a)).join('')}</div>`;
  box.innerHTML = list.length ? h + '</div></div>' : '<h2>Все приложения</h2><p class="hint">Нет приложений для запуска</p>';
  rows = $$('.agrow', box).map((el, i) => ({ id: 'a' + i, el, items: $$('.f', el) }));
  if (!restoreFocus(position)) focus(0, 0);
}

/* ---------- погода: город по IP, прогноз met.no (Open-Meteo в этой сети заблокирован) ---------- */
let wx = jget('lc.wx', {});
const WX = (c) => (/thunder/.test(c) ? '⛈️' : /snow|sleet/.test(c) ? '❄️' : /rain|drizzle|shower/.test(c) ? '🌧️' : /fog/.test(c) ? '🌫️' : /clearsky/.test(c) ? (/night/.test(c) ? '🌙' : '☀️') : /fair|partly/.test(c) ? '⛅' : '☁️');
function paintTop() {
  const e = $('#wx'); if (!e) return;
  e.textContent = cfg.weather && wx.t !== undefined ? `${WX(wx.sym || '')} ${wx.t > 0 ? '+' : ''}${Math.round(wx.t)}°` : '';
  e.style.display = e.textContent ? '' : 'none';
}
function loadWeather(force) {
  if (!N || !cfg.weather) return;
  if (!force && wx.at && Date.now() - wx.at < 30 * 60000) return;
  const ask = () => N.fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${(+wx.lat).toFixed(3)}&lon=${(+wx.lon).toFixed(3)}`, 'wxData');
  if (wx.lat !== undefined && Date.now() - (wx.geoAt || 0) < 86400000) ask(); else N.fetch('https://ipwho.is/?fields=success,latitude,longitude,city', 'wxGeo');
  window.wxGeo = (t) => { try { const j = JSON.parse(t); if (j.success !== false && j.latitude !== undefined) { wx.lat = j.latitude; wx.lon = j.longitude; wx.city = j.city; wx.geoAt = Date.now(); jset('lc.wx', wx); ask(); } } catch {} };
  window.wxData = (t) => { try { const d = JSON.parse(t).properties.timeseries[0].data; wx.t = d.instant.details.air_temperature; wx.sym = ((d.next_1_hours || d.next_6_hours || {}).summary || {}).symbol_code || ''; wx.at = Date.now(); jset('lc.wx', wx); paintTop(); } catch {} };
}

/* ---------- значок «нет интернета» рядом со временем ---------- */
let netOn = true;
function paintNet() {
  let on = true; try { on = N ? N.online() : navigator.onLine; } catch {}
  $('#net').classList.toggle('hidden', on);
  const changedNetwork = netOn !== on;
  netOn = on;
  if (changedNetwork && mode === 'set') bindSet();
  if (on && changedNetwork) { loadWeather(true); if (mode === 'home') refreshData(); }
}

/* ---------- обновления: релизы на GitHub (лаунчер и Luma TV), установка APK через установщик Android ---------- */
const UPD_REPOS = { launcher: 'dmitrykirsh/luma-launcher', luma: 'dmitrykirsh/luma-tv' };
const UPD_NAMES = { launcher: 'Luma Launcher', luma: 'Luma TV' };
const UPD_APK_PREFIX = { launcher: 'Luma-Launcher', luma: 'Luma-TV' };
const upd = { launcher: { state: 'idle' }, luma: { state: 'idle' } };
const semParts = (v) => String(v || '').replace(/^v/i, '').split(/[.\-+]/).map((x) => parseInt(x, 10) || 0);
const semNewer = (a, b) => { const x = semParts(a), y = semParts(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const curVer = (id) => { try { return N ? (id === 'launcher' ? N.version() : N.pkgVersion('ws.luma.tv')) : ''; } catch { return ''; } };
let gi = 0;
const getText = (url) => new Promise(resolve => {
  const cb = 'gt' + ++gi;
  const finish = value => { clearTimeout(timer); delete window[cb]; resolve(value); };
  const timer = setTimeout(() => finish(''), 25000);
  window[cb] = finish;
  try { N.fetch(url, cb); } catch { finish(''); }
});
const updBusy = (u) => ['checking', 'downloading', 'installing'].includes(u.state);
const updRefresh = () => { if (mode === 'set' && $('#bdin')) bindSet(); };
function updApk(id, tag, candidates) {
  if (!/^v?\d+\.\d+\.\d+$/.test(tag)) return '';
  const path = '/' + UPD_REPOS[id] + '/releases/download/' + tag + '/';
  const expected = path + UPD_APK_PREFIX[id] + '-' + tag.replace(/^v/i, '') + '.apk';
  const files = [];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    try {
      const url = new URL(candidate, 'https://github.com');
      if (url.origin === 'https://github.com' && url.pathname.startsWith(path) && /\.apk$/i.test(url.pathname)) files.push(url);
    } catch {}
  }
  return (files.find(url => url.pathname === expected) || (files.length === 1 ? files[0] : null))?.href || '';
}
/** Последний релиз: сначала API GitHub, а если он недоступен или упёрся в лимит, страницы github.com (они часто открываются там, где API нет). */
async function latestRelease(id) {
  const repo = UPD_REPOS[id];
  for (let i = 0; i < 2; i++) {
    const t = await getText(`https://api.github.com/repos/${repo}/releases/latest`);
    try {
      const j = JSON.parse(t);
      if (j.tag_name) return { tag:j.tag_name, url:updApk(id, j.tag_name, (j.assets || []).map(a => a.browser_download_url)) };
    } catch {}
    if (i === 0) await new Promise((r) => setTimeout(r, 2500));
  }
  const page = await getText(`https://github.com/${repo}/releases/latest`), tag = (page.match(/expanded_assets\/([^"'?]+)/) || [])[1];
  if (!/^v?\d+\.\d+\.\d+$/.test(tag)) return null;
  const list = await getText(`https://github.com/${repo}/releases/expanded_assets/${tag}`);
  return { tag, url:updApk(id, tag, Array.from(list.matchAll(/href="([^"]+\.apk)"/gi), match => match[1])) };
}
async function updCheck(id) {
  const u = upd[id]; if (!N || !u || updBusy(u) || !curVer(id)) return;
  Object.assign(u, { state:'checking', err:'', url:'' });
  updRefresh();
  const r = await latestRelease(id).catch(() => null);
  u.at = Date.now();
  if (!r) { u.state = 'error'; u.err = 'нет связи с GitHub'; }
  else if (!semNewer(r.tag, curVer(id))) u.state = 'none';
  else if (!r.url) { u.state = 'error'; u.err = 'в новом выпуске не найден APK для этого приложения'; }
  else Object.assign(u, { state:'available', version:String(r.tag).replace(/^v/i, ''), url:r.url });
  updRefresh();
}
function updInstall(id, confirmedUrl = null) {
  const u = upd[id]; if (!N || !u?.url || !['available', 'needperm', 'error'].includes(u.state)) return;
  if (confirmedUrl !== null && confirmedUrl !== u.url) return;
  // Android may clear accessibility access when replacing the launcher APK.
  if (id === 'launcher' && confirmedUrl === null && N.homeKeyOn?.()) {
    const url = u.url;
    openMenu('Обновить Luma Launcher?', [
      { t:'Отмена' },
      { t:'Как обновить с компьютера', f: () => openMenu('Обновление с компьютера', [
        { t:'Понятно' }
      ], 'Откройте на компьютере github.com/dmitrykirsh/luma-launcher/releases/latest. Скачайте Luma-Launcher-Installer.zip, распакуйте и запустите Install-Luma-Launcher.bat. Выберите установку поверх текущей версии.') },
      { t:'Продолжить на ТВ', f: () => updInstall('launcher', url) }
    ], 'При установке с телевизора Android может отключить службу кнопки «Домой». Чтобы сохранить её, обновите лаунчер с компьютера через ADB.');
    return;
  }
  Object.assign(u, { state:'downloading', pct:0, err:'' });
  updRefresh();
  try { N.installUpdate(u.url, id); } catch {
    Object.assign(u, { state:'error', err:'не удалось запустить обновление' });
    updRefresh();
  }
}
function updResume() {
  let changed = false;
  for (const [id, u] of Object.entries(upd)) {
    if (u.state !== 'installing') continue;
    if (semNewer(u.version, curVer(id))) u.state = 'available';
    else Object.assign(u, { state:'none', at:Date.now(), url:'' });
    changed = true;
  }
  if (changed) updRefresh();
}
window.updState = (t) => { try { const s = JSON.parse(t), u = upd[s.id]; if (!u) return; u.state = s.state; if (s.pct != null) u.pct = s.pct; if (s.msg) u.err = s.msg; updRefresh(); } catch {} };
function updText(id) {
  const u = upd[id], cur = curVer(id);
  if (u.state === 'checking') return 'Проверяем обновления…';
  if (u.state === 'available') return `Доступна версия ${u.version}. OK: скачать и установить`;
  if (u.state === 'downloading') return `Скачиваем версию ${u.version}… ${u.pct || 0}%`;
  if (u.state === 'installing') return 'Открываем установщик, подтвердите установку на экране';
  if (u.state === 'needperm') return 'Нужно разрешение: включите установку из этого источника и нажмите OK ещё раз. Если страницы нет, запустите установщик ещё раз (он выдаёт это разрешение)';
  if (u.state === 'error') return 'Не получилось' + (u.err ? ': ' + u.err : '') + '. OK: повторить';
  if (u.state === 'none') return `Последняя версия · проверено в ${new Date(u.at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}`;
  return cur ? 'OK: проверить обновления' : '';
}
const updAny = () => Object.values(upd).some((u) => u.state === 'available');
const updSummary = () => `Launcher ${curVer('launcher')}` + (curVer('luma') ? ` · Luma TV ${curVer('luma')}` : '') + (updAny() ? ' · есть обновление' : '');
setTimeout(() => { if (!N) return; const run = () => { updCheck('launcher'); setTimeout(() => updCheck('luma'), 4000); }; run(); setInterval(run, 6 * 3600e3); }, 20000);

/* ---------- вызовы из оболочки ---------- */
window.lumaBack = () => {
  clearPress();
  if (finishAppMove(false)) return true;
  if (mode === 'menu') cancelMenu();
  else if (mode === 'set') setBack();
  else if (mode === 'all') closeAll();
  else if (R > 1 || pageY > 0) focusStart();
  return true;
};
window.lumaHome = () => {
  clearPress(); finishAppMove(false);
  if (mode === 'menu') cancelMenu();
  if (mode === 'set') closeSet();
  if (mode === 'all') closeAll();
  focusStart(); refreshData(); loadWeather(); paintNet();
};
/** Окно получило ввод (после возврата из другого приложения): заново ставим подсветку на текущий элемент. */
window.lumaFocus = () => { try { if (mode === 'home' || mode === 'set') focus(R, C); } catch {} };
window.lumaResume = () => {
  if (typeof updResume === 'function') updResume();
  paintNet();
  if (mode === 'set') {
    // Re-read the service and role after returning from Android settings.
    if (setPage === 'about') renderBody(true);
    else bindSet();
    return;
  }
  if (mode !== 'home') return;
  refreshData();
  loadWeather();
};

/* ---------- старт ---------- */
function tick() { const d = new Date(); setText($('#clock'), String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')); }
tick(); setInterval(tick, 20000);
setInterval(paintNet, 8000); addEventListener('online', paintNet); addEventListener('offline', paintNet);
const lastApps = jget('lc.apps', null);
const warm = N?.refreshHome && Array.isArray(lastApps?.apps) && lastApps.apps.length;
if (warm) {
  apps = lastApps.apps; lumaOn = !!lastApps.lumaOn;
  feedKey = JSON.stringify({ ...feed, at: undefined });
  buildReg();
} else readData();
paintTop(); paintNet(); loadWeather();
buildHome(); focusStart();
if (warm) refreshData();
requestAnimationFrame(() => requestAnimationFrame(() => { try { N && N.ready(); } catch {} }));
