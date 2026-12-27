'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const read = (name) => fs.readFileSync(path.join(__dirname, '../app/src/main/assets', name), 'utf8');
const appSource = read('app.js').split('/* ---------- старт ---------- */')[0];
const settingsSource = read('settings.js').split('/* ---------- синхронизация раскладки через Google Drive')[0];

function launcher() {
  const calls = [], handlers = new Map(), timers = new Map(), intervals = new Map();
  let next = 0;
  const doc = { hidden: false, querySelectorAll: () => [], addEventListener: (event, handler) => handlers.set(event, handler) };
  const context = vm.createContext({
    Native: { openLuma: (...args) => calls.push(args) }, window: {}, document: doc, addEventListener() {},
    localStorage: { getItem: () => null, setItem() {} },
    setTimeout(fn) { timers.set(++next, fn); return next; }, clearTimeout(id) { timers.delete(id); },
    setInterval(fn) { intervals.set(++next, fn); return next; }, clearInterval(id) { intervals.delete(id); }
  });
  vm.runInContext(appSource + '\n' + settingsSource, context);
  const run = (code) => vm.runInContext(code, context);
  const key = (type, value) => handlers.get(type)({ key: value, repeat: false, preventDefault() {} });
  return { calls, run, key, timers, intervals, context };
}

test('launcher updates warn before risking an active Home service and keep Cancel first', () => {
  const {run, calls} = launcher();
  run(`let dialog;
    Native.homeKeyOn = () => true;
    Native.installUpdate = (...args) => Native.openLuma(...args);
    openMenu = (title, opts, help) => {dialog={title,opts,help}};
    Object.assign(upd.launcher, {state:'available', url:'launcher.apk'});
    updInstall('launcher')`);
  assert.match(run('dialog.help'), /Домой/);
  assert.equal(run('dialog.opts[0].t'),'Отмена');
  run('dialog.opts[1].f()');
  assert.match(run('dialog.help'), /Installer\.zip/);
  assert.equal(calls.length, 0);
  run("updInstall('launcher'); upd.launcher.url = 'new.apk'; dialog.opts[2].f()");
  assert.equal(calls.length, 0);
  run("updInstall('launcher'); dialog.opts[2].f(); dialog.opts[2].f()");
  assert.deepEqual(calls, [['new.apk','launcher']]);
  run("Object.assign(upd.luma, {state:'available', url:'tv.apk'}); updInstall('luma')");
  assert.deepEqual(calls[1], ['tv.apk','luma']);
});

test('HOME role alone never implies a working button and returning from settings refreshes state', () => {
  const {run} = launcher();
  run(`let dialog, detail = 0, service = false, refreshed = false;
    Native.isDefaultHome = () => true;
    Native.homeKeyOn = () => service;
    Native.openLauncherInfo = () => ++detail;
    openMenu = (title, opts, help) => {dialog={title,opts,help}};
    const button = () => modelsFor('about').find(m => m.key === 'hkey');
    button().f(); dialog.opts[1].f();`);
  assert.equal(run('detail'),1);
  assert.match(run('button().sub'), /не подключена/);
  run("service=true; mode='set'; setPage='about'; paintNet = () => {}; renderBody = keep => { refreshed = keep }; window.lumaResume()");
  assert.equal(run('refreshed'),true);
  assert.equal(run('button().val'),'Включено');
});

test('launcher routes typed and legacy title IDs as strings and separates Watch and Details', () => {
  const { calls, run } = launcher();
  run(`lumaOn = true; feed = { sections: { tm0: { items: [
    { id: 'tmdb:movie:37', name: 'Фильм' }, { id: 'tmdb:9', name: 'Фильм из старой библиотеки' },
    { id: 'ao:series', name: 'Аниме' }, { id: 123, name: 'Фильм Luma' },
    { id: 'vk:-10_20', name: 'Видео VK' }
  ] } } }; buildReg();
  for (const item of REG['l:tm0'].items) { item.play(); item.more?.(); }
  REG['l:tm0'].items[0].act();`);
  assert.deepEqual(calls, [
    ['tmdb:movie:37', true], ['tmdb:movie:37', false], ['tmdb:9', true], ['tmdb:9', false],
    ['ao:series', true], ['ao:series', false], ['123', true], ['123', false],
    ['vk:-10_20', true], ['tmdb:movie:37', false]
  ]);
});

test('hero does not auto-advance on a focused action and OK uses the slide captured at key down', () => {
  const { calls, run, key, intervals } = launcher();
  run(`rows = [{ id: 'hero', items: [{ dataset: { a: 'hero:play' } }] }];
    HERO.items = [{ play: () => N.openLuma('first', true) }, { play: () => N.openLuma('second', true) }];
    kickHero();`);
  [...intervals.values()].at(-1)();
  assert.equal(run('HERO.i'), 0);
  key('keydown', 'Enter');
  run('HERO.i = 1');
  key('keyup', 'Enter');
  assert.deepEqual(calls, [['first', true]]);
  key('keyup', 'Enter');
  assert.equal(calls.length, 1);
});

