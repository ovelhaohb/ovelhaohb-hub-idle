const { app, BrowserWindow, webContents } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');
const base = process.env.IDLEHUB_TEST_DIR;
if (!base) throw new Error('IDLEHUB_TEST_DIR é obrigatório.');
fs.mkdirSync(base, { recursive: true });
const profile = fs.mkdtempSync(path.join(base, 'endereco-teste-'));
process.env.OVELHAOHB_USER_DATA = profile;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = http.createServer((request, response) => {
  response.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'public, max-age=3600' });
  response.end(`<html><body>${request.url}</body></html>`);
});
server.listen(0, '127.0.0.1', () => app.whenReady().then(async () => {
  const url = `http://127.0.0.1:${server.address().port}`;
  fs.writeFileSync(path.join(profile, 'games.json'), JSON.stringify([{
    id: '11111111-1111-4111-8111-111111111111', name: 'Teste', url: `${url}/inicio`, color: '#8b5cf6', keepActive: true
  }]));
  require('../src/main');
  const until = async (predicate) => {
    for (let i = 0; i < 120; i++) {
      const result = await predicate();
      if (result) return result;
      await sleep(100);
    }
    throw new Error('Tempo esgotado no teste.');
  };
  const win = await until(() => BrowserWindow.getAllWindows()[0]);
  await until(() => win.webContents.executeJavaScript('!!document.querySelector(".game-item")').catch(() => false));
  await win.webContents.executeJavaScript('document.querySelector(".game-item").click()');
  const guest = await until(() => webContents.getAllWebContents().find((c) => c.getType() === 'webview' && c.getURL().endsWith('/inicio')));
  await until(() => guest.executeJavaScript('document.readyState === "complete"').catch(() => false));
  await guest.session.cookies.set({ url, name: 'sessao-teste', value: 'preservada' });
  const changeAddress = (value) => win.webContents.executeJavaScript(`(() => { const input = document.querySelector('#addressText'); input.focus(); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })()`);
  await changeAddress(`${url}/outro`);
  await until(() => guest.getURL().endsWith('/outro'));
  await changeAddress('javascript:alert(1)');
  await sleep(250);
  assert.equal(guest.getURL(), `${url}/outro`, 'Protocolos não HTTP devem ser recusados');
  await win.webContents.executeJavaScript('window.drakoria.clearCache()');
  const cookies = await guest.session.cookies.get({ url, name: 'sessao-teste' });
  assert.equal(cookies[0]?.value, 'preservada', 'Limpar cache não deve apagar cookies');
  assert.equal(fs.existsSync(path.join(profile, 'cache-maintenance.json')), true, 'Limpeza inicial deve ser registrada');
  console.log('OK: navegação por endereço, bloqueio de protocolo inseguro e limpeza de cache sem apagar cookie.');
  server.close();
  app.exit(0);
}).catch((error) => { console.error(error); server.close(); app.exit(1); }));
