const $ = (selector) => document.querySelector(selector);
const colors = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef476f'];

const state = { games: [], groups: [], activeId: null, splitId: null, selectedColor: colors[0], passwordVisible: false, recovery: new Map(), statuses: new Map(), search: '', category: '', reminders: [], companion: { tasks: [], links: [] }, settings: { analyticsEnabled: true, memorySaverEnabled: false, hardReloadShortcut: 'both', alertsEnabled: true } };
const els = {
  list: $('#gameList'), count: $('#gameCount'), welcome: $('#welcome'), toolbar: $('#toolbar'),
  stack: $('#webviewStack'), address: $('#addressText'), dialog: $('#gameDialog'), form: $('#gameForm'),
  popover: $('#loginPopover'), loading: $('#loadingBar'), toast: $('#toast'), reminderDialog: $('#reminderDialog')
};

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
}

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function safeIconUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
}

function iconSource(game) {
  if (domain(game.url) === 'jogo.drakoriaidle.com.br') return 'assets/drakoria-favicon.png';
  return safeIconUrl(game.icon);
}

function activeGame() { return state.games.find((game) => game.id === state.activeId); }

function renderList() {
  els.count.textContent = state.games.length;
  const search = state.search.trim().toLocaleLowerCase('pt-BR');
  const games = [...state.games]
    .filter((game) => !state.category || game.category === state.category)
    .filter((game) => !search || `${game.name} ${domain(game.url)} ${game.category || ''}`.toLocaleLowerCase('pt-BR').includes(search))
    .sort((first, second) => Number(second.favorite) - Number(first.favorite) || first.name.localeCompare(second.name, 'pt-BR'));
  els.list.replaceChildren(...games.map((game) => {
    const item = document.createElement('button');
    item.className = `game-item${game.id === state.activeId ? ' active' : ''}`;
    item.dataset.id = game.id;
    const status = state.statuses.get(game.id) || 'idle';
    item.innerHTML = `<span class="active-line"></span><span class="game-avatar" style="background:linear-gradient(135deg,${game.color},${game.color}88)"></span><span class="game-meta"><strong></strong><small></small></span><span class="game-state ${status}"></span>`;
    item.title = `Estado: ${{ idle: 'não carregado', loading: 'carregando', online: 'online', error: 'erro', sleeping: 'economizando memória' }[status] || status}`;
    const avatar = item.querySelector('.game-avatar');
    const icon = iconSource(game);
    if (icon) {
      const image = document.createElement('img');
      image.src = icon;
      image.alt = '';
      image.addEventListener('error', () => { avatar.textContent = initials(game.name); });
      avatar.appendChild(image);
    } else {
      avatar.textContent = initials(game.name);
    }
    const name = item.querySelector('strong');
    name.dataset.favorite = game.favorite ? '★' : '';
    name.textContent = game.name;
    item.querySelector('small').textContent = game.category ? `${game.category} · ${domain(game.url)}` : domain(game.url);
    item.addEventListener('click', () => openGame(game.id));
    return item;
  }));
}