test('pinning a new package preserves dormant app ordering and empty favorites stay empty', () => {
  const { run } = launcher();
  run(`apps = [{ p: 'a', l: 'A' }, { p: 'b', l: 'B' }, { p: 'new', l: 'New' }];
    cfg.apps = { order: ['a', 'b', 'absent'], pin: { a: 1 } };
    pinApp(apps[2], true);`);
  assert.equal(run('cfg.apps.order.join()'), 'a,new,b,absent');
  assert.equal(run('pinned().map(x => x.p).join()'), 'a,new');
  run('pinApp(apps[0], false); pinApp(apps[2], false);');
  assert.equal(run('pinned().length'), 0);
  assert.match(run(`appDockHtml('dock')`), /Все приложения.*app-row-empty/);
  assert.doesNotMatch(run(`appDockHtml('dock')`), /data-focus-key="app:/);
});

test('moving a favorite uses a draft and restores focus to its package across rows', () => {
  const { run } = launcher();
  run(`apps = [{ p: 'a', l: 'A' }, { p: 'b', l: 'B' }, { p: 'c', l: 'C' }];
    cfg.apps = { order: ['a', 'b', 'c'], pin: { a: 1, c: 1 } };
    appMove = { app: apps[0], order: installedAppOrder() };
    moveApp(apps[0], 1);
    const old = { row: 'r1', key: 'app:a', c: 0 };
    rows = [{ id: 'r1', items: [{ dataset: { focusKey: 'app:c' } }] }, { id: 'r2', items: [{ dataset: { focusKey: 'app:a' } }] }];
    focus = (row, column) => { R = row; C = column; }; restoreFocus(old);`);
  assert.equal(run('cfg.apps.order.join()'), 'a,b,c');
  assert.equal(run('appMove.order.join()'), 'c,b,a');
  assert.equal(run('elementKey(selectedElement())'), 'app:a');
  assert.equal(run('R'), 1);
});

test('immediately entering the next settings section cannot activate the previous section', () => {
  const { run, timers } = launcher();
  run(`setPage = 'home'; zone = 'side';
    focus = (row, col) => { R = row; C = col; };
    renderBody = () => { bodyRows = [{ id: setPage, items: [{ dataset: { focusKey: setPage } }] }]; };
    renderBody(false); setFocused({ _sec: 'banner' });`);
  const pending = run('bodyT');
  assert.ok(timers.has(pending));
  run('toBody()');
  assert.equal(timers.has(pending), false);
  assert.equal(run('elementKey(selectedElement())'), 'banner');
  assert.equal(run('zone'), 'body');
});

test('only one HOME refresh runs, and a new publication time alone does not redraw', () => {
  const { run } = launcher();
  run(`let redraws = 0, requests = [];
    rebuild = () => ++redraws;
    Native.refreshHome = (channels, id) => requests.push(id);
    refreshData(); refreshData();
    window.lumaDataReady(1, JSON.stringify({feed:{v:2, at:1, cont:[]}, lumaOn:true}));
    refreshData();
    window.lumaDataReady(1, JSON.stringify({lumaOn:false}));
    window.lumaDataReady(2, JSON.stringify({feed:{v:2, at:2, cont:[]}}));`);
  assert.equal(run('requests.join()'), '1,2');
  assert.equal(run('redraws'), 1);
  assert.equal(run('lumaOn'), true);
  run(`refreshData(); window.lumaDataReady(3, JSON.stringify({lumaOn:false}));`);
  assert.equal(run('redraws'), 2);
});

test('an in-flight response cannot replace the menu or the target of an OK press', () => {
  const { run } = launcher();
  run(`let redraws = 0;
    rebuild = () => ++redraws; Native.refreshHome = () => {};
    refreshData(); mode = 'menu';
    window.lumaDataReady(1, '{}');
    mode = 'home'; resumeRefresh(); press = {};
    window.lumaDataReady(2, '{}');`);
  assert.equal(run('redraws'), 0);
  run(`press = null; resumeRefresh(); window.lumaDataReady(3, '{"lumaOn":true}');`);
  assert.equal(run('redraws'), 1);
  assert.equal(run('pendingRefresh'), false);
});

test('removing a title stays in Continue even if the same item exists in Favorites', () => {
  const { run } = launcher();
  run(`rows = [{id:'cont',items:[{dataset:{focusKey:'luma:20'}}]},
    {id:'favs',items:[{dataset:{focusKey:'luma:10'}}]}];
    focus = (row, column) => { R = row; C = column; };
    restoreFocus({row:'cont',key:'luma:10',c:0});`);
  assert.equal(run('elementKey(selectedElement())'), 'luma:20');
});

test('all apps uses the rendered row height and scrolls the fifth row into view', () => {
  const {run} = launcher();
  run(`const grid = {style:{}}, box = {}, cells = Array.from({length:5}, () => ({
    offsetHeight:214, cell:{dataset:{}, classList:{add(){},remove(){}},focus(){}}
  }));
  document.querySelector = s => s==='#all' ? box : grid;
  box.querySelectorAll = () => cells;
  for (const row of cells) row.querySelectorAll = () => [row.cell];
  mode='all'; renderAll(); focus(3,0);`);
  assert.equal(run('grid.style.transform'), 'translate3d(0,0px,0)');
  run('focus(4,0)');
  assert.equal(run('grid.style.transform'), 'translate3d(0,-214px,0)');
});

test('repeating OK opens one menu and never launches the app on release', () => {
  const {run,key} = launcher();
  run(`let opened=0, launched=0;
    rows=[{id:'dock',items:[{dataset:{i:0}}]}];
    ACTS=[{menu:()=>opened++,go:()=>launched++}];`);
  key('keydown','Enter');
  run('press.hold(); press.hold()');
  key('keyup','Enter');
  assert.equal(run('opened'),1);
  assert.equal(run('launched'),0);
  assert.equal(run('press'),null);
});
