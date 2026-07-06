// ============================================================
//  GBA Emulator — Application Logic
//  Uses EmulatorJS (CDN) to run GBA ROMs in-browser.
// ============================================================

'use strict';

// ── State ────────────────────────────────────────────────────
let allGames = [];
let currentGame = null;
let currentRemapTarget = null;
let gamepadPollInterval = null;

const GBA_BUTTONS = [
  { id: 4, label: 'D-Pad Up', defaultKey: 'ArrowUp', defaultGamepad: 'DPAD_UP' },
  { id: 5, label: 'D-Pad Down', defaultKey: 'ArrowDown', defaultGamepad: 'DPAD_DOWN' },
  { id: 6, label: 'D-Pad Left', defaultKey: 'ArrowLeft', defaultGamepad: 'DPAD_LEFT' },
  { id: 7, label: 'D-Pad Right', defaultKey: 'ArrowRight', defaultGamepad: 'DPAD_RIGHT' },
  { id: 8, label: 'Button A', defaultKey: 'z', defaultGamepad: 'BUTTON_1' },
  { id: 0, label: 'Button B', defaultKey: 'x', defaultGamepad: 'BUTTON_2' },
  { id: 10, label: 'L Shoulder', defaultKey: 'q', defaultGamepad: 'LEFT_TOP_SHOULDER' },
  { id: 11, label: 'R Shoulder', defaultKey: 'e', defaultGamepad: 'RIGHT_TOP_SHOULDER' },
  { id: 2, label: 'Select', defaultKey: 'v', defaultGamepad: 'SELECT' },
  { id: 3, label: 'Start', defaultKey: 'Enter', defaultGamepad: 'START' }
];

const ANALOG_STICK_DEFAULTS = {
  16: { key: 'h', gamepad: 'LEFT_STICK_X:+1' },
  17: { key: 'f', gamepad: 'LEFT_STICK_X:-1' },
  18: { key: 'g', gamepad: 'LEFT_STICK_Y:+1' },
  19: { key: 't', gamepad: 'LEFT_STICK_Y:-1' }
};

// ── DOM References ───────────────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ============================================================
//  1.  GAME LIBRARY
// ============================================================