function renderCategoryFilter() {
  const select = $('#categoryFilter');
  const categories = [...new Set(state.games.map((game) => game.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  select.replaceChildren(Object.assign(document.createElement('option'), { value: '', textContent: 'Todas as categorias' }), ...categories.map((category) => Object.assign(document.createElement('option'), { value: category, textContent: category })));
  if (categories.includes(state.category)) select.value = state.category;
  else state.category = '';
}

function renderGroups() {
  const select = $('#gameGroup');
  if (select) select.replaceChildren(Object.assign(document.createElement('option'), { value: '', textContent: 'Sem grupo' }), ...state.groups.map((group) => Object.assign(document.createElement('option'), { value: group.id, textContent: group.name })));
  const list = $('#groupList');
  if (!list) return;
  list.replaceChildren(...state.groups.map((group) => {
    const row = document.createElement('div'); row.className = 'companion-row';
    const label = document.createElement('span'); label.textContent = group.name;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×';
    remove.onclick = async () => { await window.drakoria.deleteGroup(group.id); state.groups = await window.drakoria.listGroups(); state.games = await window.drakoria.listGames(); renderGroups(); renderList(); };
    row.append(label, remove); return row;
  }));
}

function setGameStatus(gameId, status) {
  state.statuses.set(gameId, status);
  renderList();
}

function setLoading(loading) {
  els.loading.className = `loading-bar ${loading ? 'loading' : 'done'}`;
  if (!loading) setTimeout(() => els.loading.className = 'loading-bar', 300);
}

function updateMuteButton() {
  const game = activeGame();
  const button = $('#mute');
  if (!button || !game) return;
  button.textContent = game.muted ? '🔇' : '🔊';
  button.setAttribute('aria-label', game.muted ? 'Ativar som da aba' : 'Silenciar aba');
  button.title = game.muted ? 'Ativar som da aba' : 'Silenciar aba';
}

function updateFavoriteButton() {
  const game = activeGame();
  const button = $('#favorite');
  if (!button || !game) return;
  button.textContent = game.favorite ? '★' : '☆';
  button.setAttribute('aria-label', game.favorite ? 'Remover dos favoritos' : 'Favoritar jogo');
  button.title = game.favorite ? 'Remover dos favoritos' : 'Favoritar jogo';
}

function updateZoomControls() {
  const game = activeGame();
  const button = $('#zoomReset');
  if (button) button.textContent = `${Math.round((game?.zoomFactor || 1) * 100)}%`;
}

function updateMobileModeButton() {
  const button = $('#mobileMode');
  const mobileMode = Boolean(activeGame()?.mobileMode);
  button.classList.toggle('mobile-mode-active', mobileMode);
  button.title = mobileMode ? 'Usar layout desktop' : 'Usar layout mobile';
  button.setAttribute('aria-label', button.title);
}

function applyGameDisplayMode(view, game) {
  // Alguns jogos vinculam a sessão ao user-agent. O viewport físico já aciona
  // o layout responsivo sem trocar a identidade do navegador ou a sessão.
  view.classList.toggle('mobile-view', Boolean(game?.mobileMode));
}

async function toggleMobileMode() {
  const game = activeGame();
  const view = currentView();
  if (!game || !view) return;
  const mobileMode = !game.mobileMode;
  try {
    const saved = await saveGameChanges(game, { mobileMode });
    applyGameDisplayMode(view, saved);
    updateMobileModeButton();
    showToast(mobileMode ? 'Layout mobile ativado' : 'Layout desktop ativado');
  } catch {
    showToast('Não foi possível alterar o layout');
  }
}

async function changeZoom(delta = 0, reset = false) {
  const game = activeGame();
  const view = currentView();
  if (!game || !view) return;
  const zoomFactor = reset ? 1 : Math.max(0.5, Math.min(2, Math.round(((game.zoomFactor || 1) + delta) * 100) / 100));
  try {
    view.setZoomFactor(zoomFactor);
    await saveGameChanges(game, { zoomFactor });
    updateZoomControls();
    showToast(`Zoom: ${Math.round(zoomFactor * 100)}%`);
  } catch { showToast('Não foi possível alterar o zoom'); }
}

async function saveGameChanges(game, changes) {
  const saved = await window.drakoria.saveGame({ ...game, ...changes });
  const index = state.games.findIndex((entry) => entry.id === saved.id);
  if (index >= 0) state.games[index] = saved;
  return saved;
}

function currentGame(id) {
  return state.games.find((game) => game.id === id);
}

function sameOrigin(first, second) {
  try { return new URL(first).origin === new URL(second).origin; } catch { return false; }
}

let loginSuggestionRequest = 0;
let suggestedGameId = null;
function hideLoginSuggestion() {
  loginSuggestionRequest++;
  suggestedGameId = null;
  $('#loginSuggestion').classList.add('hidden');
}

async function showLoginSuggestion(game, view, rect) {
  const request = ++loginSuggestionRequest;
  if (!game?.hasCredentials || state.activeId !== game.id || !sameOrigin(view.getURL(), game.url)) return hideLoginSuggestion();
  if (!rect || ![rect.left, rect.bottom, rect.width].every(Number.isFinite)) return hideLoginSuggestion();
  let username;
  try { username = await window.drakoria.getLoginName(game.id); } catch { return hideLoginSuggestion(); }
  if (request !== loginSuggestionRequest || state.activeId !== game.id || !view.isConnected || !sameOrigin(view.getURL(), game.url)) return;
  const bounds = view.getBoundingClientRect();
  const zoom = view.getZoomFactor();
  const popup = $('#loginSuggestion');
  $('#suggestedUsername').textContent = username || 'Acesso salvo';
  const left = Math.max(10, Math.min(window.innerWidth - 270, bounds.left + rect.left * zoom));
  const top = Math.max(10, Math.min(window.innerHeight - 80, bounds.top + rect.bottom * zoom + 4));
  popup.style.left = `${left}px`;
  popup.style.top = `${top}px`;
  suggestedGameId = game.id;
  popup.classList.remove('hidden');
}

async function fillGameCredentials(game, view = currentView()) {
  if (!game || !view || !game.hasCredentials) return false;
  const url = view.getURL();
  if (!sameOrigin(url, game.url)) return false;
  let credentials;
  try { credentials = await window.drakoria.getCredentials(game.id); } catch { return false; }
  const payload = JSON.stringify(credentials);
  try {
    const filled = await view.executeJavaScript(`(() => {
      const saved = ${payload};
      const fields = [...document.querySelectorAll('input:not([type="hidden"]):not([disabled])')];
      const password = fields.find((field) => field.type === 'password');
      const user = fields.find((field) => field.autocomplete === 'username') ||
        fields.find((field) => /user|login|email|conta/i.test([field.name, field.id, field.autocomplete, field.type].join(' '))) ||
        fields.find((field) => field.type === 'email' || field.type === 'text');
      const setValue = (field, value) => {
        if (!field || !value) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };
      const changedUser = setValue(user, saved.username);
      const changedPassword = setValue(password, saved.password);
      return changedUser || changedPassword;
    })()`);
    return Boolean(filled);
  } catch {
    return false;
  }
}

function createWebview(game) {
  let view = document.querySelector(`[data-view-id="${game.id}"]`);
  if (view) return view;
  view = document.createElement('webview');
  view.className = 'game-view';
  view.tabIndex = 0;
  view.dataset.viewId = game.id;
  view.setAttribute('partition', `persist:game-${game.id}`);
  view.setAttribute('allowpopups', '');
  view.setAttribute('webpreferences', 'backgroundThrottling=no, spellcheck=no');
  view.addEventListener('ipc-message', (event) => {
    if (event.channel === 'login:focus') void showLoginSuggestion(currentGame(game.id), view, event.args[0]);
    if (event.channel === 'login:hide') hideLoginSuggestion();
    if (event.channel === 'login:filled') showToast(event.args[0] ? 'Credenciais preenchidas' : 'Não foi possível preencher este formulário');
  });
  applyGameDisplayMode(view, game);
  view.addEventListener('dom-ready', () => {
    const latestGame = currentGame(game.id);
    try { view.setAudioMuted(Boolean(latestGame?.muted)); } catch {}
    try { view.setZoomFactor(latestGame?.zoomFactor || 1); } catch {}
    // Drakoria now provides its own asynchronous preset dialog. Let the game
    // handle it directly so clicks and confirmation reach the same form.
    view.executeJavaScript(`(() => {
      const icon = document.querySelector('link[rel~="icon"]')?.href;
      return icon || new URL('/favicon.ico', location.origin).href;
    })()`).then(async (icon) => {
      const iconUrl = safeIconUrl(icon);
      const latest = currentGame(game.id);
      if (!latest || !iconUrl || iconUrl === latest.icon) return;
      try {
        await saveGameChanges(latest, { icon: iconUrl });
        renderList();
      } catch {}
    }).catch(() => {});
  });
  view.src = game.url;
  view.addEventListener('did-start-loading', () => { hideLoginSuggestion(); setGameStatus(game.id, 'loading'); if (state.activeId === game.id) setLoading(true); });
  view.addEventListener('did-stop-loading', async () => {
    setGameStatus(game.id, 'online');
    if (state.activeId !== game.id) return;
    setLoading(false);
    updateAddress(view);
    const loadedUrl = view.getURL();
    const latestGame = currentGame(game.id);
    if (latestGame?.autoFill && view.dataset.autofilledUrl !== loadedUrl) {
      if (await fillGameCredentials(latestGame, view)) {
        view.dataset.autofilledUrl = loadedUrl;
        showToast('Credenciais preenchidas');
      }
    }
  });
  view.addEventListener('did-navigate', () => { if (state.activeId === game.id) updateAddress(view); });
  view.addEventListener('did-navigate-in-page', () => { if (state.activeId === game.id) updateAddress(view); });
  view.addEventListener('dom-ready', () => {
    if (state.activeId === game.id && !els.dialog.open) view.focus();
  });
  view.addEventListener('page-title-updated', (event) => { if (state.activeId === game.id) document.title = `${event.title} — IdleHub`; });
  view.addEventListener('render-process-gone', (event) => {
    if (['clean-exit', 'killed'].includes(event.details?.reason)) return;
    setGameStatus(game.id, 'error');
    const previous = state.recovery.get(game.id) || { attempts: 0, since: Date.now() };
    const recent = Date.now() - previous.since < 5 * 60 * 1000;
    const recovery = recent ? { ...previous, attempts: previous.attempts + 1 } : { attempts: 1, since: Date.now() };
    state.recovery.set(game.id, recovery);
    if (recovery.attempts > 3) {
      if (state.activeId === game.id) showToast('O jogo parou repetidamente. Use recarregar.');
      return;
    }
    if (state.activeId === game.id) showToast('Recuperando o jogo automaticamente…');
    setTimeout(() => {
      if (!view.isConnected) return;
      try { view.reload(); } catch {}
    }, 1200);
  });
  els.stack.appendChild(view);
  return view;
}

function updateAddress(view, force = false) {
  if (!force && document.activeElement === els.address) return;
  try { els.address.value = view.getURL() || activeGame()?.url || ''; } catch { els.address.value = activeGame()?.url || ''; }
}

function openGame(id) {
  const game = state.games.find((entry) => entry.id === id);
  if (!game) return;
  hideLoginSuggestion();
  state.activeId = id;
  setSidebarCollapsed(true);
  els.welcome.classList.add('hidden');
  els.toolbar.classList.remove('hidden');
  els.stack.style.display = 'block';
  document.querySelectorAll('.game-view').forEach((view) => view.classList.remove('active', 'split-primary'));
  const view = createWebview(game);
  view.classList.add('active', 'split-primary');
  if (state.splitId) {
    const secondary = createWebview(state.games.find((entry) => entry.id === state.splitId));
    secondary.classList.add('active', 'split-secondary');
    els.stack.classList.add('split');
  }
  requestAnimationFrame(() => view.focus());
  updateAddress(view, true);
  updateMuteButton();
  updateFavoriteButton();
  updateZoomControls();
  updateMobileModeButton();
  els.popover.classList.add('hidden');
  renderList();
  if (state.settings.memorySaverEnabled) {
    document.querySelectorAll('.game-view').forEach((inactiveView) => {
      const inactiveGame = currentGame(inactiveView.dataset.viewId);
      const visible = [state.activeId, state.splitId].includes(inactiveView.dataset.viewId);
      if (!visible && inactiveGame?.keepActive === false) {
        inactiveView.remove();
        setGameStatus(inactiveGame.id, 'sleeping');
      }
    });
  }
}

function currentView() { return document.querySelector('.game-view.active.split-primary') || document.querySelector('.game-view.active'); }

function switchGame(direction) {
  if (state.games.length < 2) return;
  const currentIndex = Math.max(0, state.games.findIndex((game) => game.id === state.activeId));
  const nextIndex = (currentIndex + direction + state.games.length) % state.games.length;
  openGame(state.games[nextIndex].id);
}

async function openDialog(game = null, credentialsOnly = false) {
  currentView()?.blur();
  els.form.reset();
  $('#formError').textContent = '';
  els.form.classList.toggle('credentials-only', credentialsOnly);
  $('#dialogTitle').textContent = credentialsOnly ? 'Atualizar login' : (game ? 'Editar jogo' : 'Adicionar jogo');
  $('#gameId').value = game?.id || '';
  $('#gameName').value = game?.name || '';
  $('#gameCategory').value = game?.category || '';
  renderGroups();
  $('#gameGroup').value = game?.groupId || '';
  $('#gameUrl').value = game?.url || '';
  let credentials = { username: '', password: '' };
  if (game?.hasCredentials) {
    try { credentials = await window.drakoria.getCredentials(game.id); } catch {}
  }
  $('#gameUsername').value = credentials.username || '';
  $('#gamePassword').value = credentials.password || '';
  $('#gameAutoFill').checked = Boolean(game?.autoFill);
  $('#gameKeepActive').checked = game?.keepActive !== false;
  $('#gameRestrictNavigation').checked = Boolean(game?.restrictNavigation);
  state.selectedColor = game?.color || colors[0];
  renderColors();
  els.popover.classList.add('hidden');
  els.dialog.showModal();
  setTimeout(() => $('#gameName').focus(), 50);
}

function renderColors() {
  $('#colorOptions').replaceChildren(...colors.map((color) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `color-option${color === state.selectedColor ? ' selected' : ''}`;
    button.style.background = color;
    button.setAttribute('aria-label', `Cor ${color}`);
    button.addEventListener('click', () => { state.selectedColor = color; renderColors(); });
    return button;
  }));
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove('show'), 1900);
}

function showUpdateStatus(status) {
  const banner = $('#updateBanner');
  const title = $('#updateTitle');
  const message = $('#updateMessage');
  const action = $('#updateAction');
  if (!status || ['current', 'development'].includes(status.state)) return banner.classList.add('hidden');
  if (status.state === 'checking') { title.textContent = 'Buscando atualizações'; message.textContent = 'Aguarde enquanto verificamos novas versões.'; action.classList.add('hidden'); }
  if (status.state === 'available') { title.textContent = 'Nova atualização disponível!'; message.textContent = `A versão ${status.version} do IdleHub está pronta para baixar.`; action.textContent = 'Baixar atualização'; action.classList.remove('hidden'); action.onclick = () => window.drakoria.downloadUpdate(); }
  if (status.state === 'downloading') { title.textContent = 'Baixando atualização'; message.textContent = `Progresso: ${status.percent || 0}%`; action.classList.add('hidden'); }
  if (status.state === 'ready') { title.textContent = 'Atualização pronta para instalar!'; message.textContent = `A versão ${status.version} foi baixada. O IdleHub será reiniciado para concluir a instalação.`; action.textContent = 'Instalar e reiniciar'; action.classList.remove('hidden'); action.onclick = () => window.drakoria.installUpdate(); }
  if (status.state === 'error') { title.textContent = 'Atualização indisponível'; message.textContent = 'Não foi possível concluir a atualização. Tente novamente.'; action.textContent = 'Tentar novamente'; action.classList.remove('hidden'); action.onclick = () => window.drakoria.checkForUpdates(); }
  banner.classList.remove('hidden');
}

async function openNotes() {
  const game = activeGame();
  if (!game) return;
  $('#notesGameName').textContent = game.name;
  $('#notesError').textContent = '';
  try {
    const [note, companion] = await Promise.all([window.drakoria.getNote(game.id), window.drakoria.getCompanion(game.id)]);
    $('#gameNotes').value = note;
    state.companion = companion;
    renderCompanion();
    $('#notesDialog').showModal();
    setTimeout(() => $('#gameNotes').focus(), 50);
  } catch {
    showToast('Não foi possível carregar as notas');
  }
}

function renderCompanion() {
  const tasks = $('#taskList'); const links = $('#linkList');
  tasks.replaceChildren(...state.companion.tasks.map((task, index) => { const row = document.createElement('div'); row.className = 'companion-row'; const check = document.createElement('input'); check.type = 'checkbox'; check.checked = task.done; check.addEventListener('change', () => { task.done = check.checked; }); const text = document.createElement('span'); text.textContent = task.text; const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.onclick = () => { state.companion.tasks.splice(index, 1); renderCompanion(); }; row.append(check, text, remove); return row; }));
  links.replaceChildren(...state.companion.links.map((link, index) => { const row = document.createElement('div'); row.className = 'companion-row'; const anchor = document.createElement('a'); anchor.href = link.url; anchor.textContent = link.label; anchor.target = '_blank'; const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.onclick = () => { state.companion.links.splice(index, 1); renderCompanion(); }; row.append(anchor, remove); return row; }));
}

function formatReminderTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'em breve';
}

