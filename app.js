/* Landing page: firmware detection, in-place exploit runner, autoscroll log, AppCache UI. */
(function () {
  'use strict';

  var TARGET_FW = '12.00';
  var HEN_KEY = 'monohen.hen';
  var CHAIN_KEY = 'monohen.chain';
  var DEFAULT_CHAIN = 'afterglow';
  var CHAINS = [
    { id: 'afterglow', name: 'Afterglow', mark: 'AG', note: 'default · recommended' },
    { id: 'lapse', name: 'Lapse', mark: 'LP', note: 'fallback · up to 12.02' }
  ];
  var PAYLOAD_NAME = window.LATEST_GOLDHEN || 'goldhen/goldhen_v2.4b18.14.bin';
  var PAYLOAD_PATH = './payloads/' + PAYLOAD_NAME;

  var MAX_ATTEMPTS = 3;
  var RETRY_DELAY = 15;
  var WATCHDOG_MS = 90000;

  var THEME_KEY = 'monohen.theme';
  var DEFAULT_THEME = 'glyph';
  var THEMES = [
    { id: 'glyph', name: 'Glyph', note: 'black · white · one red', bg: '#000000', fg: '#F2F2F2', mark: '#D71921' },
    { id: 'phosphor', name: 'Phosphor', note: 'green CRT', bg: '#020602', fg: '#9dffbb', mark: '#39ff6a' },
    { id: 'amber', name: 'Amber', note: 'warm monitor', bg: '#120a00', fg: '#ffd39b', mark: '#ffb000' },
    { id: 'ice', name: 'Ice', note: 'cyan terminal', bg: '#020a10', fg: '#bdefff', mark: '#5ee7ff' },
    { id: 'paper', name: 'Paper', note: 'light, no glow', bg: '#E9E9E9', fg: '#0B0B0B', mark: '#4A4A4A' },
    { id: 'synthwave', name: 'Synthwave', note: 'magenta + cyan', bg: '#0d0018', fg: '#f3d9ff', mark: '#ff3ea5' },
    { id: 'gameboy', name: 'Game Boy', note: 'olive LCD', bg: '#0f1a05', fg: '#c4d87a', mark: '#9bbc0f' }
  ];

  var els = {
    start: document.getElementById('start-btn'),
    startLabel: document.getElementById('start-label'),
    fw: document.getElementById('fw-value'),
    notice: document.getElementById('notice'),
    badge: document.getElementById('mode-badge'),
    console: document.getElementById('console'),
    logPanel: document.getElementById('DebugConsole'),
    clear: document.getElementById('clear-btn'),
    cacheBtn: document.getElementById('cache-btn'),
    cacheFill: document.getElementById('cache-fill'),
    cacheLabel: document.getElementById('cache-label'),
    themeBtn: document.getElementById('theme-btn'),
    themePanel: document.getElementById('theme-panel'),
    themeGrid: document.getElementById('theme-grid'),
    themeClose: document.getElementById('theme-close'),
    themeColor: document.getElementById('theme-color'),
    henBtn: document.getElementById('hen-btn'),
    henPanel: document.getElementById('hen-panel'),
    henGrid: document.getElementById('hen-grid'),
    henClose: document.getElementById('hen-close'),
    chainBtn: document.getElementById('chain-btn'),
    chainPanel: document.getElementById('chain-panel'),
    chainGrid: document.getElementById('chain-grid'),
    chainClose: document.getElementById('chain-close')
  };

  var mode = 'demo';
  var demoTimers = [];
  var attempt = 1;
  var running = false;
  var finished = false;
  var kernelStage = false;
  var watchdogTimer = null;
  var retryInterval = null;
  var cacheReady = false;

  function sessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function sessionSet(key, value) {
    try { sessionStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  function sessionRemove(key) {
    try { sessionStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function themeStorageGet() {
    try { return localStorage.getItem(THEME_KEY); } catch (e) {
      try { return sessionStorage.getItem(THEME_KEY); } catch (e2) { return null; }
    }
  }

  function themeStorageSet(id) {
    try { localStorage.setItem(THEME_KEY, id); return; } catch (e) { /* fall through */ }
    try { sessionStorage.setItem(THEME_KEY, id); } catch (e2) { /* ignore */ }
  }

  function findTheme(id) {
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return null;
  }

  function currentThemeId() {
    var id = document.documentElement.getAttribute('data-theme');
    if (!findTheme(id)) id = themeStorageGet();
    return findTheme(id) ? id : DEFAULT_THEME;
  }

  function markActiveTheme(id) {
    if (!els.themeGrid) return;
    var options = els.themeGrid.getElementsByClassName('theme-option');
    for (var i = 0; i < options.length; i++) {
      var active = options[i].getAttribute('data-theme-id') === id;
      options[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function applyTheme(id, persist) {
    var theme = findTheme(id) || findTheme(DEFAULT_THEME);
    document.documentElement.setAttribute('data-theme', theme.id);
    if (persist) themeStorageSet(theme.id);
    if (els.themeColor) els.themeColor.setAttribute('content', theme.bg);
    if (els.themeBtn) {
      els.themeBtn.setAttribute('aria-label', 'Theme: ' + theme.name);
      els.themeBtn.setAttribute('title', 'Theme: ' + theme.name);
    }
    markActiveTheme(theme.id);
  }

  function setThemePanel(open) {
    if (!els.themePanel) return;
    if (open) closePanelsExcept(els.themePanel);
    els.themePanel.hidden = !open;
    if (els.themeBtn) els.themeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open || !els.themeGrid) return;
    var target = els.themeGrid.querySelector('.theme-option[aria-pressed="true"]') ||
      els.themeGrid.querySelector('.theme-option');
    if (target) target.focus();
  }

  function buildThemePicker() {
    if (!els.themeGrid) return;
    els.themeGrid.textContent = '';
    var current = currentThemeId();

    for (var i = 0; i < THEMES.length; i++) {
      var theme = THEMES[i];
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-option';
      button.setAttribute('data-theme-id', theme.id);
      button.setAttribute('aria-pressed', theme.id === current ? 'true' : 'false');

      var swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = theme.bg;

      var line = document.createElement('span');
      line.className = 'theme-swatch-line';
      line.style.background = theme.fg;
      swatch.appendChild(line);

      var dot = document.createElement('span');
      dot.className = 'theme-swatch-dot';
      dot.style.background = theme.mark;
      swatch.appendChild(dot);

      var copy = document.createElement('span');
      copy.className = 'theme-option-copy';

      var name = document.createElement('span');
      name.className = 'theme-option-name';
      name.textContent = theme.name;
      copy.appendChild(name);

      var note = document.createElement('span');
      note.className = 'theme-option-note';
      note.textContent = theme.note;
      copy.appendChild(note);

      button.appendChild(swatch);
      button.appendChild(copy);
      button.addEventListener('click', function (id) {
        return function () { applyTheme(id, true); };
      }(theme.id), false);

      els.themeGrid.appendChild(button);
    }
  }

  function closePanelsExcept(active) {
    var panels = [
      { panel: els.themePanel, btn: els.themeBtn },
      { panel: els.henPanel, btn: els.henBtn },
      { panel: els.chainPanel, btn: els.chainBtn }
    ];
    for (var i = 0; i < panels.length; i++) {
      if (!panels[i].panel || panels[i].panel === active) continue;
      panels[i].panel.hidden = true;
      if (panels[i].btn) panels[i].btn.setAttribute('aria-expanded', 'false');
    }
  }

  function wirePanel(btn, panel, closeBtn, setOpen) {
    if (!btn || !panel) return;
    btn.addEventListener('click', function () {
      setOpen(panel.hidden);
    }, false);
    if (closeBtn) closeBtn.addEventListener('click', function () {
      setOpen(false);
      btn.focus();
    }, false);
    document.addEventListener('click', function (event) {
      if (panel.hidden) return;
      if (panel.contains(event.target) || btn.contains(event.target)) return;
      setOpen(false);
    }, false);
    document.addEventListener('keydown', function (event) {
      if (panel.hidden) return;
      if (event.key === 'Escape' || event.keyCode === 27) {
        setOpen(false);
        btn.focus();
      }
    }, false);
  }

  function henLabel(file) {
    var match = /^goldhen_v(.+)\.bin$/.exec(String(file).split('/').pop());
    return match ? 'v' + match[1] : file;
  }

  function henStorageGet() {
    try { return localStorage.getItem(HEN_KEY); } catch (e) {
      try { return sessionStorage.getItem(HEN_KEY); } catch (e2) { return null; }
    }
  }

  function henStorageSet(file) {
    try { localStorage.setItem(HEN_KEY, file); return; } catch (e) { /* fall through */ }
    try { sessionStorage.setItem(HEN_KEY, file); } catch (e2) { /* ignore */ }
  }

  function goldhenFiles() {
    var list = window.GOLDHEN_VERSIONS;
    if (!list || !list.length) list = [window.LATEST_GOLDHEN || 'goldhen/goldhen_v2.4b18.14.bin'];
    return list.slice();
  }

  function defaultHen() {
    var files = goldhenFiles();
    return window.LATEST_GOLDHEN || files[files.length - 1];
  }

  function findHen(file) {
    var files = goldhenFiles();
    for (var i = 0; i < files.length; i++) {
      if (files[i] === file) return files[i];
    }
    return null;
  }

  function currentHenFile() {
    return findHen(henStorageGet()) || defaultHen();
  }

  function markActiveHen(file) {
    if (!els.henGrid) return;
    var options = els.henGrid.getElementsByClassName('theme-option');
    for (var i = 0; i < options.length; i++) {
      var active = options[i].getAttribute('data-hen-file') === file;
      options[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function selectHen(file, persist) {
    var chosen = findHen(file) || defaultHen();
    if (persist) henStorageSet(chosen);
    PAYLOAD_NAME = chosen;
    PAYLOAD_PATH = './payloads/' + chosen;
    if (els.henBtn) {
      els.henBtn.setAttribute('aria-label', 'GoldHEN: ' + henLabel(chosen));
      els.henBtn.setAttribute('title', 'GoldHEN ' + henLabel(chosen));
    }
    markActiveHen(chosen);
    refreshReadyNotice();
  }

  function setHenPanel(open) {
    if (!els.henPanel) return;
    if (open) closePanelsExcept(els.henPanel);
    els.henPanel.hidden = !open;
    if (els.henBtn) els.henBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open || !els.henGrid) return;
    var target = els.henGrid.querySelector('.theme-option[aria-pressed="true"]') ||
      els.henGrid.querySelector('.theme-option');
    if (target) target.focus();
  }

  function buildHenPicker() {
    if (!els.henGrid) return;
    els.henGrid.textContent = '';
    var files = goldhenFiles();
    var current = currentHenFile();
    var latest = defaultHen();

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-option';
      button.setAttribute('data-hen-file', file);
      button.setAttribute('aria-pressed', file === current ? 'true' : 'false');

      var mark = document.createElement('span');
      mark.className = 'option-mark';
      mark.textContent = 'GH';
      button.appendChild(mark);

      var copy = document.createElement('span');
      copy.className = 'theme-option-copy';

      var name = document.createElement('span');
      name.className = 'theme-option-name';
      name.textContent = 'GoldHEN';
      copy.appendChild(name);

      var note = document.createElement('span');
      note.className = 'theme-option-note';
      note.textContent = henLabel(file) + (file === latest ? ' · latest' : '');
      copy.appendChild(note);

      button.appendChild(copy);
      button.addEventListener('click', function (target) {
        return function () {
          if (running) return;
          selectHen(target, true);
          setHenPanel(false);
          if (els.henBtn) els.henBtn.focus();
        };
      }(file), false);

      els.henGrid.appendChild(button);
    }
  }

  function chainStorageGet() {
    try { return localStorage.getItem(CHAIN_KEY); } catch (e) {
      try { return sessionStorage.getItem(CHAIN_KEY); } catch (e2) { return null; }
    }
  }

  function chainStorageSet(id) {
    try { localStorage.setItem(CHAIN_KEY, id); return; } catch (e) { /* fall through */ }
    try { sessionStorage.setItem(CHAIN_KEY, id); } catch (e2) { /* ignore */ }
  }

  function findChain(id) {
    for (var i = 0; i < CHAINS.length; i++) {
      if (CHAINS[i].id === id) return CHAINS[i];
    }
    return null;
  }

  function currentChainId() {
    var id = chainStorageGet();
    return findChain(id) ? id : DEFAULT_CHAIN;
  }

  function selectedChain() {
    return findChain(currentChainId()) || findChain(DEFAULT_CHAIN);
  }

  function markActiveChain(id) {
    if (!els.chainGrid) return;
    var options = els.chainGrid.getElementsByClassName('theme-option');
    for (var i = 0; i < options.length; i++) {
      var active = options[i].getAttribute('data-chain-id') === id;
      options[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function selectChain(id, persist) {
    var chain = findChain(id) || findChain(DEFAULT_CHAIN);
    if (persist) chainStorageSet(chain.id);
    window.MONOHEN_CHAIN = chain.id;
    if (els.chainBtn) {
      els.chainBtn.setAttribute('aria-label', 'Exploit chain: ' + chain.name);
      els.chainBtn.setAttribute('title', 'Exploit ' + chain.name);
    }
    markActiveChain(chain.id);
    refreshReadyNotice();
  }

  function setChainPanel(open) {
    if (!els.chainPanel) return;
    if (open) closePanelsExcept(els.chainPanel);
    els.chainPanel.hidden = !open;
    if (els.chainBtn) els.chainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open || !els.chainGrid) return;
    var target = els.chainGrid.querySelector('.theme-option[aria-pressed="true"]') ||
      els.chainGrid.querySelector('.theme-option');
    if (target) target.focus();
  }

  function buildChainPicker() {
    if (!els.chainGrid) return;
    els.chainGrid.textContent = '';
    var current = currentChainId();

    for (var i = 0; i < CHAINS.length; i++) {
      var chain = CHAINS[i];
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-option';
      button.setAttribute('data-chain-id', chain.id);
      button.setAttribute('aria-pressed', chain.id === current ? 'true' : 'false');

      var mark = document.createElement('span');
      mark.className = 'option-mark';
      mark.textContent = chain.mark;
      button.appendChild(mark);

      var copy = document.createElement('span');
      copy.className = 'theme-option-copy';

      var name = document.createElement('span');
      name.className = 'theme-option-name';
      name.textContent = chain.name;
      copy.appendChild(name);

      var note = document.createElement('span');
      note.className = 'theme-option-note';
      note.textContent = chain.note;
      copy.appendChild(note);

      button.appendChild(copy);
      button.addEventListener('click', function (id) {
        return function () {
          if (running) return;
          selectChain(id, true);
          setChainPanel(false);
          if (els.chainBtn) els.chainBtn.focus();
        };
      }(chain.id), false);

      els.chainGrid.appendChild(button);
    }
  }

  function refreshReadyNotice() {
    if (mode !== 'ps4' || running || finished) return;
    setNotice('Ready. Press Start to load GoldHEN ' + henLabel(PAYLOAD_NAME) + ' via ' + selectedChain().name + '.');
  }

  function isPS4() {
    return navigator.userAgent.indexOf('PlayStation 4') !== -1;
  }

  function detectFirmware() {
    var userAgent = navigator.userAgent;
    var match = userAgent.match(/PlayStation 4\/([0-9.]+)/);
    if (match) return match[1];

    // Fallback for PS4 browsers that format the firmware differently.
    var start = userAgent.indexOf('5.0 (') + 19;
    var end = userAgent.indexOf(') Apple');
    if (start > 18 && end > start) {
      return userAgent.substring(start, end).replace('layStation 4/', '').trim();
    }
    return null;
  }

  function scrollLog() {
    els.logPanel.scrollTop = els.logPanel.scrollHeight;
  }

  function log(message, kind) {
    if (els.console.textContent === 'Ready.' || els.console.textContent === '--') {
      els.console.textContent = '';
    }
    var span = document.createElement('span');
    span.textContent = message + '\n';
    if (kind) span.className = kind;
    els.console.appendChild(span);
    scrollLog();
  }

  function setNotice(text, kind) {
    els.notice.textContent = text;
    els.notice.className = 'notice' + (kind ? ' ' + kind : '');
  }

  function setBadge(text, kind) {
    els.badge.textContent = text;
    els.badge.className = 'badge' + (kind ? ' ' + kind : '');
  }

  function setCacheProgress(percent, text) {
    els.cacheFill.style.width = Math.max(0, Math.min(100, percent)) + '%';
    els.cacheLabel.textContent = text;
  }

  function clearRunTimers() {
    if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
    if (retryInterval) { clearInterval(retryInterval); retryInterval = null; }
  }

  function clearRetryState() {
    sessionRemove('jbAttempt');
    sessionRemove('jbRetryPending');
    sessionRemove('jbRetryReason');
  }

  function setupCache() {
    var cache = window.applicationCache;

    if (!cache) {
      els.cacheBtn.disabled = true;
      setCacheProgress(0, 'Offline cache is not supported in this browser. The PS4 browser will cache automatically.');
      return;
    }

    function downloading() {
      els.cacheBtn.disabled = true;
      setCacheProgress(0, 'Downloading files for offline use…');
    }

    function finished(text, kind) {
      els.cacheBtn.disabled = false;
      setCacheProgress(100, text);
      els.cacheLabel.style.color = kind === 'bad' ? 'var(--accent)' : '';
    }

    cache.addEventListener('checking', function () {
      setCacheProgress(0, 'Checking offline cache…');
    }, false);

    cache.addEventListener('noupdate', function () {
      cacheReady = true;
      finished('Already cached — ready offline.');
    }, false);

    cache.addEventListener('downloading', downloading, false);

    cache.addEventListener('progress', function (event) {
      if (event.lengthComputable && event.total > 0) {
        var percent = Math.round((event.loaded / event.total) * 100);
        setCacheProgress(percent, 'Caching files… ' + percent + '%');
      } else {
        setCacheProgress(50, 'Caching files…');
      }
    }, false);

    cache.addEventListener('cached', function () {
      cacheReady = true;
      finished('Cached — this host now works offline.');
      log('Offline cache ready.', 'ok');
    }, false);

    cache.addEventListener('updateready', function () {
      try { cache.swapCache(); } catch (e) { /* ignore */ }
      cacheReady = true;
      if (running) {
        finished('Update ready — reload after this run finishes.');
        log('Offline cache updated. Reload manually after this run.', 'ok');
        return;
      }
      finished('Update ready — reloading…');
      log('Offline cache updated. Reloading…', 'ok');
      setTimeout(function () { location.reload(); }, 350);
    }, false);

    cache.addEventListener('error', function () {
      // AppCache still checks the manifest when the network is up but DNS is
      // blocked (e.g. 127.0.0.1). If this document already has a cache, that
      // error is normal. Only report a real failure on a first uncached visit.
      var uncached = typeof cache.UNCACHED === 'number' ? cache.UNCACHED : 0;
      var hasCache = cacheReady ||
        (typeof cache.status === 'number' && cache.status !== uncached) ||
        navigator.onLine === false;

      if (hasCache) {
        cacheReady = true;
        els.cacheBtn.disabled = false;
        setCacheProgress(100, 'Offline — using cached copy.');
        return;
      }
      finished('Cache failed. Check your connection, that manifest.appcache is served as text/cache-manifest, and that every listed file exists.', 'bad');
    }, false);

    cache.addEventListener('obsolete', function () {
      cacheReady = false;
      finished('Cache was removed by the browser.', 'bad');
    }, false);

    els.cacheBtn.addEventListener('click', function () {
      if (running) return;
      setCacheProgress(0, 'Checking for updates…');
      try {
        cache.update();
      } catch (e) {
        setCacheProgress(0, 'Cache check already in progress.');
      }
    }, false);
  }

  function runDemo() {
    var lines = [
      ['Demo mode — no exploit is executed on a desktop browser.', 'grey'],
      ['Detected console: PS4 / 12.00 (simulated)', ''],
      ['Loading ufm42\'s wobkot exploit chain (' + selectedChain().name + ')…', ''],
      ['[+] Agent: Mozilla/5.0 (PlayStation 4 12.00)', ''],
      ['[+] ===USERLAND===', ''],
      ['[+] WebKit primitive established', 'ok'],
      ['[+] ===KERNEL===', ''],
      ['[+] ' + selectedChain().name + ' kernel exploit: base found', 'ok'],
      ['[+] Achieved jailbreak !!', 'ok'],
      ['[+] Loading ' + PAYLOAD_PATH, ''],
      ['[+] ===END===', 'ok']
    ];

    els.start.disabled = true;
    els.console.textContent = '';
    log('Starting…', 'grey');

    lines.forEach(function (item, index) {
      demoTimers.push(setTimeout(function () {
        log(item[0], item[1]);
        if (index === lines.length - 1) {
          els.start.disabled = false;
          log('Demo complete.', 'ok');
        }
      }, (index + 1) * 350));
    });
  }

  function rebootNeeded(reason) {
    if (!running || finished) return;

    finished = true;
    running = false;
    clearRunTimers();
    clearRetryState();
    document.body.classList.remove('running');

    mode = 'reboot';
    els.start.disabled = true;
    els.startLabel.textContent = 'Reboot needed';
    setNotice('Kernel stage did not finish. Fully reboot the PS4, then press Start again.', 'bad');
    log('Attempt ' + attempt + ' stopped at kernel stage: ' + reason, 'bad');
    log('Fully reboot the PS4 before trying again.', 'bad');
  }

  function succeed() {
    if (!running || finished) return;

    finished = true;
    running = false;
    clearRunTimers();
    clearRetryState();
    document.body.classList.remove('running');

    mode = 'ps4';
    els.start.disabled = false;
    els.startLabel.textContent = 'Start again';
    setNotice('Jailbreak complete — GoldHEN ' + henLabel(PAYLOAD_NAME) + ' loaded.');
    log('Jailbreak complete.', 'ok');
  }

  function failAttempt(reason) {
    if (!running || finished) return;

    // Hand kernel-stage failures to rebootNeeded before clearing the run state,
    // since rebootNeeded itself ignores calls made after the run has finished.
    if (kernelStage) {
      rebootNeeded(reason);
      return;
    }

    finished = true;
    running = false;
    clearRunTimers();
    document.body.classList.remove('running');
    log('Attempt ' + attempt + ' failed: ' + reason, 'bad');

    if (attempt >= MAX_ATTEMPTS) {
      clearRetryState();
      mode = 'ps4';
      els.start.disabled = false;
      els.startLabel.textContent = 'Retry';
      setNotice('Attempt ' + attempt + ' failed. Press Retry to try again.', 'bad');
      return;
    }

    var next = attempt + 1;
    sessionSet('jbAttempt', String(next));
    sessionSet('jbRetryPending', '1');
    sessionSet('jbRetryReason', reason);
    log('Reloading for a fresh retry…', 'warn');
    window.location.reload();
  }

  function stopRetry() {
    clearRunTimers();
    clearRetryState();

    mode = 'ps4';
    els.start.disabled = false;
    els.startLabel.textContent = 'Retry';
    setNotice('Auto retry stopped. Press Retry to try again.', 'warn');
    log('Auto retry stopped.', 'warn');
  }

  function watchChain() {
    // The vendored chain owns window.onerror / onunhandledrejection and logs
    // failures itself. We observe its progress so the early error hook above
    // never triggers a reload once kernel memory is unstable.
    try {
      if (typeof logger === 'undefined' || !logger || typeof logger.log !== 'function') return;
      var originalLog = logger.log;
      logger.log = function (prefix, msg) {
        if (String(msg).indexOf('===KERNEL===') !== -1) kernelStage = true;
        return originalLog.call(logger, prefix, msg);
      };
    } catch (e) {
      /* ignore */
    }

    // Translate only the PS4 notification text. The vendored files stay
    // unmodified; userland.js defines notify(), so wrap it right after it loads.
    try {
      if (typeof window.load_script !== 'function') return;
      var originalLoadScript = window.load_script;
      window.load_script = function (src) {
        return originalLoadScript(src).then(function () {
          if (String(src).indexOf('src/wobkot/userland.js') === -1) return;
          if (typeof window.notify !== 'function' || window.notify.__monohenWrapped) return;

          var originalNotify = window.notify;
          var wrapped = function (msg) {
            if (String(msg) === 'Jailbroken !!') msg = 'Success';
            return originalNotify(msg);
          };
          wrapped.__monohenWrapped = true;
          window.notify = wrapped;
        });
      };
    } catch (e) {
      /* ignore */
    }
  }

  function beginAttempt(number, automatic) {
    clearRunTimers();

    attempt = number;
    running = true;
    finished = false;
    kernelStage = false;
    document.body.classList.add('running');

    window.MONOHEN_CHAIN = selectedChain().id;
    sessionSet('payload_path', PAYLOAD_PATH);
    sessionSet('jbAttempt', String(attempt));
    sessionRemove('jbRetryPending');
    sessionRemove('jbRetryReason');

    els.start.disabled = true;
    els.startLabel.textContent = automatic ? 'Auto retry ' + attempt : 'Running…';
    setNotice(automatic
      ? 'Automatic retry ' + attempt + ' of ' + MAX_ATTEMPTS + '…'
      : 'Starting exploit chain…');
    log((automatic ? 'Auto-retry' : 'Starting') + ' attempt ' + attempt + ' of ' + MAX_ATTEMPTS + '…', 'ok');
    log('Chain: ' + selectedChain().name + ' · GoldHEN ' + henLabel(PAYLOAD_NAME), 'grey');
    log('Payload: ' + PAYLOAD_PATH, 'grey');

    watchdogTimer = setTimeout(function () {
      if (kernelStage) {
        rebootNeeded('timed out after kernel stage');
      } else {
        failAttempt('timed out before kernel stage');
      }
    }, WATCHDOG_MS);

    var script = document.createElement('script');
    script.src = './src/wobkot/main.js';
    script.onerror = function () {
      failAttempt('could not load src/wobkot/main.js');
    };
    script.onload = watchChain;
    document.body.appendChild(script);
  }

  function startPendingRetry(savedAttempt) {
    mode = 'stopretry';
    var reason = sessionGet('jbRetryReason');
    var remaining = RETRY_DELAY;

    setBadge('PS4 · 12.00', 'ok');
    els.start.disabled = false;
    els.startLabel.textContent = 'Stop retry (' + remaining + 's)';
    setNotice('Retrying in ' + remaining + 's… (attempt ' + savedAttempt + ' of ' + MAX_ATTEMPTS + ')', 'warn');
    log('Previous attempt failed' + (reason ? ': ' + reason : '') + '.', 'bad');

    retryInterval = setInterval(function () {
      remaining--;
      if (remaining <= 0) {
        clearInterval(retryInterval);
        retryInterval = null;
        sessionRemove('jbRetryPending');
        sessionRemove('jbRetryReason');
        beginAttempt(savedAttempt, true);
        return;
      }
      els.startLabel.textContent = 'Stop retry (' + remaining + 's)';
      setNotice('Retrying in ' + remaining + 's… (attempt ' + savedAttempt + ' of ' + MAX_ATTEMPTS + ')', 'warn');
    }, 1000);
  }

  function start() {
    if (mode === 'demo') {
      runDemo();
      return;
    }
    if (mode === 'stopretry') {
      stopRetry();
      return;
    }
    if (mode === 'wrongfw' || mode === 'reboot') return;

    beginAttempt(1, false);
  }

  window.jailbreakSuccess = function () { succeed(); };

  function earlyFailure(reason) {
    // Only retry errors that happen before the kernel stage. Once the kernel
    // exploit is running, a reload can turn a bad state into a panic/shutdown.
    if (!running || finished || kernelStage) return;
    failAttempt(reason);
  }

  window.addEventListener('error', function (event) {
    earlyFailure('Error: ' + (event && event.message ? event.message : 'unknown error'));
  }, false);

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    earlyFailure('Unhandled error: ' + (reason && reason.message ? reason.message : String(reason)));
  }, false);

  function init() {
    var ps4 = isPS4();
    var fw = detectFirmware();

    els.fw.textContent = ps4 ? (fw || 'unknown') : 'not a PS4';
    els.clear.addEventListener('click', function () {
      for (var i = 0; i < demoTimers.length; i++) clearTimeout(demoTimers[i]);
      demoTimers = [];
      els.console.textContent = '';
      scrollLog();
    }, false);
    els.start.addEventListener('click', start, false);

    applyTheme(currentThemeId(), false);
    buildThemePicker();
    buildHenPicker();
    buildChainPicker();
    selectHen(currentHenFile(), false);
    selectChain(currentChainId(), false);

    wirePanel(els.themeBtn, els.themePanel, els.themeClose, setThemePanel);
    wirePanel(els.henBtn, els.henPanel, els.henClose, setHenPanel);
    wirePanel(els.chainBtn, els.chainPanel, els.chainClose, setChainPanel);

    var pending = sessionGet('jbRetryPending') === '1';
    var savedAttempt = parseInt(sessionGet('jbAttempt'), 10);
    if (!savedAttempt || savedAttempt < 1 || savedAttempt > MAX_ATTEMPTS) savedAttempt = 1;

    if (ps4 && fw === TARGET_FW && pending) {
      setupCache();
      startPendingRetry(savedAttempt);
      return;
    }

    if (ps4 && fw === TARGET_FW) {
      mode = 'ps4';
      setBadge('PS4 · 12.00', 'ok');
      setNotice('Ready. Press Start to load GoldHEN ' + henLabel(PAYLOAD_NAME) + ' via ' + selectedChain().name + '.');
      els.start.disabled = false;
      log('PS4 12.00 detected. Ready.', 'ok');
      log('Selected HEN: GoldHEN ' + henLabel(PAYLOAD_NAME) + ' · Chain: ' + selectedChain().name, 'grey');
    } else if (ps4) {
      mode = 'wrongfw';
      setBadge('PS4 · ' + (fw || 'unknown'), 'warn');
      setNotice('This host targets firmware 12.00 only. Detected ' + (fw || 'unknown') + '.', 'bad');
      els.startLabel.textContent = 'Unsupported firmware';
      log('Unsupported firmware: ' + (fw || 'unknown'), 'bad');
    } else {
      mode = 'demo';
      setBadge('DESKTOP DEMO', 'warn');
      setNotice('Desktop preview: Start streams a simulated log. Real exploitation runs on a PS4 with 12.00.');
      els.startLabel.textContent = 'Start demo';
      els.start.disabled = false;
      log('Desktop preview mode.', 'grey');
    }

    setupCache();
  }

  init();
})();
