const { app, BrowserWindow, webContents, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');
const base = process.env.IDLEHUB_TEST_DIR;
if (!base) throw new Error('IDLEHUB_TEST_DIR é obrigatório.');
fs.mkdirSync(base, { recursive: true });
const profile = fs.mkdtempSync(path.join(base, 'login-teste-'));
process.env.OVELHAOHB_USER_DATA = profile;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const respond = (_request, response) => {
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end('<html><body><form><input id="username" autocomplete="username"><input id="password" type="password"></form></body></html>');
};
const server = http.createServer(respond);
const otherServer = http.createServer(respond);
server.listen(0, '127.0.0.1', () => otherServer.listen(0, '127.0.0.1', () => app.whenReady().then(async () => {
  const encode = (value) => safeStorage.encryptString(value).toString('base64');
  const port = server.address().port;
  fs.writeFileSync(path.join(profile, 'games.json'), JSON.stringify([{
    id: '11111111-1111-4111-8111-111111111111', name: 'Teste', url: `http://127.0.0.1:${port}/`,
    username: encode('usuario-teste'), password: encode('senha-teste'), color: '#8b5cf6', keepActive: true
  }]));
  require('../src/main');
  const until = async (predicate) => {
    for (let i = 0; i < 120; i++) {
      const result = await predicate();
      if (result) return result;
      await sleep(100);
    }
    throw new Error('Tempo esgotado no teste de login.');
  };
  const win = await until(() => BrowserWindow.getAllWindows()[0]);
  await until(() => win.webContents.executeJavaScript('document.querySelector(".game-item") !== null').catch(() => false));
  await win.webContents.executeJavaScript('document.querySelector(".game-item").click()');
  const guest = await until(() => webContents.getAllWebContents().find((c) => c.getType() === 'webview' && c.getURL().startsWith(`http://127.0.0.1:${port}/`)));
  await until(() => guest.executeJavaScript('document.readyState === "complete" && !!document.querySelector("#username")').catch(() => false));
  guest.focus();
  guest.sendInputEvent({ type: 'mouseDown', x: 20, y: 20, button: 'left', clickCount: 1 });
  guest.sendInputEvent({ type: 'mouseUp', x: 20, y: 20, button: 'left', clickCount: 1 });
  await until(() => win.webContents.executeJavaScript('!document.querySelector("#loginSuggestion").classList.contains("hidden")'));
  assert.equal(await win.webContents.executeJavaScript('document.querySelector("#suggestedUsername").textContent'), 'usuario-teste');
  assert.equal(await guest.executeJavaScript('document.querySelector("#password").value'), '', 'A senha só pode ser preenchida após escolher a sugestão.');
  const button = await win.webContents.executeJavaScript('(() => { const r = document.querySelector("#useSavedLogin").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()');
  win.webContents.sendInputEvent({ type: 'mouseDown', ...button, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', ...button, button: 'left', clickCount: 1 });
  await until(() => guest.executeJavaScript('document.querySelector("#password").value === "senha-teste"'));
  assert.equal(await guest.executeJavaScript('document.querySelector("#username").value'), 'usuario-teste');
  await guest.loadURL(`http://127.0.0.1:${otherServer.address().port}/`);
  guest.focus();
  guest.sendInputEvent({ type: 'mouseDown', x: 20, y: 20, button: 'left', clickCount: 1 });
  guest.sendInputEvent({ type: 'mouseUp', x: 20, y: 20, button: 'left', clickCount: 1 });
  await sleep(500);
  assert.equal(await win.webContents.executeJavaScript('document.querySelector("#loginSuggestion").classList.contains("hidden")'), true, 'Outra origem não deve receber sugestão.');
  assert.equal(await guest.executeJavaScript('document.querySelector("#password").value'), '');
  console.log('OK: sugestão por foco, senha apenas após seleção, preenchimento e bloqueio em outra origem.');
  server.close();
  otherServer.close();
  app.exit(0);
}).catch((error) => { console.error(error); server.close(); otherServer.close(); app.exit(1); })));