function renderReminders() {
  const list = $('#reminderList');
  const reminders = [...state.reminders].sort((first, second) => first.nextAt - second.nextAt);
  if (!reminders.length) {
    list.replaceChildren(Object.assign(document.createElement('p'), { className: 'reminder-empty', textContent: 'Nenhum lembrete criado.' }));
    return;
  }
  list.replaceChildren(...reminders.map((reminder) => {
    const item = document.createElement('div');
    item.className = 'reminder-item';
    const content = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = reminder.title;
    const details = document.createElement('small');
    details.textContent = `A cada ${reminder.intervalMinutes} min · Próximo: ${formatReminderTime(reminder.nextAt)}`;
    content.append(title, details);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remover';
    remove.addEventListener('click', async () => {
      await window.drakoria.deleteReminder(reminder.id);
      state.reminders = state.reminders.filter((entry) => entry.id !== reminder.id);
      renderReminders();
      showToast('Lembrete removido');
    });
    item.append(content, remove);
    return item;
  }));
}

async function refreshReminders() {
  state.reminders = await window.drakoria.listReminders();
  renderReminders();
}

async function showCredentials() {
  const game = activeGame();
  if (!game) return;
  let credentials = { username: '', password: '' };
  if (game.hasCredentials) {
    try { credentials = await window.drakoria.getCredentials(game.id); } catch { return showToast('Não foi possível acessar as credenciais'); }
  }
  $('#loginGame').textContent = game.name;
  $('#loginUsername').textContent = credentials.username || 'Não informado';
  $('#loginPassword').textContent = credentials.password ? '••••••••••' : 'Não informada';
  els.popover.dataset.password = credentials.password || '';
  state.passwordVisible = false;
  els.popover.classList.toggle('hidden');
}

