// Android back and Tyrano's return-to-title action share this overlay.
(function () {
  'use strict';
  var root, opener, titleMode, pending, session, closing = false, closeTimer;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isOpen() { return !!session; }
  function find(id) { return root.querySelector('#nx-' + id); }
  function flags() {
    var kag = window.TYRANO && TYRANO.kag;
    return kag && kag.stat && kag.stat.f || {};
  }
  function showError(text) {
    if (!session) return;
    var status = find('status');
    status.textContent = text;
    status.hidden = false;
    status.scrollIntoView({block: 'nearest'});
  }
  var REPO_URL = 'https://github.com/CAPTCHAAAAA/punishment-nyannyan-r-tyrano-android-enhancements';
  function storeError() { showError('无法打开浏览器，请在 DLsite 搜索 RJ01543217。'); }
  function repoError() { showError('无法打开浏览器，请访问 ' + REPO_URL + '。'); }
  function request(action) {
    if (!session || pending || closing) return;
    if (!window.appJsInterface || !appJsInterface.onPanelAction) {
      if (action === 'store') storeError();
      else if (action === 'repo') repoError();
      else showError('当前环境无法执行此操作，请返回游戏。');
      return;
    }
    find('status').hidden = true;
    pending = action;
    if (action === 'store' || action === 'repo') appJsInterface.onPanelAction();
    else dismiss();
  }
  function takeAction() {
    var action = session && pending;
    pending = null;
    return action;
  }

  // Only release playback that this panel actually interrupted. Never write game state.
  function holdMedia(node) {
    if (!session || node.paused || node.ended || !node.isConnected) return;
    if (node.tagName !== 'AUDIO' && node.id !== 'bgmovie' && !node.closest('#tyrano_base')) return;
    if (!session.media.has(node)) session.media.set(node, node.getAttribute('src'));
    node.pause();
  }
  function onPlay(event) { holdMedia(event.target); }
  function hold() {
    session = { media: new Map(), sounds: [] };
    window.dispatchEvent(new CustomEvent('nyan-exit-change', {detail: true}));
    document.addEventListener('play', onPlay, true);
    document.querySelectorAll('video,audio').forEach(holdMedia);
    var howls = window.Howler && Howler._howls || [];
    howls.forEach(function (sound) {
      if (sound.playing()) { session.sounds.push(sound); sound.pause(); }
    });
  }
  function release() {
    var state = session;
    session = null;
    document.removeEventListener('play', onPlay, true);
    var f = flags();
    state.media.forEach(function (src, node) {
      if (!node.isConnected || node.ended || !node.paused || node.getAttribute('src') !== src) return;
      if (node.id === 'bgmovie' && (String(f.pause) === 'true' || f.f === 'false')) return;
      var play = node.play();
      if (play) play.catch(function () {});
    });
    state.sounds.forEach(function (sound) {
      if (Howler._howls.indexOf(sound) >= 0 && !sound.playing()) sound.play();
    });
    window.dispatchEvent(new CustomEvent('nyan-exit-change', {detail: false}));
  }

  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key !== 'Tab') return;
    var buttons = root.querySelectorAll('button');
    var index = Array.prototype.indexOf.call(buttons, document.activeElement);
    event.preventDefault();
    buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
  }
  function isolate(event) {
    if (!session || (!closing && root.contains(event.target))) return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
  }
  function stop(event) { event.stopPropagation(); }
  var inputEvents = ['pointerdown','pointermove','pointerup','touchstart','touchmove','touchend',
    'mousedown','mousemove','mouseup','click','dblclick','wheel','keydown','keyup','keypress','contextmenu'];
  function create() {
    root = document.createElement('div');
    root.id = 'nyan-exit';
    root.hidden = true;
    root.innerHTML = `
      <section class="nx-card ny-glass" role="dialog" aria-modal="true" aria-labelledby="nx-heading" aria-describedby="nx-warning">
        <div class="nx-copy">
          <h1 id="nx-heading"></h1>
          <p id="nx-warning">未保存的进度将会丢失。</p>
          <div class="nx-authors">
            <header><span>Punishment NyanNyan R</span><span id="nx-version"></span></header>
            <dl>
              <dt>原作</dt><dd lang="ja">ぬるぬる坊主</dd>
              <dt>Android 移植</dt><dd><span>GitHub · </span><button type="button" id="nx-author">CAPTCHAAAAA</button></dd>
            </dl>
          </div>
          <div class="nx-support">
            <p>若你从其他渠道下载了本作，欢迎支持原作者。</p>
            <button type="button" id="nx-store">前往 <span>DLsite</span> 购买正版</button>
            <p id="nx-status" role="status" hidden></p>
          </div>
        </div>
        <div class="nx-actions">
          <button type="button" id="nx-cancel">继续游戏</button>
          <button type="button" id="nx-confirm"></button>
        </div>
      </section>`;
    find('cancel').onclick = close;
    find('author').onclick = function () { request('repo'); };
    find('store').onclick = function () { request('store'); };
    find('confirm').onclick = function () { request(titleMode ? 'title' : 'exit'); };
    root.addEventListener('keydown', onKey);
    root.addEventListener('transitionend', function (event) {
      if (closing && event.target === root.querySelector('.nx-card') && event.propertyName === 'opacity') finishClose();
    });
    root.addEventListener('click', function (ev) { if (ev.target === root) close(); });
    inputEvents.forEach(function (event) { root.addEventListener(event, stop); });
    document.body.appendChild(root);
  }
  function open(version, fontScale, returnToTitle) {
    if (!document.body || session) return;
    if (!root) create();
    titleMode = !!returnToTitle;
    opener = document.activeElement;
    find('heading').textContent = titleMode ? '返回标题画面？' : '退出游戏？';
    find('confirm').textContent = titleMode ? '返回标题' : '退出游戏';
    find('version').textContent = version ? 'v' + version : '';
    find('status').hidden = true;
    root.style.setProperty('--nx-scale', Math.min(2, Math.max(1, Number(fontScale) || 1)));
    if (!root.isConnected) document.body.appendChild(root);
    root.classList.toggle('nx-large', Number(fontScale) > 1.16);
    root.classList.add('nx-enter');
    root.hidden = false;
    hold();
    // Commit the starting transform before transitioning; fast cancellations reverse in place.
    root.getBoundingClientRect();
    root.classList.replace('nx-enter','nx-visible');
    inputEvents.forEach(function (event) { window.addEventListener(event, isolate, {capture:true, passive:false}); });
    find('cancel').focus({preventScroll:true});
    root.querySelector('.nx-copy').scrollTop = 0;
  }
  function close() {
    if (!session || closing) return;
    pending = null;
    dismiss();
  }
  function dismiss() {
    closing = true;
    root.classList.remove('nx-visible');
    if (reduceMotion.matches || document.hidden) finishClose();
    else closeTimer = setTimeout(finishClose, 340); // WebView may drop transitionend on suspension.
  }
  function finishClose() {
    if (!closing || root.hidden) return;
    clearTimeout(closeTimer);
    root.hidden = true;
    if (pending === 'title' || pending === 'exit') {
      // Keep audio and input held until Android finishes or reloads the activity.
      appJsInterface.onPanelAction();
      return;
    }
    closing = false;
    inputEvents.forEach(function (event) { window.removeEventListener(event, isolate, true); });
    release();
    if (opener && opener.isConnected && opener.focus) opener.focus({preventScroll:true});
    opener = null;
  }
  function toggle(version, scale) { if (session) close(); else open(version, scale, false); }
  window.NyanExit = {open:open, toggle:toggle, close:close, isOpen:isOpen, takeAction:takeAction, storeError:storeError, repoError:repoError};
})();
