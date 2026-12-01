const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('package aponta para uma entrada existente', () => {
  const packageJson = JSON.parse(read('package.json'));
  const packageLock = JSON.parse(read('package-lock.json'));
  assert.ok(fs.existsSync(path.join(root, packageJson.main)));
  assert.equal(packageLock.version, packageJson.version);
  assert.equal(packageLock.packages[''].version, packageJson.version);
});

test('janela principal mantém isolamento e sandbox', () => {
  const main = read('src/main.js');
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /assertHubSender\(event\)/);
});

test('F5 recarrega sem cache com foco no hub ou no jogo', () => {
  const main = read('src/main.js');
  const renderer = read('src/renderer/app.js');
  assert.match(main, /reloadShortcut\(input/);
  assert.match(main, /contents\.reloadIgnoringCache\(\)/);
  assert.match(renderer, /onGameReloadRequest/);
  assert.match(renderer, /view\.reloadIgnoringCache\(\)/);
});

test('proteção de navegação e modo econômico estão conectados', () => {
  const main = read('src/main.js');
  const renderer = read('src/renderer/app.js');
  assert.match(main, /attachGameNavigation\(contents, \{/);
  assert.match(main, /require\('\.\/lib\/game-navigation'\)/);
  assert.match(renderer, /state\.settings\.memorySaverEnabled/);
  assert.match(renderer, /inactiveView\.remove\(\)/);
});

test('categorias, estados e dupla salva estão disponíveis', () => {
  const main = read('src/main.js');
  const renderer = read('src/renderer/app.js');
  assert.match(main, /category: String\(input\.category/);
  assert.match(renderer, /function renderCategoryFilter\(\)/);
  assert.match(renderer, /function setGameStatus\(gameId, status\)/);
  assert.match(renderer, /split-partner:/);
});

test('histórico e retorno manual para versões anteriores estão expostos', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  assert.match(main, /function recordUpdateStatus\(status\)/);
  assert.match(main, /updates:open-releases/);
  assert.match(preload, /getUpdateHistory/);
  assert.match(preload, /openPreviousVersions/);
});

test('webviews negam permissões por padrão', () => {
  const main = read('src/main.js');
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /callback\(canUseClipboard/);
});

test('IdleHub mantém grupos e remove recursos de monitoramento que causavam carga extra', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const renderer = read('src/renderer/app.js');
  assert.match(main, /groups:save/);
  assert.match(main, /did-fail-load/);
  assert.doesNotMatch(main, /monitors:save/);
  assert.doesNotMatch(main, /games:diagnostics/);
  assert.doesNotMatch(preload, /getDiagnostics/);
  assert.doesNotMatch(renderer, /renderActivity/);
  assert.match(preload, /listGroups/);
});

test('atalhos de troca de jogo funcionam também com foco no webview', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const renderer = read('src/renderer/app.js');
  assert.match(main, /games:switch-request/);
  assert.match(main, /input\.key === 'PageDown'/);
  assert.match(preload, /onGameSwitchRequest/);
  assert.match(renderer, /function switchGame\(direction\)/);
  assert.match(renderer, /window\.drakoria\.onGameSwitchRequest/);
});

test('a identidade do produto é IdleHub', () => {
  const packageJson = JSON.parse(read('package.json'));
  const html = read('src/renderer/index.html');
  assert.equal(packageJson.name, 'idlehub');
  assert.equal(packageJson.build.productName, 'IdleHub');
  assert.match(html, /by ovelhaohb/);
});

test('backup sem senha não leva dados de integrações externas', () => {
  const main = read('src/main.js');
  assert.match(main, /function backupSettings\(includeSecrets\)/);
  assert.match(main, /discordWebhook: includeSecrets \? settings\.discordWebhook : ''/);
  assert.match(main, /telegramBotToken: includeSecrets \? settings\.telegramBotToken : ''/);
});