$('#addGame').addEventListener('click', () => openDialog());
$('#welcomeAdd').addEventListener('click', () => openDialog());
$('#reminders').addEventListener('click', async () => {
  await refreshReminders();
  $('#reminderError').textContent = '';
  els.reminderDialog.showModal();
  setTimeout(() => $('#reminderTitle').focus(), 50);
});
$('#closeReminders').addEventListener('click', () => { els.reminderDialog.close(); currentView()?.focus(); });
$('#dismissUpdate').addEventListener('click', () => $('#updateBanner').classList.add('hidden'));
$('#notes').addEventListener('click', openNotes);
$('#addTask').addEventListener('click', () => { const text = $('#taskText').value.trim(); if (!text) return; state.companion.tasks.push({ text, done: false }); $('#taskText').value = ''; renderCompanion(); });
$('#addLink').addEventListener('click', () => { const label = $('#linkLabel').value.trim(); const url = $('#linkUrl').value.trim(); if (!label || !url) return showToast('Informe nome e endereço do link'); state.companion.links.push({ label, url }); $('#linkLabel').value = ''; $('#linkUrl').value = ''; renderCompanion(); });
$('#backup').addEventListener('click', () => {
  $('#backupPassword').value = '';
  $('#backupError').textContent = '';
  $('#backupDialog').showModal();
});
$('#closeBackup').addEventListener('click', () => $('#backupDialog').close());
$('#exportSecureBackup').addEventListener('click', async () => {
  const password = $('#backupPassword').value;
  if (password.length < 8) return $('#backupError').textContent = 'Use pelo menos 8 caracteres.';
  try {
    if (await window.drakoria.exportBackup(password)) {
      $('#backupDialog').close();
      showToast('Backup portátil criptografado exportado');
    }
  } catch (error) { $('#backupError').textContent = error.message || 'Não foi possível exportar o backup'; }
});
$('#exportSafeBackup').addEventListener('click', async () => {
  try {
    if (await window.drakoria.exportBackup()) {
      $('#backupDialog').close();
      showToast('Backup sem credenciais exportado');
    }
  } catch (error) { $('#backupError').textContent = error.message || 'Não foi possível exportar o backup'; }
});
$('#importBackup').addEventListener('click', async () => {
  if (!confirm('A restauração substituirá jogos, lembretes e notas. Uma cópia local será criada antes. Continuar?')) return;
  try {
    if (await window.drakoria.importBackup($('#backupPassword').value)) {
      document.querySelectorAll('.game-view').forEach((view) => view.remove());
      state.games = await window.drakoria.listGames();
      state.statuses.clear();
      state.activeId = null;
      state.splitId = null;
      await refreshReminders();
      renderCategoryFilter();
      renderList();
      els.toolbar.classList.add('hidden');
      els.stack.style.display = 'none';
      els.welcome.classList.remove('hidden');
      $('#backupDialog').close();
      showToast('Backup restaurado');
    }
  } catch (error) { $('#backupError').textContent = error.message || 'Não foi possível restaurar o backup'; }
});
$('#settings').addEventListener('click', async () => {
  $('#analyticsEnabled').checked = state.settings.analyticsEnabled !== false;
  $('#memorySaverEnabled').checked = Boolean(state.settings.memorySaverEnabled);
  $('#alertsEnabled').checked = state.settings.alertsEnabled !== false;
  $('#discordWebhook').value = state.settings.discordWebhook || '';
  $('#telegramBotToken').value = state.settings.telegramBotToken || '';
  $('#telegramChatId').value = state.settings.telegramChatId || '';
  $('#hardReloadShortcut').value = state.settings.hardReloadShortcut || 'both';
  $('#settingsError').textContent = '';
  const history = $('#updateHistory');
  history.replaceChildren(Object.assign(document.createElement('span'), { className: 'update-history-empty', textContent: 'Carregando…' }));
  $('#settingsDialog').showModal();
  try {
    const entries = await window.drakoria.getUpdateHistory();
    history.replaceChildren(...(entries.length ? entries.slice(0, 5).map((entry) => {
      const row = document.createElement('div');
      row.className = 'update-history-row';
      const labels = { available: 'Disponível', current: 'Versão atual', ready: 'Pronta para instalar', error: 'Falha na verificação' };
      row.append(Object.assign(document.createElement('span'), { textContent: `${labels[entry.state] || entry.state} · v${entry.version}` }), Object.assign(document.createElement('time'), { textContent: new Date(entry.at).toLocaleDateString('pt-BR') }));
      return row;
    }) : [Object.assign(document.createElement('span'), { className: 'update-history-empty', textContent: 'Nenhuma atualização registrada.' })]));
  } catch {
    history.replaceChildren(Object.assign(document.createElement('span'), { className: 'update-history-empty', textContent: 'Histórico indisponível.' }));
  }
});
$('#openPreviousVersions').addEventListener('click', () => window.drakoria.openPreviousVersions());
$('#closeSettings').addEventListener('click', () => $('#settingsDialog').close());
$('#addGroup').addEventListener('click', async () => {
  const name = $('#groupName').value.trim(); if (!name) return;
  try { await window.drakoria.saveGroup({ name, color: colors[state.groups.length % colors.length] }); $('#groupName').value = ''; state.groups = await window.drakoria.listGroups(); renderGroups(); showToast('Grupo criado'); } catch (error) { $('#settingsError').textContent = error.message || 'Não foi possível criar o grupo'; }
});
$('#cancelSettings').addEventListener('click', () => $('#settingsDialog').close());
$('#settingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    state.settings = await window.drakoria.saveSettings({
      analyticsEnabled: $('#analyticsEnabled').checked,
      memorySaverEnabled: $('#memorySaverEnabled').checked,
      alertsEnabled: $('#alertsEnabled').checked,
      discordWebhook: $('#discordWebhook').value,
      telegramBotToken: $('#telegramBotToken').value,
      telegramChatId: $('#telegramChatId').value,
      hardReloadShortcut: $('#hardReloadShortcut').value
    });
    $('#settingsDialog').close();
    showToast('Configurações salvas');
  } catch (error) { $('#settingsError').textContent = error.message || 'Não foi possível salvar'; }
});
$('#splitView').addEventListener('click', () => {
  if (!state.activeId) return showToast('Abra um jogo antes de dividir a tela');
  if (state.splitId) {
    document.querySelector(`[data-view-id="${state.splitId}"]`)?.classList.remove('active', 'split-secondary');
    els.stack.classList.remove('split');
    state.splitId = null;
    $('#splitView').textContent = '▯';
    $('#splitView').title = 'Dois jogos lado a lado';
    return showToast('Tela dividida desativada');
  }
  const choices = state.games.filter((game) => game.id !== state.activeId);
  if (!choices.length) return showToast('Adicione outro jogo para usar a tela dividida');
  $('#splitGame').replaceChildren(...choices.map((game) => Object.assign(document.createElement('option'), { value: game.id, textContent: game.name })));
  const savedPartner = localStorage.getItem(`split-partner:${state.activeId}`);
  if (choices.some((game) => game.id === savedPartner)) $('#splitGame').value = savedPartner;
  $('#splitDialog').showModal();
});
$('#closeSplit').addEventListener('click', () => $('#splitDialog').close());
$('#cancelSplit').addEventListener('click', () => $('#splitDialog').close());
$('#splitForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const secondary = state.games.find((game) => game.id === $('#splitGame').value);
  if (!secondary) return;
  state.splitId = secondary.id;
  localStorage.setItem(`split-partner:${state.activeId}`, secondary.id);
  const view = createWebview(secondary);
  view.classList.add('active', 'split-secondary');
  els.stack.classList.add('split');
  $('#splitView').textContent = '▣';
  $('#splitView').title = 'Fechar tela dividida';
  $('#splitDialog').close();
  showToast(`Tela dividida: ${secondary.name}`);
});
$('#closeNotes').addEventListener('click', () => { $('#notesDialog').close(); currentView()?.focus(); });
$('#cancelNotes').addEventListener('click', () => { $('#notesDialog').close(); currentView()?.focus(); });
function setSidebarCollapsed(collapsed) {
  $('.app-shell').classList.toggle('sidebar-collapsed', collapsed);
  localStorage.setItem('sidebar-collapsed', String(collapsed));
  $('#toggleSidebar').setAttribute('aria-label', collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral');
  $('#toggleSidebar').title = collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral';
}
$('#toggleSidebar').addEventListener('click', () => {
  setSidebarCollapsed(!$('.app-shell').classList.contains('sidebar-collapsed'));
  requestAnimationFrame(() => currentView()?.focus());
});
$('#closeDialog').addEventListener('click', () => { els.dialog.close(); currentView()?.focus(); });
$('#cancelDialog').addEventListener('click', () => { els.dialog.close(); currentView()?.focus(); });

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const existing = state.games.find((game) => game.id === $('#gameId').value);
  try {
    const saved = await window.drakoria.saveGame({
      id: $('#gameId').value || undefined,
      createdAt: existing?.createdAt,
      name: $('#gameName').value,
      category: $('#gameCategory').value,
      groupId: $('#gameGroup').value,
      url: $('#gameUrl').value,
      username: $('#gameUsername').value,
      password: $('#gamePassword').value,
      autoFill: $('#gameAutoFill').checked,
      muted: existing?.muted || false,
      keepActive: $('#gameKeepActive').checked,
      restrictNavigation: $('#gameRestrictNavigation').checked,
      favorite: existing?.favorite || false,
      zoomFactor: existing?.zoomFactor || 1,
      mobileMode: existing?.mobileMode || false,
      icon: existing?.icon || '',
      color: state.selectedColor
    });
    const index = state.games.findIndex((game) => game.id === saved.id);
    if (index >= 0) state.games[index] = saved; else state.games.push(saved);
    const oldView = document.querySelector(`[data-view-id="${saved.id}"]`);
    if (oldView && existing?.url !== saved.url) oldView.remove();
    els.dialog.close();
    renderCategoryFilter();
    renderList();
    openGame(saved.id);
    showToast('Jogo salvo com segurança');
  } catch (error) {
    $('#formError').textContent = error.message || 'Não foi possível salvar o jogo.';
  }
});

