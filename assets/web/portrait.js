/* The original Tyrano scene still owns every action. Reflow the two sides into
   count-aware panels. Only the two outer edges carry rails; both grids meet the video. */
(function () {
  'use strict';
  if (window.__pvHudStarted) return;
  window.__pvHudStarted = true;

  var GAME_SCENARIOS = { '2main.ks': 1, '3queen.ks': 1, '5add.ks': 1, '4ending.ks': 1 };
  var ACTIONS = ['会話', '待機', '挿入', '弱', '強', '絶頂', '止', '続行', '絶頂', '止'];
  var MAIN_RIGHT = ['序章', '手淫', 'フェラ①', 'プレス', 'フェラ②', 'アナル', '放心', '？？？', '女王'];
  var QUEEN_RED1 = ['変身', '戦闘', '調教', '敗北', '巨大化', '挿入', 'イラマ', '絶頂', '服ビリ', '挿入', '後背', '絶頂', '指導', 'バック', '絶頂', '告白', '屍', '屍地獄', '乱交', 'NEXT ▶'];
  var QUEEN_RED3 = ['二穴', '絶頂', 'プレス', '絶頂', 'フェラ', '絶頂', '首絞め', 'プレス', '絶頂', '影絵', '吊り亀', '弱', '強', '絶頂', '沈没', '終幕 ▶', '返回'];
  var ADD_RIGHT = ['電気椅子', '余談', '終幕 ▶'];
  var ART = './data/portrait/';
  var STRIP = ART + 'reflow/';
  var PANEL_W = 1352, HEADER_H = 143, GRID_H = 237, ROOMY_GRID_H = 285, FOOTER_H = 112;
  var VIDEO_W = 764, VIDEO_H = 1080, SIDE_W = 338;
  var HOLD_DELAY = 360, FAST_RATE = 2, SCRUB_PREVIEW_MS = 100;
  var SWIPE_SLOP = 14, DOUBLE_TAP_MS = 280, DOUBLE_TAP_PX = 28, SCRUB_FADE_MS = 280;

  var hud, topwrapEl, scenesEl, bottomEl, listsEl, probe, gestureEl, progressEl;
  var scrubTimeEl, scrubDeltaEl, scrubClockEl;
  var voiceEl, bgmEl, voiceFill, bgmFill, modeBtns, playBtns, utilBtns;
  var started = false;
  var elIds = new WeakMap(); var nextElId = 1;
  var state = { active: false, sig: '', entries: [], theme: 'n' };
  var volHoldUntil = 0, volEditing = null;
  var lastGeomKey = '';
  var scrub = null, settlingScrub = null, gesture = null, lastTap = null, scrubHideTimer = null;
  var suppressGestureClick = false, suppressGestureTarget = null, suppressGestureTimer = null;
  var pollTimer = null, updateFrame = null;
  var pendingControls = null, controlTimer = null;

  function isPortrait() { return window.innerHeight > window.innerWidth * 1.05; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function videoEl() { return document.getElementById('bgmovie') || document.querySelector('video'); }
  function elId(el) { var id = elIds.get(el); if (!id) { id = nextElId++; elIds.set(el, id); } return id; }
  function styleNum(el, prop) { var v = parseFloat(el.style[prop]); return isFinite(v) ? v : 0; }
  function artUrl(theme, kind, idx, on) { return STRIP + (theme === 'r3' ? 'r1' : theme) + '_' + kind + idx + (on ? '_on' : '_off') + '.png'; }
  function listArt(theme, side, i, on) {
    return STRIP + theme + '_key_' + side + i + (on ? '_on.png' : '_off.png');
  }
  function setArt(btn, url) { if (btn && btn.__pvArt !== url) { btn.style.backgroundImage = 'url("' + url + '")'; btn.__pvArt = url; } }
  function themeFor(sc, f) {
    if (sc === '3queen.ks') return Number(f.red) === 3 ? 'r3' : 'r1';
    if (sc === '5add.ks') return 'b';
    if (sc === '4ending.ks') return 'w';
    return 'n';
  }
  function applyTheme(theme) {
    state.theme = theme;
    hud.classList.toggle('pv-main', theme === 'n');
    hud.classList.toggle('pv-post', theme === 'b');
    var glass = theme === 'r1' || theme === 'r3' || theme === 'b';
    hud.classList.toggle('pv-glass', glass);
    var skin = theme === 'r3' ? 'r1' : theme;
    function layer(name, file) {
      hud.style.setProperty('--pv-' + name, 'url("' + STRIP + skin + '_' + file + '.png")');
    }
    layer('top-art', 'top'); layer('bottom-art', 'bottom');
    layer('play-art', 'transport'); layer('vol-art', 'volume'); layer('vol-on', 'volume_on');
    if (glass) {
      layer('upper', 'upper'); layer('lower', 'lower');
    } else if (theme === 'n') {
      layer('grid-art', 'grid'); layer('right-art', 'grid_right');
      layer('room-left', 'grid_roomy'); layer('room-right', 'grid_right_roomy');
    }
    playBtns.forEach(function (btn, i) {
      btn.style.setProperty('--pv-lit', 'url("' + artUrl(theme, 'play', i, true) + '")');
    });
  }

  function createHud() {
    hud = document.createElement('div'); hud.id = 'pv-hud';
    hud.innerHTML = `
      <div class="pv-panel" id="pv-topwrap">
        <div class="pv-rail pv-blue">
          <div class="pv-transport">
            <button type="button" class="pv-play" data-play="0" aria-label="−2s"></button>
            <button type="button" class="pv-play" data-play="1" aria-label="暂停"></button>
            <button type="button" class="pv-play" data-play="2" aria-label="+2s"></button>
            <button type="button" class="pv-play" data-play="3" aria-label="下一段"></button>
          </div>
          <div class="pv-volart">
            <div class="pv-volfill" id="pv-volfill-voice"></div>
            <div class="pv-volfill" id="pv-volfill-bgm"></div>
            <input type="range" id="pv-voice" min="0" max="100" step="10" aria-label="语音音量">
            <input type="range" id="pv-bgm" min="0" max="100" step="10" aria-label="BGM音量">
          </div>
        </div>
        <div id="pv-scenes" hidden></div>
      </div>
      <div id="pv-gesture"></div>
      <div id="pv-progress" aria-hidden="true">
        <div class="pv-scrub-time"><span class="pv-scrub-delta"></span><span class="pv-scrub-clock"></span></div>
        <span class="pv-scrub-track"><span class="pv-scrub-fill"></span></span>
      </div>
      <div class="pv-panel" id="pv-bottom">
        <div id="pv-lists" hidden></div>
        <div class="pv-rail pv-black">
          <div class="pv-modes">
            <button type="button" class="pv-mode-hit" data-mode="1">Normal</button>
            <button type="button" class="pv-mode-hit" data-mode="2">Auto</button>
            <button type="button" class="pv-mode-hit" data-mode="3">Loop</button>
          </div>
          <div class="pv-utils">
            <button type="button" class="pv-tb" data-tb="4">译文</button>
            <button type="button" class="pv-tb" data-tb="6">全屏</button>
            <button type="button" class="pv-tb" data-tb="5">标题</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(hud);
    topwrapEl = hud.querySelector('#pv-topwrap'); scenesEl = hud.querySelector('#pv-scenes');
    bottomEl = hud.querySelector('#pv-bottom'); listsEl = hud.querySelector('#pv-lists');
    gestureEl = hud.querySelector('#pv-gesture'); progressEl = hud.querySelector('#pv-progress');
    scrubTimeEl = progressEl.querySelector('.pv-scrub-time');
    scrubDeltaEl = progressEl.querySelector('.pv-scrub-delta');
    scrubClockEl = progressEl.querySelector('.pv-scrub-clock');
    modeBtns = hud.querySelectorAll('.pv-mode-hit'); playBtns = hud.querySelectorAll('.pv-play');
    utilBtns = hud.querySelectorAll('.pv-tb');
    voiceEl = hud.querySelector('#pv-voice'); bgmEl = hud.querySelector('#pv-bgm');
    voiceFill = hud.querySelector('#pv-volfill-voice'); bgmFill = hud.querySelector('#pv-volfill-bgm');
    bindVolume(voiceEl, 'voice'); bindVolume(bgmEl, 'bgm');

    hud.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      cancelInteraction();
      if (b.classList.contains('pv-play')) { handlePlay(parseInt(b.getAttribute('data-play'), 10)); return; }
      if (b.hasAttribute('data-tb')) {
        var tool = Number(b.getAttribute('data-tb'));
        if (tool === 4) requestControl('translation', true);
        else { if (tool === 5) clearControls(); handleUtility(tool); }
        return;
      }
      if (b.classList.contains('pv-mode-hit')) {
        requestControl('mode', Number(b.getAttribute('data-mode')) - 1); return;
      }
      if (b.hasAttribute('data-list-idx')) {
        clearControls();
        var ent = state.entries[parseInt(b.getAttribute('data-list-idx'), 10)];
        if (ent && ent.el && ent.el.isConnected) ent.el.click();
        scheduleUpdates();
      }
    });
    bindGestures();
  }

  // A mode change puts Tyrano in a short scripted wait. An original button
  // clicked there silently drops the command. Only retain settings for this clip.
  function sceneKey(stat) {
    var f = stat.f;
    return [stat.current_scenario, f.red, f.folder1, f.folder2].join('|');
  }
  function clearControls() {
    clearTimeout(controlTimer); controlTimer = null; pendingControls = null;
  }
  function requestControl(key, value) {
    var stat = TYRANO.kag.stat, scene = sceneKey(stat);
    if (!pendingControls || pendingControls.scene !== scene) {
      clearControls();
      pendingControls = { scene: scene, values: new Map() };
    }
    var values = pendingControls.values;
    // Two pending toggles cancel; the most recent selection or volume wins.
    if (key === 'translation' && values.has(key)) values.delete(key);
    else values.set(key, value);
    pendingControls.until = now() + 1500;
    if (controlTimer == null) flushControl();
  }
  function flushControl() {
    controlTimer = null;
    var q = pendingControls, stat = window.TYRANO && TYRANO.kag.stat;
    if (!q || !q.values.size || !stat || !stat.f || !state.active || document.hidden ||
        !isPortrait() || q.scene !== sceneKey(stat) || now() > q.until) {
      clearControls(); return;
    }
    if (!stat.is_wait && stat.is_strong_stop) {
      var key = q.values.keys().next().value, idx = q.values.get(key);
      q.values.delete(key);
      if (key === 'translation') handleUtility(4);
      else {
        var cls = key === 'mode' ? 'button_3' : key === 'voice' ? 'button_6' : 'button_7';
        var button = orig(cls)[idx];
        if (button) button.click();
        scheduleUpdates();
      }
    }
    if (q !== pendingControls) return;
    if (q.values.size) controlTimer = setTimeout(flushControl, 32);
    else clearControls();
  }

  function setFill(key, value) {
    var w = Math.max(0, Math.min(100, Number(value) || 0)) * 2.64;
    var el = key === 'voice' ? voiceFill : bgmFill;
    var width = w.toFixed(2) + 'px';
    if (el.style.width !== width) el.style.width = width;
  }
  function bindVolume(input, key) {
    input.addEventListener('input', function () {
      volEditing = key; volHoldUntil = now() + 600;
      setFill(key, input.value);
    });
    input.addEventListener('pointercancel', function () { volEditing = null; });
    input.addEventListener('change', function () {
      var idx = Math.round(Number(input.value) / 10);
      volEditing = null; volHoldUntil = now() + 250;
      requestControl(key, idx);
    });
  }

  function formatClock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function formatDelta(delta) {
    var sign = delta >= 0 ? '+' : '−';
    return sign + Math.abs(delta).toFixed(1) + 's';
  }
  function showScrubUi(ratio, targetSec, startSec, duration) {
    clearTimeout(scrubHideTimer); scrubHideTimer = null;
    progressEl.style.setProperty('--pv-scrub-position', (ratio * 100).toFixed(2) + '%');
    scrubDeltaEl.textContent = formatDelta(targetSec - startSec);
    scrubClockEl.textContent = formatClock(targetSec) + ' / ' + formatClock(duration);
    progressEl.classList.add('pv-scrubbing');
  }
  function hideScrubUi(immediate) {
    clearTimeout(scrubHideTimer); scrubHideTimer = null;
    if (immediate) {
      progressEl.classList.remove('pv-scrubbing');
      progressEl.style.removeProperty('--pv-scrub-position');
      return;
    }
    scrubHideTimer = setTimeout(function () {
      scrubHideTimer = null;
      if (!scrub && !settlingScrub) {
        progressEl.classList.remove('pv-scrubbing');
      }
    }, SCRUB_FADE_MS);
  }
  function sameMovie(op) {
    return state.active && !document.hidden && op.video === videoEl() &&
      op.src === (op.video.currentSrc || op.video.src);
  }
  function swipeRatio(op, x) {
    var spanSec = Math.min(op.duration, 16);
    var deltaSec = ((x - op.startX) / Math.max(1, op.rect.width)) * spanSec;
    var target = Math.max(0, Math.min(op.duration, op.startTime + deltaSec));
    return { target: target, ratio: target / op.duration };
  }
  function clearScrub(op, immediate) {
    if (op.previewTimer != null) clearTimeout(op.previewTimer);
    if (op.onSeeked) op.video.removeEventListener('seeked', op.onSeeked);
    if (scrub === op) scrub = null;
    if (settlingScrub === op) settlingScrub = null;
    hideScrubUi(!!immediate);
  }
  function dispatchScrubSeek(op, ratio, final) {
    if (!sameMovie(op)) { clearScrub(op, true); return; }
    var duration = op.video.duration;
    if (!isFinite(duration) || duration <= 0) { clearScrub(op, true); return; }
    if (op.video.seeking) {
      if (final) {
        op.finalRatio = ratio;
        op.finishing = true;
        if (scrub === op) scrub = null;
        settlingScrub = op;
      } else {
        op.pendingRatio = ratio;
      }
      return;
    }
    var target = Math.max(0, Math.min(duration, ratio * duration));
    if (Math.abs(target - op.video.currentTime) < 0.001) {
      if (final) clearScrub(op, false);
      return;
    }
    op.awaitingSeek = true;
    op.lastSeekAt = now();
    try {
      op.video.currentTime = target;
      if (final) op.finalSeekSent = true;
    } catch (e) {
      op.awaitingSeek = false;
      if (final) clearScrub(op, true);
    }
  }
  function scheduleScrubPreview(op) {
    if (scrub !== op || op.finishing || op.awaitingSeek || op.previewTimer != null ||
        op.pendingRatio == null) return;
    var remaining = Math.max(0, SCRUB_PREVIEW_MS - (now() - op.lastSeekAt));
    op.previewTimer = setTimeout(function () {
      op.previewTimer = null;
      if (scrub !== op || op.finishing || op.awaitingSeek || op.pendingRatio == null) return;
      var ratio = op.pendingRatio;
      op.pendingRatio = null;
      if (op.video.seeking) {
        op.awaitingSeek = true;
        op.pendingRatio = ratio;
        return;
      }
      dispatchScrubSeek(op, ratio, false);
    }, remaining);
  }
  function beginScrubFromGesture(g, clientX) {
    var v = g.video;
    if (!v || !isFinite(v.duration) || v.duration <= 0) return null;
    abandonSettlingScrub();
    var op = {
      id: g.id, video: v, src: g.src, target: g.target,
      rect: g.rect, startX: g.x, startTime: v.currentTime, duration: v.duration,
      awaitingSeek: v.seeking, pendingRatio: null, lastSeekAt: -Infinity,
      finishing: false, finalSeekSent: false
    };
    op.onSeeked = function () {
      if (op !== scrub && op !== settlingScrub) return;
      if (!sameMovie(op)) { clearScrub(op, true); return; }
      op.awaitingSeek = false;
      if (op.finishing) {
        if (!op.finalSeekSent) dispatchScrubSeek(op, op.finalRatio, true);
        else clearScrub(op, false);
      } else {
        scheduleScrubPreview(op);
      }
    };
    v.addEventListener('seeked', op.onSeeked);
    scrub = op;
    var cur = swipeRatio(op, clientX);
    showScrubUi(cur.ratio, cur.target, op.startTime, op.duration);
    dispatchScrubSeek(op, cur.ratio, false);
    return op;
  }
  function endScrub(ev) {
    var op = scrub;
    if (!op || (ev && op.id !== ev.pointerId)) return;
    if (ev && ev.type !== 'pointerup' && op.finishing) return;
    if (op.previewTimer != null) { clearTimeout(op.previewTimer); op.previewTimer = null; }
    if (ev && ev.type === 'pointerup' && sameMovie(op)) {
      var cur = swipeRatio(op, ev.clientX);
      showScrubUi(cur.ratio, cur.target, op.startTime, op.duration);
      op.pendingRatio = null;
      op.finalRatio = cur.ratio;
      op.finishing = true;
      scrub = null;
      settlingScrub = op;
      if (!op.awaitingSeek && !op.video.seeking) dispatchScrubSeek(op, cur.ratio, true);
      return;
    }
    clearScrub(op, true);
  }
  function abandonSettlingScrub() {
    var op = settlingScrub;
    if (!op) return;
    if (op.previewTimer != null) clearTimeout(op.previewTimer);
    if (op.onSeeked) op.video.removeEventListener('seeked', op.onSeeked);
    settlingScrub = null;
    hideScrubUi(true);
  }
  // Blank video area supports: right-side long press (2x), horizontal swipe (relative seek),
  // and double-tap (toggle native pause button in sync with the top rail).
  function origTransport() { return orig('button_1'); }
  function transportClick(index) { var a = origTransport(); if (a[index]) { a[index].click(); return true; } return false; }
  function skipWouldMissNext() {
    // Single-clip rows / last playable clip: original "next" would request a missing source.
    var k = window.TYRANO && TYRANO.kag; var sc = k && k.stat && k.stat.current_scenario; var f = (k && k.stat && k.stat.f) || {};
    var f1 = Number(f.folder1), f2 = Number(f.folder2);
    if (sc === '2main.ks' && (f1 === 1 || f1 === 7 || f1 === 8)) return true;
    if (sc === '5add.ks' && f1 === 2) return true;
    if (sc === '3queen.ks') {
      var red = Number(f.red) === 3 ? 3 : 1;
      if (red === 1 && f2 >= 19) return true;
      if (red === 3 && f2 >= 15) return true;
    }
    return false;
  }
  function doSkip() {
    if (skipWouldMissNext()) return;
    clearControls();
    transportClick(3);
  }
  function armSuppressClick(target) {
    suppressGestureClick = true;
    suppressGestureTarget = target;
    clearTimeout(suppressGestureTimer);
    suppressGestureTimer = setTimeout(function () {
      suppressGestureClick = false;
      suppressGestureTarget = null;
    }, 700);
  }
  function startHold(op) {
    if (gesture !== op || op.moved || op.swiping || !op.forward || !sameMovie(op)) return;
    lastTap = null;
    op.holding = true;
    op.rate = op.video.playbackRate;
    op.video.playbackRate = FAST_RATE;
  }
  function endGesture(ev) {
    var op = gesture;
    if (!op || (ev && op.id !== ev.pointerId)) return;
    gesture = null;
    clearTimeout(op.holdTimer);
    if (op.rate != null && op.video.playbackRate === FAST_RATE) op.video.playbackRate = op.rate;
    if (op.swiping) {
      lastTap = null;
      endScrub(ev);
      if (ev && ev.type === 'pointerup') armSuppressClick(op.target);
      return;
    }
    if (ev && ev.type === 'pointerup' && op.holding) {
      lastTap = null;
      armSuppressClick(op.target);
      return;
    }
    if (ev && ev.type === 'pointerup' && !op.moved && sameMovie(op) &&
        !document.body.classList.contains('pv-osh-live') &&
        !document.body.classList.contains('pv-script-input-live')) {
      var t = now();
      if (lastTap && lastTap.video === op.video && lastTap.src === op.src &&
          t - lastTap.at <= DOUBLE_TAP_MS &&
          Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) <= DOUBLE_TAP_PX) {
        lastTap = null;
        armSuppressClick(op.target);
        clearControls();
        transportClick(1);
        scheduleUpdates();
      } else {
        lastTap = { at: t, x: ev.clientX, y: ev.clientY, video: op.video, src: op.src };
      }
      return;
    }
    if (op.moved || !ev || ev.type !== 'pointerup') lastTap = null;
  }
  function cancelInteraction() {
    lastTap = null; endScrub(); endGesture(); abandonSettlingScrub();
  }
  function bindGestures() {
    function inVideo(x, y) {
      var r = gestureEl.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }
    function eligibleTarget(target) {
      return target && target.closest && !target.closest('#pv-hud, button, input, select, textarea, [contenteditable="true"]');
    }
    document.addEventListener('pointerdown', function (ev) {
      if (scrub || gesture || !ev.isPrimary || ev.button !== 0 || !inVideo(ev.clientX, ev.clientY) ||
          !eligibleTarget(ev.target) || document.body.classList.contains('pv-osh-live') ||
          document.body.classList.contains('pv-script-input-live')) return;
      var v = videoEl(); if (!v) return;
      var r = gestureEl.getBoundingClientRect();
      gesture = {
        id: ev.pointerId, video: v, src: v.currentSrc || v.src, target: ev.target,
        rect: r, x: ev.clientX, y: ev.clientY, moved: false, swiping: false,
        forward: ev.clientX >= r.left + r.width / 2
      };
      var op = gesture;
      op.holdTimer = setTimeout(function () { startHold(op); }, HOLD_DELAY);
    }, true);
    document.addEventListener('pointermove', function (ev) {
      var op = gesture;
      if (!op || ev.pointerId !== op.id || op.holding) return;
      var dx = ev.clientX - op.x, dy = ev.clientY - op.y;
      if (op.swiping) {
        var s = scrub;
        if (s && s.id === op.id) {
          var cur = swipeRatio(s, ev.clientX);
          s.pendingRatio = cur.ratio;
          showScrubUi(cur.ratio, cur.target, s.startTime, s.duration);
          scheduleScrubPreview(s);
        }
        return;
      }
      if (!op.moved && (Math.abs(dx) > SWIPE_SLOP || Math.abs(dy) > SWIPE_SLOP)) {
        op.moved = true;
        lastTap = null;
        clearTimeout(op.holdTimer);
        if (Math.abs(dx) >= SWIPE_SLOP && Math.abs(dx) > Math.abs(dy) * 1.2 && sameMovie(op) &&
            !document.body.classList.contains('pv-osh-live') &&
            !document.body.classList.contains('pv-script-input-live')) {
          if (beginScrubFromGesture(op, ev.clientX)) op.swiping = true;
        }
      }
    }, true);
    ['pointerup', 'pointercancel'].forEach(function (type) {
      document.addEventListener(type, endGesture, true);
    });
    document.addEventListener('click', function (ev) {
      if (!suppressGestureClick) return;
      var target = suppressGestureTarget;
      suppressGestureClick = false;
      suppressGestureTarget = null;
      clearTimeout(suppressGestureTimer);
      if (target && (ev.target === target || target.contains(ev.target) || ev.target.contains(target))) {
        ev.preventDefault(); ev.stopImmediatePropagation();
      }
    }, true);
    document.addEventListener('contextmenu', function (ev) {
      if (inVideo(ev.clientX, ev.clientY) && eligibleTarget(ev.target)) ev.preventDefault();
    }, true);
    document.addEventListener('emptied', function (ev) {
      var op = gesture || scrub || settlingScrub;
      if (op && op.video === ev.target) cancelInteraction();
    }, true);
    window.addEventListener('blur', function () { clearControls(); cancelInteraction(); });
  }

  function ensureProbe() {
    if (probe) return;
    probe = document.createElement('div'); probe.id = 'pv-safe-probe';
    document.body.appendChild(probe);
  }
  function measureInsets() {
    ensureProbe();
    var cs = getComputedStyle(probe);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  }

  function orig(cls) {
    var list = Array.prototype.slice.call(document.querySelectorAll('.fixlayer.' + cls));
    return list.filter(function (el) { return getComputedStyle(el).display !== 'none'; })
      .sort(function (a, b) { return styleNum(a, 'left') - styleNum(b, 'left') || styleNum(a, 'top') - styleNum(b, 'top'); });
  }
  function visibleList(cls) {
    var list = Array.prototype.slice.call(document.querySelectorAll('.fixlayer.' + cls));
    return list.filter(function (el) { return getComputedStyle(el).display !== 'none'; })
      .sort(function (a, b) { return styleNum(a, 'top') - styleNum(b, 'top') || styleNum(a, 'left') - styleNum(b, 'left'); });
  }
  function isNumberedButtonClass(c) { return c.indexOf('button_') === 0 && c.length > 7 && /^[0-9]+$/.test(c.slice(7)); }
  function findTitleButton() {
    var all = document.querySelectorAll('.fixlayer');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (styleNum(el, 'left') !== 1316 || styleNum(el, 'top') !== 1013) continue;
      if (el.classList.contains('fs_btn')) continue;
      var numbered = false;
      for (var k = 0; k < el.classList.length; k++) { if (isNumberedButtonClass(el.classList[k])) { numbered = true; break; } }
      if (!numbered) return el;
    }
    return null;
  }
  // Yield the video surface to live script buttons while the scenario is paused at a cue.
  function markOshioki() {
    var k = window.TYRANO && TYRANO.kag, f = k && k.stat && k.stat.f;
    var target = null;
    if (state.active && f && f.f === 'false') {
      var buttons = document.querySelectorAll('#tyrano_base .event-setting-element');
      for (var i = 0; i < buttons.length; i++) {
        var el = buttons[i];
        if (styleNum(el, 'left') !== 442 || styleNum(el, 'top') !== 169 ||
            styleNum(el, 'width') !== 564 || styleNum(el, 'height') !== 678) continue;
        target = el; break;
      }
    }
    var marked = document.querySelectorAll('#tyrano_base .pv-osh');
    for (var j = 0; j < marked.length; j++) {
      if (marked[j] !== target) marked[j].classList.remove('pv-osh');
    }
    if (target && !target.classList.contains('pv-osh')) target.classList.add('pv-osh');
    var live = !!target;
    if (live !== document.body.classList.contains('pv-osh-live')) {
      if (live) cancelInteraction();
      document.body.classList.toggle('pv-osh-live', live);
    }
  }
  function markScriptInputPriority() {
    var live = false;
    if (state.active && !document.hidden) {
      var videoRect = gestureEl.getBoundingClientRect();
      var targets = document.querySelectorAll('.layer_event_click, .event-setting-element');
      for (var i = 0; i < targets.length; i++) {
        var el = targets[i];
        if (el.closest && el.closest('#pv-hud')) continue;
        var style = getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        if (style.display === 'none' || style.visibility === 'hidden' ||
            style.pointerEvents === 'none' || !rect.width || !rect.height) continue;
        if (rect.right > videoRect.left && rect.left < videoRect.right &&
            rect.bottom > videoRect.top && rect.top < videoRect.bottom) {
          live = true; break;
        }
      }
    }
    if (live !== document.body.classList.contains('pv-script-input-live')) {
      if (live) cancelInteraction();
      document.body.classList.toggle('pv-script-input-live', live);
    }
  }
  // Merge rapid clicks; the regular poll still catches deferred changes in Tyrano.
  function scheduleUpdates() {
    if (updateFrame != null || document.hidden) return;
    updateFrame = requestAnimationFrame(function () { updateFrame = null; tick(); });
  }

  function handlePlay(i) {
    var k = window.TYRANO && TYRANO.kag;
    var sc = k && k.stat && k.stat.current_scenario;
    if (sc === '4ending.ks' && i === 3) {
      // 4ending: the 4th top-left slot is the original "早送りボタン(titleへ)" role-title shortcut.
      var all = document.querySelectorAll('.fixlayer');
      for (var n = 0; n < all.length; n++) {
        var el = all[n];
        if (styleNum(el, 'left') === 257 && styleNum(el, 'top') === 29) { el.click(); break; }
      }
    } else if (i === 3) {
      doSkip();
    } else {
      transportClick(i);
    }
    scheduleUpdates();
  }

  function handleUtility(i) {
    if (i === 4) {
      var tr = document.querySelector('.fixlayer.button_10');
      if (tr) tr.click();
    } else if (i === 6) {
      var all = document.querySelectorAll('.fixlayer');
      var fs = null;
      for (var n = 0; n < all.length; n++) {
        if (styleNum(all[n], 'left') === 1226 && styleNum(all[n], 'top') === 1013) { fs = all[n]; break; }
      }
      if (fs) fs.click();
      else { try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); } catch (e) {} }
    } else if (i === 5) {
      var title = findTitleButton(); if (title) title.click();
    }
    scheduleUpdates();
  }

  function activate(sc, f) {
    state.active = true; state.sig = ''; state.entries = [];
    document.documentElement.classList.add('pv-active'); document.body.classList.add('pv-active');
    applyTheme(themeFor(sc, f));
    clearGrids();
    lastGeomKey = '';
  }
  function deactivate() {
    if (!state.active) return;
    state.active = false; state.sig = ''; state.entries = [];
    document.documentElement.classList.remove('pv-active'); document.body.classList.remove('pv-active');
    document.body.classList.remove('pv-osh-live');
    document.body.classList.remove('pv-script-input-live');
    clearGrids(); volEditing = null;
    clearControls(); cancelInteraction();
  }

  function setAttr(el, key, value) {
    if (el.getAttribute(key) !== value) el.setAttribute(key, value);
  }
  function syncVolume(input, key, value) {
    if (volEditing === key || (pendingControls && pendingControls.values.has(key))) return;
    if (Number(input.value) !== value) input.value = value;
    setFill(key, input.value);
  }
  function updateControls(f, sc) {
    var theme = state.theme;
    var ending = sc === '4ending.ks';
    var mode = Number(f.auto) || 1;
    modeBtns.forEach(function (btn, i) {
      if (btn.hidden !== ending) btn.hidden = ending;
      if (!ending) {
        setArt(btn, artUrl(theme, 'mode', i, mode === i + 1));
        setAttr(btn, 'aria-pressed', String(mode === i + 1));
      }
    });
    var paused = String(f.pause) === 'true';
    var light = paused ? 'var(--pv-lit)' : '';
    if (playBtns[1].style.backgroundImage !== light) playBtns[1].style.backgroundImage = light;
    setAttr(playBtns[1], 'aria-label', paused ? '继续播放' : '暂停');
    setAttr(playBtns[1], 'aria-pressed', String(paused));
    setAttr(playBtns[3], 'aria-label', ending ? '标题' : '下一段');
    setArt(utilBtns[0], artUrl(theme, 'tools', 0, String(f.h) === 'true'));
    setArt(utilBtns[1], artUrl(theme, 'tools', 1, !!document.fullscreenElement));
    setArt(utilBtns[2], artUrl(theme, 'tools', 2, false));
    var hideTitle = !findTitleButton();
    if (utilBtns[2].hidden !== hideTitle) utilBtns[2].hidden = hideTitle;
    if (now() <= volHoldUntil) return;
    syncVolume(voiceEl, 'voice', Number(f.voice) || 0);
    syncVolume(bgmEl, 'bgm', Number(f.bgm) || 0);
  }

  // Native order runs down each column. Split extra rows across the middle
  // columns; e.g. 7 -> 2/3/2, 9 -> 3/3/3, 10 -> 2/3/3/2.
  function columnSizes(count, chapters) {
    if (!count) return [];
    var columns = chapters ? count : Math.min(count, Math.max(3, Math.ceil(count / 3)));
    var short = Math.floor(count / columns), extra = count % columns;
    var first = Math.floor((columns - extra) / 2);
    return Array.from({length: columns}, function (_, i) {
      return short + (i >= first && i < first + extra ? 1 : 0);
    });
  }

  function makeGrid(items, entries, chapters) {
    var sizes = columnSizes(items.length, chapters), slot = 0;
    var grid = document.createElement('div'); grid.className = 'pv-grid';
    sizes.forEach(function (size) {
      var colEl = document.createElement('div'); colEl.className = 'pv-col';
      for (var r = 0; r < size; r++) {
        var item = items[slot++];
        var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pv-btn pv-art';
        var sr = document.createElement('span'); sr.className = 'pv-sr'; sr.textContent = item.label; btn.appendChild(sr);
        btn.title = item.label; btn.setAttribute('aria-label', item.label);
        setArt(btn, item.offUrl);
        btn.setAttribute('data-list-idx', String(entries.length));
        entries.push({ el: item.el, group: item.group, value: item.value, btn: btn,
          offUrl: item.offUrl, onUrl: item.onUrl, active: false });
        colEl.appendChild(btn);
      }
      grid.appendChild(colEl);
    });
    return grid;
  }

  function clearGrids() {
    scenesEl.innerHTML = ''; scenesEl.hidden = true;
    listsEl.innerHTML = ''; listsEl.hidden = true;
  }

  function buildLists(sc, f, queenButtons) {
    if (sc === '4ending.ks') { if (state.sig !== '4ending|none') { state.sig = '4ending|none'; state.entries = []; clearGrids(); } return; }
    var theme = state.theme;
    var sig = sc + '|' + theme, entries = [], topGrids = [], bottomGrids = [];
    if (sc === '3queen.ks') {
      var red = Number(f.red) === 3 ? 3 : 1;
      var all = queenButtons || visibleList('button_2');
      var left = all.filter(function (el) { return styleNum(el, 'left') < 600; });
      var right = all.filter(function (el) { return styleNum(el, 'left') >= 600; });
      sig += '|red' + red + '|' + all.map(elId).join(',');
      if (sig === state.sig) return;
      var labels = red === 3 ? QUEEN_RED3 : QUEEN_RED1;
      // original right column (higher page numbers) -> top; original left column -> bottom
      var rightItems = right.map(function (el, i) {
        var val = i + 11; var lab = labels[val - 1] || '';
        return { el: el, group: 'folder2', value: val, label: val + ' ' + lab,
          offUrl: listArt(theme, 'r', i, false), onUrl: listArt(theme, 'r', i, true) };
      });
      var leftItems = left.map(function (el, i) {
        var val = i + 1; var lab = labels[val - 1] || '';
        return { el: el, group: 'folder2', value: val, label: val + ' ' + lab,
          offUrl: listArt(theme, 'l', i, false), onUrl: listArt(theme, 'l', i, true) };
      });
      if (rightItems.length) topGrids.push(makeGrid(rightItems, entries));
      if (leftItems.length) bottomGrids.push(makeGrid(leftItems, entries));
    } else if (sc === '2main.ks' || sc === '5add.ks') {
      var rights = visibleList('button_4');
      var lefts = visibleList('button_2');
      sig += '|' + rights.map(elId).join(',') + '|' + lefts.map(elId).join(',');
      if (sig === state.sig) return;
      var rlabels = sc === '2main.ks' ? MAIN_RIGHT : ADD_RIGHT;
      // Visible switches may have gaps. The atlas row comes from the original
      // hot spot; only the layout index is compacted when a switch is absent.
      function sourceRow(el, fallback, limit) {
        if (sc !== '2main.ks') return fallback;
        var top = styleNum(el, 'top'), row = Math.round((top - 143) / 84);
        return row >= 0 && row < limit && Math.abs(top - (143 + row * 84)) < 12 ? row : fallback;
      }
      if (rights.length) {
        var ritems = rights.map(function (el, i) {
          i = sourceRow(el, i, MAIN_RIGHT.length);
          return { el: el, group: 'folder1', value: i + 1, label: rlabels[i] || String(i + 1),
            offUrl: listArt(theme, 'r', i, false), onUrl: listArt(theme, 'r', i, true) };
        });
        topGrids.push(makeGrid(ritems, entries, sc === '5add.ks'));
      }
      if (lefts.length) {
        var litems = lefts.map(function (el, i) {
          i = sourceRow(el, i, ACTIONS.length);
          return { el: el, group: 'folder2', value: i + 1, label: ACTIONS[i] || String(i + 1),
            offUrl: listArt(theme, 'l', i, false), onUrl: listArt(theme, 'l', i, true) };
        });
        bottomGrids.push(makeGrid(litems, entries));
      }
    } else {
      sig += '|none';
      if (sig === state.sig) return;
    }
    state.sig = sig; state.entries = entries;
    scenesEl.innerHTML = '';
    for (var i = 0; i < topGrids.length; i++) scenesEl.appendChild(topGrids[i]);
    scenesEl.hidden = topGrids.length === 0;
    listsEl.innerHTML = '';
    for (var j = 0; j < bottomGrids.length; j++) listsEl.appendChild(bottomGrids[j]);
    listsEl.hidden = bottomGrids.length === 0;
  }

  function updateActive(f) {
    var f1 = Number(f.folder1), f2 = Number(f.folder2);
    for (var i = 0; i < state.entries.length; i++) {
      var e = state.entries[i];
      var cur = e.group === 'folder1' ? f1 : f2;
      var on = cur === e.value;
      if (e.active !== on || !e.btn.hasAttribute('aria-pressed')) {
        e.btn.classList.toggle('active', on);
        e.active = on; e.btn.setAttribute('aria-pressed', String(on));
        setArt(e.btn, on ? e.onUrl : e.offUrl);
      }
    }
  }

  function updateGeometry(preStory) {
    var W = window.innerWidth, H = window.innerHeight, safe = measureInsets();
    var post = state.theme === 'b';
    var key = [W, H, safe.top, safe.bottom, scenesEl.hidden, listsEl.hidden, post, preStory].join('|');
    if (key === lastGeomKey) return;
    lastGeomKey = key;
    var avail = Math.max(1, H - safe.top - safe.bottom);
    // Use spare letterbox height only. Decide for both banks together so
    // hiding one during a scene change never changes the pitch of the other.
    hud.classList.toggle('pv-pre', preStory);
    var wideTop = post ? 93 : ROOMY_GRID_H;
    var roomy = avail >= W * (VIDEO_H / VIDEO_W + (HEADER_H + wideTop + ROOMY_GRID_H + FOOTER_H) / PANEL_W);
    hud.classList.toggle('pv-roomy', roomy);
    hud.classList.toggle('pv-actions', !listsEl.hidden);
    var gridH = roomy ? ROOMY_GRID_H : GRID_H;
    var sceneH = post ? (roomy ? 93 : 69) : gridH;
    var upper = HEADER_H + (scenesEl.hidden ? 0 : sceneH);
    var lower = FOOTER_H + (listsEl.hidden ? 0 : gridH);
    var ratio = VIDEO_H / VIDEO_W + (upper + lower) / PANEL_W;
    var width = Math.min(W, avail / ratio), x = (W - width) / 2;
    var u = width / PANEL_W, s = width / VIDEO_W;
    var y = safe.top + (avail - width * ratio) / 2;
    var videoTop = y + upper * u, videoBottom = videoTop + VIDEO_H * s;
    var rs = document.documentElement.style;
    rs.setProperty('--pv-scale', s);
    rs.setProperty('--pv-left', (x - SIDE_W * s) + 'px');
    rs.setProperty('--pv-video-top', videoTop + 'px');
    rs.setProperty('--pv-video-height', (VIDEO_H * s) + 'px');
    rs.setProperty('--pv-video-left', x + 'px');
    rs.setProperty('--pv-video-width', width + 'px');
    hud.style.setProperty('--pv-u', u);
    topwrapEl.style.top = y + 'px';
    bottomEl.style.top = videoBottom + 'px';
    // Visual-only swipe HUD spans the video frame without capturing taps.
    progressEl.style.top = videoTop + 'px';
    progressEl.style.height = (VIDEO_H * s) + 'px';
  }

  function tick() {
    try {
      if (!hud || !document.body || document.hidden || (window.NyanExit && window.NyanExit.isOpen())) return;
      var op = gesture || scrub || settlingScrub;
      if (op && !sameMovie(op)) cancelInteraction();
      var k = window.TYRANO && TYRANO.kag;
      var sc = (k && k.stat && k.stat.current_scenario) || '';
      var f = k && k.stat && k.stat.f;
      // The Queen entrance is a full-width, skippable movie before the side controls exist.
      var active = !!(f && GAME_SCENARIOS[sc] && isPortrait() && document.querySelector('.fixlayer.button_6'));
      if (!active) { deactivate(); return; }
      // The chapter number changes before Tyrano installs the new button bank.
      // Keep the old layout for that interval instead of mixing two atlases.
      var queenButtons = sc === '3queen.ks' ? visibleList('button_2') : null;
      if (queenButtons && queenButtons.length !== (Number(f.red) === 3 ? 17 : 20)) return;
      if (!state.active) activate(sc, f);
      var theme = themeFor(sc, f);
      if (theme !== state.theme) { applyTheme(theme); state.sig = ''; lastGeomKey = ''; }
      markOshioki();
      markScriptInputPriority();
      buildLists(sc, f, queenButtons);
      updateControls(f, sc); updateActive(f);
      // The menu pre-story shares 4ending.ks with both actual endings.
      updateGeometry(sc === '4ending.ks' && f.jump === '4ending.ks');
    } catch (e) { if (window.console && console.warn) console.warn('[pv-hud]', e); }
  }

  // Keep a short tap on fullscreen intact. Holding it changes only the local filter.
  function bindVideoQuality() {
    var button = hud.querySelector('[data-tb="6"]');
    var notice = document.createElement('div');
    notice.id = 'pv-quality-notice'; notice.setAttribute('role', 'status');
    notice.hidden = true; hud.appendChild(notice);
    button.title = '全屏 · 长按切换实时高清';
    button.setAttribute('aria-label', button.title);
    var id = null, x = 0, y = 0, timer = 0, hideTimer = 0, refreshTimer = 0, blocked = false;
    function label() {
      var filter = window.pvResample;
      var text = { unsupported:'设备不支持，使用原画', slow:'性能不足，已回到原画',
        error:'高清不可用，使用原画', off:'原画', standby:'实时高清已开启', active:'实时高清' };
      notice.textContent = filter ? (text[filter.status()] || '原画') : text.unsupported;
    }
    function toggle() {
      var filter = window.pvResample;
      if (filter) filter.setEnabled(!filter.isEnabled());
      clearTimeout(hideTimer); clearTimeout(refreshTimer);
      label(); notice.hidden = false;
      refreshTimer = setTimeout(label, 850);
      hideTimer = setTimeout(function () { notice.hidden = true; }, 2100);
    }
    function clear() { id = null; clearTimeout(timer); }
    button.addEventListener('pointerdown', function (ev) {
      if (!ev.isPrimary || ev.button !== 0) return;
      clear(); blocked = false; id = ev.pointerId;
      x = ev.clientX; y = ev.clientY;
      timer = setTimeout(function () { blocked = true; toggle(); }, 650);
      try { button.setPointerCapture(id); } catch (err) {}
    });
    button.addEventListener('pointermove', function (e) {
      if (id === e.pointerId && Math.hypot(e.clientX - x, e.clientY - y) > 12) clear();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      button.addEventListener(type, function (e) { if (e.pointerId === id) clear(); });
    });
    button.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    button.addEventListener('click', function (e) {
      if (blocked && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); }
      blocked = false;
    });
    window.addEventListener('nyan-exit-change', function (ev) {
      if (!ev.detail) { scheduleUpdates(); return; }
      clear(); clearControls(); cancelInteraction();
      volEditing = null; volHoldUntil = 0; notice.hidden = true;
    });
    window.addEventListener('blur', clear);
    window.addEventListener('pagehide', clear);
  }

  function start() {
    if (started) return; started = true;
    createHud(); ensureProbe();
    document.addEventListener('pause', function (ev) {
      if (ev.target === videoEl() && state.active) { markOshioki(); scheduleUpdates(); }
    }, true);
    document.addEventListener('play', function (ev) {
      if (ev.target === videoEl() && state.active) scheduleUpdates();
    }, true);
    document.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('.pv-osh')) scheduleUpdates();
    }, true);
    bindVideoQuality();
    var inputObserver = new MutationObserver(function () {
      if (!state.active || document.hidden) return;
      markOshioki();
      markScriptInputPriority();
    });
    inputObserver.observe(document.body, {
      attributes: true, attributeFilter: ['class', 'hidden', 'style'], childList: true, subtree: true
    });
    window.addEventListener('resize', function () { if (state.active) { lastGeomKey = ''; tick(); } });
    window.addEventListener('orientationchange', function () { setTimeout(function () { if (state.active) { lastGeomKey = ''; tick(); } }, 150); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (state.active) { lastGeomKey = ''; tick(); } });
    function suspend() {
      clearControls(); cancelInteraction(); volEditing = null; volHoldUntil = 0;
      if (pollTimer != null) { clearInterval(pollTimer); pollTimer = null; }
      if (updateFrame != null) { cancelAnimationFrame(updateFrame); updateFrame = null; }
    }
    function resume() {
      if (document.hidden || pollTimer != null) return;
      pollTimer = setInterval(tick, 120);
      lastGeomKey = ''; tick();
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) suspend(); else resume(); });
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', resume);
    resume();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