async function loadGameLibrary() {
  try {
    const res = await fetch('games.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    allGames = await res.json();
    populateGenreFilter(allGames);
    renderGames(allGames);
  } catch (err) {
    console.error('Failed to load game library:', err);
    allGames = [];
    $('#games-grid').innerHTML = '';
    $('#empty-library').style.display = 'flex';
  }
}

function populateGenreFilter(games) {
  const genres = [...new Set(games.map((g) => g.genre).filter(Boolean))].sort();
  const select = $('#genre-filter');
  // Keep the first "All Genres" option, clear the rest
  const firstOption = select.querySelector('option');
  select.innerHTML = '';
  if (firstOption) {
    select.appendChild(firstOption);
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'All Genres';
    select.appendChild(opt);
  }
  genres.forEach((genre) => {
    const opt = document.createElement('option');
    opt.value = genre;
    opt.textContent = genre;
    select.appendChild(opt);
  });
}

function renderGames(games) {
  const grid = $('#games-grid');
  const empty = $('#empty-library');
  grid.innerHTML = '';

  if (!games || games.length === 0) {
    empty.style.display = 'flex';
    return;
  }

  empty.style.display = 'none';

  games.forEach((game) => {
    const card = document.createElement('div');
    card.className = 'game-card';
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Play ${game.title}`);

    const hasSave = localStorage.getItem(`save_meta_${game.id}`);

    card.innerHTML = `
      <div class="game-card-cover">
        <img
          src="${escapeAttr(game.cover || '')}"
          alt="${escapeAttr(game.title)}"
          loading="lazy"
        />
        ${hasSave ? '<span class="continue-badge">Continue</span>' : ''}
      </div>
      <div class="game-card-info">
        <h3 class="game-card-title">${escapeHTML(game.title)}</h3>
        <div class="game-card-meta">
          ${game.year ? `<span class="game-year">${game.year}</span>` : ''}
          ${game.genre ? `<span class="genre-badge">${escapeHTML(game.genre)}</span>` : ''}
        </div>
        ${game.description ? `<p class="game-card-desc">${escapeHTML(game.description)}</p>` : ''}
      </div>
    `;

    // Cover image fallback — gradient placeholder on error
    const img = card.querySelector('img');
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const coverDiv = card.querySelector('.game-card-cover');
      coverDiv.style.background =
        'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    });

    card.addEventListener('click', () => launchGame(game));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        launchGame(game);
      }
    });

    grid.appendChild(card);
  });
}

function filterGames() {
  const query = ($('#search-input').value || '').trim().toLowerCase();
  const genre = $('#genre-filter').value;

  const filtered = allGames.filter((game) => {
    const matchesSearch =
      !query ||
      game.title.toLowerCase().includes(query) ||
      (game.description && game.description.toLowerCase().includes(query));
    const matchesGenre = !genre || game.genre === genre;
    return matchesSearch && matchesGenre;
  });

  renderGames(filtered);
}

// ============================================================
//  2.  EMULATORJS INTEGRATION
// ============================================================

async function launchGame(game) {
  currentGame = game;

  // Switch views
  $('#library-view').style.display = 'none';
  const emulatorView = $('#emulator-view');
  emulatorView.style.display = '';
  emulatorView.classList.add('active');

  // Set game title
  $('#current-game-title').textContent = game.title;

  // Clean up any previous emulator instance
  cleanUpEmulator();

  // Configure default controls from local storage
  const mapping = getControlsMapping();
  window.EJS_defaultControls = {
    0: {}
  };
  // Map buttons
  for (const id in mapping) {
    window.EJS_defaultControls[0][id] = {
      'value': mapping[id].key,
      'value2': mapping[id].gamepad
    };
  }
  // Add stick axes defaults
  for (const id in ANALOG_STICK_DEFAULTS) {
    window.EJS_defaultControls[0][id] = {
      'value': ANALOG_STICK_DEFAULTS[id].key,
      'value2': ANALOG_STICK_DEFAULTS[id].gamepad
    };
  }

  // Configure EmulatorJS global variables
  window.EJS_player = '#game';
  window.EJS_core = 'gba';
  window.EJS_gameUrl = game.file;
  window.EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/';
  window.EJS_color = '#1a1a2e';
  window.EJS_startOnLoaded = true;
  window.EJS_cheats = getEnabledCheats(game.id);

  // Callbacks for save / load state
  window.EJS_onSaveState = () => showToast('State saved!', 'success');
  window.EJS_onLoadState = () => showToast('State loaded!', 'info');

  // Check for optional BIOS file
  try {
    const biosCheck = await fetch('bios/gba_bios.bin', { method: 'HEAD' });
    if (biosCheck.ok) {
      window.EJS_biosUrl = 'bios/gba_bios.bin';
    }
  } catch {
    // BIOS not available — EmulatorJS will use its built-in HLE BIOS
  }

  // Inject loader script
  const script = document.createElement('script');
  script.src = 'https://cdn.emulatorjs.org/stable/data/loader.js';
  script.id = 'ejs-loader-script';
  script.async = true;
  document.body.appendChild(script);

  // Persist play metadata for "Continue" badge
  localStorage.setItem(
    `save_meta_${game.id}`,
    JSON.stringify({ lastPlayed: Date.now() })
  );

  showToast(`Launching ${game.title}…`, 'info');
}

function goBackToLibrary() {
  if (currentGame) {
    const confirmed = confirm(
      'Are you sure you want to exit? Unsaved progress may be lost.'
    );
    if (!confirmed) return;
  }

  // Switch views
  const emulatorView = $('#emulator-view');
  emulatorView.classList.remove('active');
  emulatorView.style.display = 'none';
  $('#library-view').style.display = '';

  // Clean up
  cleanUpEmulator();
  currentGame = null;

  // Re-render to update Continue badges
  filterGames();
}

function cleanUpEmulator() {
  // Remove loader script
  const oldScript = document.getElementById('ejs-loader-script');
  if (oldScript) oldScript.remove();

  // Remove any other scripts EmulatorJS may have injected
  document
    .querySelectorAll('script[src*="emulatorjs"]')
    .forEach((s) => s.remove());

  // Clear the player div
  const gameDiv = $('#game');
  if (gameDiv) gameDiv.innerHTML = '';

  // Remove EJS global variables
  const ejsKeys = Object.keys(window).filter((k) => k.startsWith('EJS_'));
  ejsKeys.forEach((k) => {
    try {
      delete window[k];
    } catch {
      window[k] = undefined;
    }
  });
}

// ============================================================
//  3.  CHEAT SYSTEM
// ============================================================

function openCheatModal() {
  if (!currentGame) {
    showToast('No game is currently loaded.', 'warning');
    return;
  }
  const modal = $('#cheat-modal');
  modal.classList.add('active');
  renderCheatList(currentGame.id);
}

function closeCheatModal() {
  $('#cheat-modal').classList.remove('active');
}

function addCheat() {
  if (!currentGame) return;

  const typeEl = $('#cheat-type');
  const nameEl = $('#cheat-name');
  const codeEl = $('#cheat-code');

  const type = typeEl.value.trim();
  const name = nameEl.value.trim();
  const code = codeEl.value.trim();

  if (!name) {
    showToast('Please enter a cheat name.', 'warning');
    nameEl.focus();
    return;
  }
  if (!code) {
    showToast('Please enter a cheat code.', 'warning');
    codeEl.focus();
    return;
  }

  const cheats = getCheats(currentGame.id);
  cheats.push({ name, code, type, enabled: true });
  saveCheats(currentGame.id, cheats);

  // Clear inputs
  nameEl.value = '';
  codeEl.value = '';

  renderCheatList(currentGame.id);
  showToast(`Cheat "${name}" added!`, 'success');
}

function renderCheatList(gameId) {
  const listEl = $('#cheat-list');
  const noCheatsEl = $('#no-cheats');
  const cheats = getCheats(gameId);

  listEl.innerHTML = '';

  if (cheats.length === 0) {
    noCheatsEl.style.display = 'block';
    return;
  }

  noCheatsEl.style.display = 'none';

  cheats.forEach((cheat, index) => {
    const typeBadge = getCheatTypeBadge(cheat.type);
    const truncatedCode =
      cheat.code.length > 20 ? cheat.code.slice(0, 20) + '…' : cheat.code;

    const item = document.createElement('div');
    item.className = 'cheat-item';
    item.innerHTML = `
      <div class="cheat-info">
        <span class="cheat-name">${escapeHTML(cheat.name)}</span>
        <span class="cheat-code-preview">${escapeHTML(truncatedCode)}</span>
        <span class="cheat-type-badge badge-${typeBadge.toLowerCase()}">${typeBadge}</span>
      </div>
      <div class="cheat-actions">
        <label class="toggle-switch" title="${cheat.enabled ? 'Disable' : 'Enable'} cheat">
          <input type="checkbox" ${cheat.enabled ? 'checked' : ''} data-index="${index}" />
          <span class="toggle-slider"></span>
        </label>
        <button class="cheat-delete-btn" data-index="${index}" title="Delete cheat">&times;</button>
      </div>
    `;

    // Toggle handler
    const checkbox = item.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', () => toggleCheat(gameId, index));

    // Delete handler
    const deleteBtn = item.querySelector('.cheat-delete-btn');
    deleteBtn.addEventListener('click', () => deleteCheat(gameId, index));

    listEl.appendChild(item);
  });
}

function toggleCheat(gameId, index) {
  const cheats = getCheats(gameId);
  if (index >= 0 && index < cheats.length) {
    cheats[index].enabled = !cheats[index].enabled;
    saveCheats(gameId, cheats);
    renderCheatList(gameId);
  }
}

function deleteCheat(gameId, index) {
  const cheats = getCheats(gameId);
  if (index >= 0 && index < cheats.length) {
    const removed = cheats.splice(index, 1)[0];
    saveCheats(gameId, cheats);
    renderCheatList(gameId);
    showToast(`Cheat "${removed.name}" deleted.`, 'info');
  }
}

function getEnabledCheats(gameId) {
  return getCheats(gameId)
    .filter((c) => c.enabled)
    .map((c) => [c.name, c.code]);
}

// ── Cheat helpers ────────────────────────────────────────────

function getCheats(gameId) {
  try {
    return JSON.parse(localStorage.getItem(`cheats_${gameId}`)) || [];
  } catch {
    return [];
  }
}

function saveCheats(gameId, cheats) {
  localStorage.setItem(`cheats_${gameId}`, JSON.stringify(cheats));
}

function getCheatTypeBadge(type) {
  const map = {
    GameShark: 'GS',
    'Action Replay': 'AR',
    CodeBreaker: 'CB',
  };
  return map[type] || type || 'GS';
}

// ============================================================
//  4.  TOAST NOTIFICATIONS
// ============================================================

function showToast(message, type = 'info') {
  const container = $('#toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  // Trigger reflow so the enter animation plays
  requestAnimationFrame(() => {
    toast.classList.add('toast-visible');
  });

  // Auto-remove after 3 seconds
  setTimeout(() => {
    toast.classList.remove('toast-visible');
    toast.classList.add('toast-exit');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    // Fallback removal in case transitionend never fires
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 500);
  }, 3000);
}

// ============================================================
//  5.  TOOLBAR ACTIONS (Save / Load / Fullscreen)
// ============================================================

function triggerEmulatorSave() {
  try {
    // EmulatorJS exposes save/load on the EJS_emulator global
    if (window.EJS_emulator && typeof window.EJS_emulator.saveState === 'function') {
      window.EJS_emulator.saveState();
      showToast('State saved!', 'success');
    } else {
      showToast('Emulator not ready — use the in-emulator save.', 'warning');
    }
  } catch (err) {
    console.error('Save state error:', err);
    showToast('Failed to save state.', 'error');
  }
}

function triggerEmulatorLoad() {
  try {
    if (window.EJS_emulator && typeof window.EJS_emulator.loadState === 'function') {
      window.EJS_emulator.loadState();
      showToast('State loaded!', 'info');
    } else {
      showToast('Emulator not ready — use the in-emulator load.', 'warning');
    }
  } catch (err) {
    console.error('Load state error:', err);
    showToast('Failed to load state.', 'error');
  }
}

function toggleFullscreen() {
  const container = $('#emulator-container');
  if (!container) return;

  if (!document.fullscreenElement) {
    container.requestFullscreen().catch((err) => {
      console.error('Fullscreen error:', err);
      showToast('Fullscreen not available.', 'warning');
    });
  } else {
    document.exitFullscreen();
  }
}

// ============================================================
//  6.  UTILITY HELPERS
// ============================================================

function escapeHTML(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str || ''));
  return div.innerHTML;
}

function escapeAttr(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ============================================================
//  6.5. CONTROLS MAPPING SYSTEM
// ============================================================

function getControlsMapping() {
  let mapping;
  try {
    mapping = JSON.parse(localStorage.getItem('gba_controls_mapping'));
  } catch (e) {
    mapping = null;
  }
  if (!mapping) {
    mapping = {};
    GBA_BUTTONS.forEach((btn) => {
      mapping[btn.id] = {
        key: btn.defaultKey,
        gamepad: btn.defaultGamepad
      };
    });
  }
  return mapping;
}

function saveControlsMapping(mapping) {
  localStorage.setItem('gba_controls_mapping', JSON.stringify(mapping));
}

function openControlsModal() {
  const modal = $('#controls-modal');
  if (modal) {
    modal.classList.add('active');
    switchControlTab('keyboard');
    renderControlsMapping();
  }
}

function closeControlsModal() {
  cancelRemapping();
  const modal = $('#controls-modal');
  if (modal) modal.classList.remove('active');
}

function switchControlTab(tab) {
  const keyboardBtn = $('#tab-keyboard-btn');
  const gamepadBtn = $('#tab-gamepad-btn');
  const keyboardPanel = $('#panel-keyboard');
  const gamepadPanel = $('#panel-gamepad');

  if (!keyboardBtn || !gamepadBtn || !keyboardPanel || !gamepadPanel) return;

  if (tab === 'keyboard') {
    keyboardBtn.classList.add('active');
    gamepadBtn.classList.remove('active');
    keyboardPanel.classList.add('active');
    gamepadPanel.classList.remove('active');
  } else {
    keyboardBtn.classList.remove('active');
    gamepadBtn.classList.add('active');
    keyboardPanel.classList.remove('active');
    gamepadPanel.classList.add('active');
  }
  cancelRemapping();
}

function renderControlsMapping() {
  const mapping = getControlsMapping();
  const keyboardList = $('#keyboard-mapping-list');
  const gamepadList = $('#gamepad-mapping-list');

  if (!keyboardList || !gamepadList) return;

  keyboardList.innerHTML = '';
  gamepadList.innerHTML = '';

  GBA_BUTTONS.forEach((btn) => {
    const map = mapping[btn.id] || { key: btn.defaultKey, gamepad: btn.defaultGamepad };

    // Keyboard Row
    const keyRow = document.createElement('div');
    keyRow.className = 'control-item';
    keyRow.innerHTML = `
      <span class="control-name">${btn.label}</span>
      <span class="control-key" id="key-display-${btn.id}">${escapeHTML(map.key)}</span>
      <button class="remap-btn" data-id="${btn.id}" data-type="key">Remap</button>
    `;
    keyboardList.appendChild(keyRow);

    // Gamepad Row
    const padRow = document.createElement('div');
    padRow.className = 'control-item';
    padRow.innerHTML = `
      <span class="control-name">${btn.label}</span>
      <span class="control-key" id="gamepad-display-${btn.id}">${escapeHTML(map.gamepad)}</span>
      <button class="remap-btn" data-id="${btn.id}" data-type="gamepad">Remap</button>
    `;
    gamepadList.appendChild(padRow);
  });

  // Attach event listeners to all remap buttons
  $$('.remap-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      const type = btn.getAttribute('data-type');
      startRemapping(id, type, btn);
    });
  });
}

function startRemapping(id, type, btnElement) {
  cancelRemapping();

  currentRemapTarget = { id, type, element: btnElement };
  btnElement.classList.add('active');
  btnElement.textContent = type === 'key' ? 'Press Key…' : 'Press Btn…';

  if (type === 'key') {
    window.addEventListener('keydown', handleKeyRemap, true);
  } else {
    startGamepadRemapPolling();
  }
}

function cancelRemapping() {
  if (currentRemapTarget) {
    currentRemapTarget.element.classList.remove('active');
    currentRemapTarget.element.textContent = 'Remap';
  }
  currentRemapTarget = null;
  window.removeEventListener('keydown', handleKeyRemap, true);
  if (gamepadPollInterval) {
    cancelAnimationFrame(gamepadPollInterval);
    gamepadPollInterval = null;
  }
}

function handleKeyRemap(e) {
  e.preventDefault();
  e.stopPropagation();

  if (e.key === 'Escape') {
    cancelRemapping();
    showToast('Remapping canceled', 'info');
    renderControlsMapping();
    return;
  }

  if (currentRemapTarget && currentRemapTarget.type === 'key') {
    const id = currentRemapTarget.id;
    const key = e.key;

    const mapping = getControlsMapping();
    if (!mapping[id]) mapping[id] = {};
    mapping[id].key = key;
    saveControlsMapping(mapping);

    showToast(`Mapped ${GBA_BUTTONS.find(b => b.id === id).label} to "${key}"`, 'success');
    cancelRemapping();
    renderControlsMapping();
  }
}

function startGamepadRemapPolling() {
  const initialPressedStates = {};

  function poll() {
    const gamepads = navigator.getGamepads();
    let detectedButton = null;

    for (let g = 0; g < gamepads.length; g++) {
      const gp = gamepads[g];
      if (!gp) continue;

      for (let b = 0; b < gp.buttons.length; b++) {
        const isPressed = gp.buttons[b].pressed;
        const key = `gp-${g}-btn-${b}`;

        if (isPressed) {
          if (initialPressedStates[key] === false) {
            detectedButton = `BUTTON_${b}`;
            break;
          }
          initialPressedStates[key] = true;
        } else {
          initialPressedStates[key] = false;
        }
      }

      if (detectedButton) break;
    }

    if (detectedButton && currentRemapTarget && currentRemapTarget.type === 'gamepad') {
      const id = currentRemapTarget.id;
      const mapping = getControlsMapping();
      if (!mapping[id]) mapping[id] = {};
      mapping[id].gamepad = detectedButton;
      saveControlsMapping(mapping);

      showToast(`Mapped ${GBA_BUTTONS.find(b => b.id === id).label} to controller "${detectedButton}"`, 'success');
      cancelRemapping();
      renderControlsMapping();
    } else {
      gamepadPollInterval = requestAnimationFrame(poll);
    }
  }

  const gamepads = navigator.getGamepads();
  for (let g = 0; g < gamepads.length; g++) {
    const gp = gamepads[g];
    if (!gp) continue;
    for (let b = 0; b < gp.buttons.length; b++) {
      initialPressedStates[`gp-${g}-btn-${b}`] = gp.buttons[b].pressed;
    }
  }

  gamepadPollInterval = requestAnimationFrame(poll);
}

function resetKeyboardControls() {
  const mapping = getControlsMapping();
  GBA_BUTTONS.forEach((btn) => {
    if (!mapping[btn.id]) mapping[btn.id] = {};
    mapping[btn.id].key = btn.defaultKey;
  });
  saveControlsMapping(mapping);
  renderControlsMapping();
  showToast('Keyboard controls reset to defaults', 'info');
}

function resetGamepadControls() {
  const mapping = getControlsMapping();
  GBA_BUTTONS.forEach((btn) => {
    if (!mapping[btn.id]) mapping[btn.id] = {};
    mapping[btn.id].gamepad = btn.defaultGamepad;
  });
  saveControlsMapping(mapping);
  renderControlsMapping();
  showToast('Gamepad controls reset to defaults', 'info');
}

// ============================================================
//  7.  INITIALISATION
// ============================================================

function init() {
  loadGameLibrary();

  // ── Search & filter ────────────────────────────────────────
  const searchInput = $('#search-input');
  const genreFilter = $('#genre-filter');
  if (searchInput) searchInput.addEventListener('input', filterGames);
  if (genreFilter) genreFilter.addEventListener('change', filterGames);

  // ── Navigation ─────────────────────────────────────────────
  const backBtn = $('#back-btn');
  if (backBtn) backBtn.addEventListener('click', goBackToLibrary);

  // ── Cheats ─────────────────────────────────────────────────
  const cheatBtn = $('#cheat-btn');
  const cheatCloseBtn = $('#cheat-close-btn');
  const addCheatBtn = $('#add-cheat-btn');
  if (cheatBtn) cheatBtn.addEventListener('click', openCheatModal);
  if (cheatCloseBtn) cheatCloseBtn.addEventListener('click', closeCheatModal);
  if (addCheatBtn) addCheatBtn.addEventListener('click', addCheat);

  // ── Controls Modal ─────────────────────────────────────────
  const controlsBtn = $('#controls-btn');
  const emulatorControlsBtn = $('#emulator-controls-btn');
  const controlsCloseBtn = $('#controls-close-btn');
  const tabKeyboardBtn = $('#tab-keyboard-btn');
  const tabGamepadBtn = $('#tab-gamepad-btn');
  const resetKeyboardBtn = $('#reset-keyboard-btn');
  const resetGamepadBtn = $('#reset-gamepad-btn');

  if (controlsBtn) controlsBtn.addEventListener('click', openControlsModal);
  if (emulatorControlsBtn) emulatorControlsBtn.addEventListener('click', openControlsModal);
  if (controlsCloseBtn) controlsCloseBtn.addEventListener('click', closeControlsModal);
  if (tabKeyboardBtn) tabKeyboardBtn.addEventListener('click', () => switchControlTab('keyboard'));
  if (tabGamepadBtn) tabGamepadBtn.addEventListener('click', () => switchControlTab('gamepad'));
  if (resetKeyboardBtn) resetKeyboardBtn.addEventListener('click', resetKeyboardControls);
  if (resetGamepadBtn) resetGamepadBtn.addEventListener('click', resetGamepadControls);

  // ── Toolbar ────────────────────────────────────────────────
  const saveBtn = $('#save-btn');
  const loadBtn = $('#load-btn');
  const fullscreenBtn = $('#fullscreen-btn');
  if (saveBtn) saveBtn.addEventListener('click', triggerEmulatorSave);
  if (loadBtn) loadBtn.addEventListener('click', triggerEmulatorLoad);
  if (fullscreenBtn) fullscreenBtn.addEventListener('click', toggleFullscreen);

  // ── Modal backdrop click to close ──────────────────────────
  const cheatModal = $('#cheat-modal');
  if (cheatModal) {
    cheatModal.addEventListener('click', (e) => {
      // Close only when clicking the overlay itself, not its children
      if (e.target === cheatModal) {
        closeCheatModal();
      }
    });
  }

  const controlsModal = $('#controls-modal');
  if (controlsModal) {
    controlsModal.addEventListener('click', (e) => {
      if (e.target === controlsModal) {
        closeControlsModal();
      }
    });
  }

  // ── Global keyboard shortcuts ──────────────────────────────
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // If remapping, let the remap handler capture Escape
      if (currentRemapTarget) return;

      // If controls modal is open, close it
      if (controlsModal && controlsModal.classList.contains('active')) {
        closeControlsModal();
        return;
      }
      // If cheat modal is open, close it first
      if (cheatModal && cheatModal.classList.contains('active')) {
        closeCheatModal();
        return;
      }
      // If emulator is active, go back
      const emulatorView = $('#emulator-view');
      if (emulatorView && emulatorView.classList.contains('active')) {
        goBackToLibrary();
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