$('#reminderForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const saved = await window.drakoria.saveReminder({
      title: $('#reminderTitle').value,
      intervalMinutes: Number($('#reminderInterval').value)
    });
    state.reminders.push(saved);
    $('#reminderTitle').value = '';
    $('#reminderError').textContent = '';
    renderReminders();
    showToast('Lembrete criado');
  } catch (error) {
    $('#reminderError').textContent = error.message || 'Não foi possível salvar o lembrete.';
  }
});

$('#notesForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const game = activeGame();
  if (!game) return;
  try {
    await window.drakoria.saveNote(game.id, $('#gameNotes').value);
    await window.drakoria.saveCompanion(game.id, state.companion);
    $('#notesDialog').close();
    currentView()?.focus();
    showToast('Notas salvas');
  } catch (error) {
    $('#notesError').textContent = error.message || 'Não foi possível salvar as notas.';
  }
});

$('#back').addEventListener('click', () => { const view = currentView(); if (view?.canGoBack()) view.goBack(); });
$('#forward').addEventListener('click', () => { const view = currentView(); if (view?.canGoForward()) view.goForward(); });
$('#reload').addEventListener('click', () => currentView()?.reload());
$('#clearCache').addEventListener('click', async () => {
  const button = $('#clearCache');
  button.disabled = true;
  try {
    await window.drakoria.clearCache();
    showToast('Cache limpo; logins e sessões preservados');
    currentView()?.reloadIgnoringCache();
  } catch {
    showToast('Não foi possível limpar o cache');
  } finally {
    button.disabled = false;
  }
});
els.address.addEventListener('focus', () => els.address.select());
els.address.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { updateAddress(currentView(), true); els.address.blur(); return; }
  if (event.key !== 'Enter') return;
  event.preventDefault();
  const view = currentView();
  if (!view) return;
  try {
    const input = els.address.value.trim();
    if (!input || /\s/.test(input) || input.includes('://') && !/^https?:\/\//i.test(input)) throw new Error('Endereço inválido');
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('Endereço inválido');
    els.address.value = url.toString();
    view.loadURL(url.toString()).catch(() => showToast('Não foi possível abrir o endereço'));
    els.address.blur();
    view.focus();
  } catch {
    showToast('Digite um endereço HTTP ou HTTPS válido');
  }
});
els.address.addEventListener('blur', () => { const view = currentView(); if (view) updateAddress(view, true); });
$('#zoomOut').addEventListener('click', () => changeZoom(-0.1));
$('#zoomIn').addEventListener('click', () => changeZoom(0.1));
$('#zoomReset').addEventListener('click', () => changeZoom(0, true));
$('#mobileMode').addEventListener('click', toggleMobileMode);
$('#mute').addEventListener('click', async () => {
  const game = activeGame();
  const view = currentView();
  if (!game || !view) return;
  const previous = Boolean(game.muted);
  const muted = !previous;
  try {
    view.setAudioMuted(muted);
    await saveGameChanges(game, { muted });
    updateMuteButton();
    renderList();
    showToast(muted ? 'Som da aba desativado' : 'Som da aba ativado');
  } catch {
    try { view.setAudioMuted(previous); } catch {}
    showToast('Não foi possível alterar o som');
  }
});
$('#favorite').addEventListener('click', async () => {
  const game = activeGame();
  if (!game) return;
  try {
    await saveGameChanges(game, { favorite: !game.favorite });
    updateFavoriteButton();
    renderList();
    showToast(game.favorite ? 'Jogo favoritado' : 'Jogo removido dos favoritos');
  } catch { showToast('Não foi possível atualizar o favorito'); }
});
$('#external').addEventListener('click', () => { const view = currentView(); if (view) window.drakoria.openExternal(view.getURL()); });
$('#useSavedLogin').addEventListener('mousedown', (event) => event.preventDefault());
$('#useSavedLogin').addEventListener('click', async () => {
  const game = currentGame(suggestedGameId);
  const view = currentView();
  if (!game || !view || state.activeId !== game.id || !sameOrigin(view.getURL(), game.url)) return hideLoginSuggestion();
  const origin = new URL(view.getURL()).origin;
  hideLoginSuggestion();
  try {
    const credentials = await window.drakoria.getCredentials(game.id);
    if (state.activeId !== game.id || !view.isConnected || !sameOrigin(view.getURL(), game.url) || new URL(view.getURL()).origin !== origin) return;
    view.send('login:fill', { ...credentials, origin });
  } catch { showToast('Não foi possível acessar as credenciais'); }
});
$('#credentials').addEventListener('click', showCredentials);
$('#fillNow').addEventListener('click', async () => {
  const game = activeGame();
  if (!game?.hasCredentials) return showToast('Nenhuma credencial salva');
  const filled = await fillGameCredentials(game);
  els.popover.classList.add('hidden');
  showToast(filled ? 'Credenciais preenchidas' : 'Abra a página de login do jogo');
});
$('#editGame').addEventListener('click', () => openDialog(activeGame()));
$('#updateLogin').addEventListener('click', () => openDialog(activeGame(), true));

