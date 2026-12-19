(function () {
  'use strict';
  // The intro and selector share a scenario. Only the selector calls show().
  let box, guide, base, observer, frame, timer;
  let active = false, hinted = false;

  function setMode(mode) {
    clearTimeout(timer);
    const open = mode === 'open';
    box.dataset.mode = mode;
    box.setAttribute('aria-expanded', String(open));
    box.setAttribute('aria-label', open ? '收起操作手势：' + guide.innerText : '查看操作手势');
    guide.setAttribute('aria-hidden', String(!open));
  }

  function suspend() {
    cancelAnimationFrame(frame);
    if (box.hidden) return;
    box.hidden = true;
    setMode('idle');
  }

  function layout() {
    if (!active || document.hidden || (window.NyanExit && window.NyanExit.isOpen())) return suspend();
    const rect = base.getBoundingClientRect();
    const start = Math.ceil(rect.bottom);
    if (!rect.height || innerHeight <= innerWidth * 1.05 || start >= innerHeight) return suspend();
    // Keep the touch target entirely in the lower letterbox, outside the scaled scene.
    box.style.setProperty('--ny-tip-top', start + 'px');
    box.hidden = false;
    const space = box.clientHeight;
    box.classList.toggle('ny-tip-compact', space <= 140);
    if (guide.offsetTop + guide.offsetHeight + 8 > space ||
        guide.offsetLeft + guide.offsetWidth + 8 > box.clientWidth) return suspend();
    if (!hinted) {
      hinted = true;
      setMode('hint');
      timer = setTimeout(() => setMode('idle'), 3000);
    }
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  }

  function visibility(event) {
    if (document.hidden || event.type === 'pagehide' || (event.type === 'nyan-exit-change' && event.detail)) suspend();
    else schedule();
  }

  function init() {
    base = document.getElementById('tyrano_base');
    box = document.createElement('button');
    box.id = 'nyan-title-tips';
    box.type = 'button';
    box.hidden = true;
    box.innerHTML = `
      <span class="ny-tip-hint"><b>轻触此处</b>查看手势</span>
      <span class="ny-tip-guide" aria-hidden="true">
        <span class="ny-tip-group"><b>双击</b><span>暂停<i>/</i>继续</span><b>长按右侧</b><span>2 倍速</span></span>
        <span class="ny-tip-group"><b>横划</b><span>调整进度</span><b>长按全屏</b><span>原画<i>/</i>高清</span></span>
      </span>`;
    guide = box.querySelector('.ny-tip-guide');
    box.addEventListener('click', function (event) {
      event.stopPropagation();
      if (!box.hidden) setMode(box.dataset.mode === 'open' ? 'idle' : 'open');
    });
    box.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || box.dataset.mode !== 'open') return;
      event.stopPropagation();
      setMode('idle');
    });
    // Tyrano handles touches on the document; a tap here must never advance the scene.
    ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick'].forEach(function (type) {
      box.addEventListener(type, event => event.stopPropagation());
    });
    document.body.appendChild(box);
    observer = new MutationObserver(schedule);
  }

  function listen(enabled) {
    const action = enabled ? 'addEventListener' : 'removeEventListener';
    window[action]('resize', schedule);
    window[action]('nyan-exit-change', visibility);
    window[action]('pagehide', visibility);
    window[action]('pageshow', visibility);
    document[action]('visibilitychange', visibility);
  }

  window.NyanTitleTips = {
    show() {
      if (!box) init();
      if (!active) {
        active = true;
        observer.observe(base, {attributes: true, attributeFilter: ['style']});
        listen(true);
      }
      schedule();
    },
    hide() {
      if (!active) return;
      active = false;
      suspend();
      observer.disconnect();
      listen(false);
    }
  };
})();
