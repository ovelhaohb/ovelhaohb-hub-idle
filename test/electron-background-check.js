// Integration check: run with Electron against an isolated, disposable profile.
const { app, BrowserWindow, webContents } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const base = process.env.IDLEHUB_TEST_DIR;
if (!base) throw new Error('IDLEHUB_TEST_DIR é obrigatório.');
fs.mkdirSync(base, { recursive: true });
const profile = fs.mkdtempSync(path.join(base, 'perfil-teste-'));
process.env.OVELHAOHB_USER_DATA = profile;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = http.createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end(`<html><body><script>
    sessionStorage.loads = String(Number(sessionStorage.loads || 0) + 1);
    window.ticks = 0;
    setInterval(() => window.ticks++, 200);
  </script>Teste isolado</body></html>`);
});

server.listen(0, '127.0.0.1', () => {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  fs.writeFileSync(path.join(profile, 'games.json'), JSON.stringify([
    { id: '11111111-1111-4111-8111-111111111111', name: 'Teste A', url: `${baseUrl}/a`, color: '#8b5cf6', keepActive: true },
    { id: '22222222-2222-4222-8222-222222222222', name: 'Teste B', url: `${baseUrl}/b`, color: '#8b5cf6', keepActive: true }
  ]));
  require('../src/main');
  app.whenReady().then(async () => {
    const until = async (check) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const value = await check();
        if (value) return value;
        await delay(100);
      }
      throw new Error('Tempo esgotado aguardando o teste.');
    };
    const win = await until(() => BrowserWindow.getAllWindows()[0]);
    console.log('Janela aberta; aguardando jogos.');
    await until(() => win.webContents.executeJavaScript('document.querySelectorAll(".game-item").length === 2').catch(() => false));
    await win.webContents.executeJavaScript('document.querySelectorAll(".game-item")[0].click()');
    const first = await until(() => webContents.getAllWebContents().find((c) => c.getType() === 'webview' && c.getURL().endsWith('/a')));
    await until(() => first.executeJavaScript('document.readyState === "complete"').catch(() => false));
    await win.webContents.executeJavaScript('document.querySelectorAll(".game-item")[1].click()');
    const second = await until(() => webContents.getAllWebContents().find((c) => c.getType() === 'webview' && c.getURL().endsWith('/b')));
    await until(() => second.executeJavaScript('document.readyState === "complete"').catch(() => false));
    const beforeA = await first.executeJavaScript('Number(sessionStorage.loads)');
    const beforeB = await second.executeJavaScript('Number(sessionStorage.loads)');
    console.log('Jogos carregados; verificando Ctrl+R.');
    win.webContents.focus();
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'R', modifiers: ['control'] });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'R', modifiers: ['control'] });
    await until(async () => (await second.executeJavaScript('Number(sessionStorage.loads)').catch(() => 0)) > beforeB);
    assert.equal(await first.executeJavaScript('Number(sessionStorage.loads)'), beforeA, 'A aba inativa não deve recarregar');
    assert.equal(await second.executeJavaScript('Number(sessionStorage.loads)'), beforeB + 1, 'Só a aba ativa deve recarregar');
    console.log('Recarga isolada confirmada; minimizando.');
    await delay(500);
    const beforeTicks = await Promise.all([first, second].map((c) => c.executeJavaScript('window.ticks')));
    win.minimize();
    await delay(2500);
    const after = await Promise.all([first, second].map((c) => c.executeJavaScript('({ ticks: window.ticks, visibility: document.visibilityState })')));
    console.log('Antes:', beforeTicks, 'Depois:', after);
    after.forEach((result, i) => {
      assert.equal(result.visibility, 'visible', `Jogo ${i + 1}: visibilidade após minimizar`);
      assert.ok(result.ticks > beforeTicks[i] + 2, `Jogo ${i + 1}: temporizador após minimizar`);
    });
    console.log('OK: Ctrl+R atualiza apenas a aba ativa; as duas abas mantêm visibilidade e temporizadores ao minimizar.');
    server.close();
    app.exit(0);
  }).catch((error) => {
    console.error(error);
    server.close();
    app.exit(1);
  });
});