$('#gameSearch').addEventListener('input', (event) => {
  state.search = event.target.value;
  renderList();
});
$('#categoryFilter').addEventListener('change', (event) => {
  state.category = event.target.value;
  renderList();
});

document.querySelectorAll('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
  const game = activeGame();
  const field = button.dataset.copy;
  if (!game?.hasCredentials) return showToast('Nenhum dado salvo');
  let value = '';
  try { value = (await window.drakoria.getCredentials(game.id))[field] || ''; } catch {}
  if (!value) return showToast('Nenhum dado salvo');
  await navigator.clipboard.writeText(value);
  showToast(field === 'password' ? 'Senha copiada' : 'Usuário copiado');
}));

$('#loginPassword').addEventListener('click', () => {
  const password = els.popover.dataset.password || '';
  if (!password) return;
  state.passwordVisible = !state.passwordVisible;
  $('#loginPassword').textContent = state.passwordVisible ? password : '••••••••••';
});

$('#deleteGame').addEventListener('click', async () => {
  const game = activeGame();
  if (!game || !confirm(`Remover “${game.name}” da sua lista? A sessão e o progresso local serão preservados.`)) return;
  const clearSession = confirm('Também apagar a sessão local, incluindo cookies e possíveis dados salvos deste jogo? Esta ação não pode ser desfeita.');
  await window.drakoria.deleteGame(game.id, clearSession);
  document.querySelector(`[data-view-id="${game.id}"]`)?.remove();
  state.games = state.games.filter((entry) => entry.id !== game.id);
  state.statuses.delete(game.id);
  state.activeId = null;
  els.popover.classList.add('hidden');
  els.toolbar.classList.add('hidden');
  els.stack.style.display = 'none';
  els.welcome.classList.remove('hidden');
  document.title = 'IdleHub — by ovelhaohb';
  renderList();
  renderCategoryFilter();
  showToast(clearSession ? 'Jogo e sessão removidos' : 'Jogo removido; sessão preservada');
});

