// Runs in Electron's isolated, sandboxed world; no API is exposed to the page.
const { ipcRenderer } = require('electron');

let focusedLogin = null;

function isLoginField(field) {
  if (!(field instanceof HTMLInputElement) || field.disabled || field.readOnly) return false;
  if (field.type === 'password') return field.autocomplete !== 'new-password';
  if (!['text', 'email'].includes(field.type)) return false;
  if (field.autocomplete === 'username') return true;
  const scope = field.form || field.closest('dialog, section, main') || document;
  return Boolean(scope.querySelector('input[type="password"]')) &&
    /user|login|email|conta|usu[aá]rio/i.test([field.name, field.id, field.type, field.autocomplete, field.placeholder].join(' '));
}

function offer(event) {
  const field = event.target;
  if (!event.isTrusted) return;
  if (!isLoginField(field)) {
    ipcRenderer.sendToHost('login:hide');
    return;
  }
  focusedLogin = field;
  const rect = field.getBoundingClientRect();
  ipcRenderer.sendToHost('login:focus', { left: rect.left, bottom: rect.bottom, width: rect.width });
}

window.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('focusin', offer, true);
  document.addEventListener('click', offer, true);
  document.addEventListener('scroll', () => ipcRenderer.sendToHost('login:hide'), true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') ipcRenderer.sendToHost('login:hide');
  }, true);
});

ipcRenderer.on('login:fill', (_event, payload) => {
  if (!payload || location.origin !== payload.origin || !focusedLogin?.isConnected || !isLoginField(focusedLogin)) return;
  const scope = focusedLogin.form || focusedLogin.closest('dialog, section, main') || document;
  const fields = [...scope.querySelectorAll('input:not([disabled]):not([readonly])')];
  const password = fields.find((field) => field.type === 'password' && field.autocomplete !== 'new-password');
  const user = fields.find((field) => field.autocomplete === 'username') ||
    fields.find((field) => ['text', 'email'].includes(field.type) && /user|login|email|conta|usu[aá]rio/i.test([field.name, field.id, field.type, field.placeholder].join(' '))) ||
    (focusedLogin.type !== 'password' ? focusedLogin : null);
  const setValue = (field, value) => {
    if (!field || !value) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  const changedUser = setValue(user, payload.username);
  const changedPassword = setValue(password, payload.password);
  ipcRenderer.sendToHost('login:filled', Boolean(changedUser || changedPassword));
});
