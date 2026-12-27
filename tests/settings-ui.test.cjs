'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function setup() {
  const context = vm.createContext({
    window: {}, document: { addEventListener() {} }, setTimeout() {}, setInterval() {},
    N: { driveState: () => '{"connected":false}', driveConnect() {}, driveConnectCancel() {} },
    cfg: { hero: false, view: 'simple' }, isSimple: () => true,
    tv: { channels: [], next: [] }, wx: {}, netOn: true, mode: 'home',
    curVer: () => '', upd: { launcher: {} }, UPD_NAMES: { launcher: 'Launcher' },
    esc: s => String(s), openCodeBox() {}, menu: null, openMenu(title, choices) { context.menu = choices; }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/src/main/assets/settings.js'), 'utf8'), context);
  return source => vm.runInContext(source, context);
}

test('settings summarize disabled banner and format row counts', () => {
  const run = setup();
  assert.equal(run("sideSub('banner')"), 'Выключен');
  assert.equal(run("cfg.hero = true; sideSub('banner')"), 'Тренд недели');
  assert.equal(run("[1, 4, 11, 12, 21].map(n => settingCount(n, 'ряд', 'ряда', 'рядов')).join(', ')"), '1 ряд, 4 ряда, 11 рядов, 12 рядов, 21 ряд');
});

test('connection state stays current without rebuilding the section', () => {
  const run = setup();
  run("const network = modelsFor('net').find(row => row.key === 'net')");
  assert.match(run('inner(network)'), /class="val ok">Есть/);
  assert.match(run('netOn = false; inner(network)'), /class="val bad">Нет/);
});

test('failed account connection and missing device code are visible and retryable', () => {
  const run = setup();
  run("const connect = modelsFor('data').find(row => row.key === 'drconn'); connect.f()");
  run("window.lumaDriveConnected(JSON.stringify({ error: 'NETWORK' }))");
  assert.match(run('subOf(connect)'), /Нет связи/);
  run("connect.f(); window.lumaDriveCode('{}')");
  assert.equal(run('DR.connecting'), false);
  assert.match(run('subOf(connect)'), /Не получилось/);
  run("connect.f(); driveCancelConnect()");
  assert.equal(run('DR.connecting'), false);
  assert.equal(run('DR.msg'), '');
});

test('reset and cloud deletion start with cancel focused', () => {
  const run = setup();
  run("N.driveState = () => JSON.stringify({ connected: true })");
  for (const [section, key] of [['data', 'droff'], ['data', 'drwipe'], ['about', 'reset']]) {
    run(`modelsFor('${section}').find(row => row.key === '${key}').f()`);
    assert.equal(run('menu[0].t'), 'Отмена');
    assert.equal(run('typeof menu[1].f'), 'function');
  }
});