document.addEventListener('click', (event) => {
  if (!els.popover.classList.contains('hidden') && !els.popover.contains(event.target) && !$('#credentials').contains(event.target)) els.popover.classList.add('hidden');
  if (!$('#loginSuggestion').contains(event.target)) hideLoginSuggestion();
});

window.addEventListener('resize', hideLoginSuggestion);

document.addEventListener('keydown', (event) => {
  const switchDirection = event.ctrlKey && !event.alt && !event.meta
    ? (event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : (event.key === 'PageDown' ? 1 : (event.key === 'PageUp' ? -1 : 0)))
    : 0;
  if (switchDirection) {
    event.preventDefault();
    switchGame(switchDirection);
  }
  if (event.ctrlKey && ['+', '=', '-'].includes(event.key)) {
    event.preventDefault();
    changeZoom(event.key === '-' ? -0.1 : 0.1);
  }
  if (event.ctrlKey && event.key === '0') {
    event.preventDefault();
    changeZoom(0, true);
  }
});

(async function init() {
  setSidebarCollapsed(localStorage.getItem('sidebar-collapsed') === 'true');
  const [version, games, groups, reminders, settings] = await Promise.all([window.drakoria.getVersion(), window.drakoria.listGames(), window.drakoria.listGroups(), window.drakoria.listReminders(), window.drakoria.getSettings()]);
  $('#appVersion').textContent = `Versão ${version}`;
  state.games = games;
  state.groups = groups;
  state.reminders = reminders;
  state.settings = settings;
  renderColors();
  renderCategoryFilter();
  renderGroups();
  renderList();
  renderReminders();
  window.drakoria.onRemindersChanged(() => refreshReminders().catch(() => {}));
  window.drakoria.onUpdateStatus(showUpdateStatus);
  window.drakoria.onNavigationBlocked(({ gameId }) => {
    const game = currentGame(gameId);
    showToast(`Navegação externa bloqueada${game ? ` em ${game.name}` : ''}`);
  });
  window.drakoria.onGameSwitchRequest(({ direction }) => switchGame(direction));
  window.drakoria.onGameReloadRequest(({ mode }) => {
    const view = currentView();
    if (!view) return;
    if (mode === 'hard') view.reloadIgnoringCache();
    else if (mode === 'normal') view.reload();
  });
  window.drakoria.checkForUpdates().then(showUpdateStatus).catch(() => {});
})();
