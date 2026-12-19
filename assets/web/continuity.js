// Keep the stage painted while Tyrano replaces a movie. Only the live video owns input/audio.
(function () {
  'use strict';
  let cover = null;
  let cue = null;
  const live = v => v && v.isConnected && v === document.getElementById('bgmovie');
  function clearCover(layer) {
    if (!layer || cover !== layer) return;
    cover = null;
    clearTimeout(layer.timer);
    layer.canvas.remove();
    if (layer.dispose) layer.dispose();
  }
  function freeze(v) {
    if (!live(v) || v.readyState < 2 || !v.videoWidth || v.seeking || v.style.display === 'none') return null;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.setAttribute('aria-hidden','true');
    canvas.id = 'nyan-frame-hold';
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;pointer-events:none;z-index:0';
    try { canvas.getContext('2d', {alpha:false}).drawImage(v,0,0); }
    catch (_) { return null; }
    clearCover(cover);
    v.after(canvas);
    return cover = {canvas:canvas};
  }
  function untilPaint(v, layer) {
    if (!layer || layer !== cover) return;
    if (layer.dispose) layer.dispose();
    clearTimeout(layer.timer);
    // Same stacking order as the film, behind Tyrano's own buttons and subtitles.
    v.after(layer.canvas);
    let frame = 0, raf = 0;
    const finish = () => clearCover(layer);
    const ready = () => {
      if (raf || v.readyState < 2 || v.seeking || v.style.display === 'none') return;
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(finish); });
    };
    if (v.requestVideoFrameCallback) frame = v.requestVideoFrameCallback(finish);
    for (const name of ['playing','seeked','loadeddata']) v.addEventListener(name,ready);
    v.addEventListener('error',finish);
    layer.dispose = () => {
      for (const name of ['playing','seeked','loadeddata']) v.removeEventListener(name,ready);
      v.removeEventListener('error',finish);
      if (frame && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(frame);
      cancelAnimationFrame(raf);
    };
    layer.timer = setTimeout(finish,1200);
    if (!frame || v.paused) ready();
  }
  function releaseCue(keep) {
    const current = cue;
    if (!current) return;
    cue = null;
    current.dispose();
    if (!keep) clearCover(current.layer);
  }
  function cut(previous) {
    if (!previous) {
      releaseCue(false); clearCover(cover);
      return;
    }
    previous.pause();
    if (cue) releaseCue(true); else freeze(previous);
    previous.remove();
    if (cover) {
      clearTimeout(cover.timer);
      const pending = cover;
      pending.timer = setTimeout(() => clearCover(pending),1500);
    }
  }
  function bind(v) {
    if (live(v) && cover) untilPaint(v,cover);
  }
  // A cue's next whole second is the original, authored action frame. Prepare it
  // on the same decoder while the original prompt remains visible and silent.
  function hold(v) {
    v.pause();
    if (!live(v) || v.seeking || cue || v.readyState < 2 || document.hidden) return;
    const end = Math.floor(v.currentTime) + 1;
    if (end >= v.duration || end - v.currentTime < 0.06) return;
    const layer = freeze(v);
    if (!layer) return;
    const within = () => Math.abs(v.currentTime - end) < 0.025;
    const cancel = () => { if (cue && cue.layer === layer) releaseCue(false); };
    const moved = () => { if (!within()) cancel(); };
    // Tyrano's canplay handler calls play() even on a paused seek.
    const gate = ev => { if (within() && v.paused) ev.stopImmediatePropagation(); else cancel(); };
    // A chapter exit can remove the video without running the zero-time cut tag.
    const removal = new MutationObserver(() => { if (!live(v)) cancel(); });
    removal.observe(v.parentNode, {childList:true});
    const listeners = {seeking:moved, play:cancel, error:cancel, emptied:cancel, canplay:gate};
    for (const name in listeners) v.addEventListener(name,listeners[name],true);
    cue = {v, end, layer, dispose() {
      removal.disconnect();
      for (const name in listeners) v.removeEventListener(name,listeners[name],true);
    }};
    try { v.currentTime = end; } catch (_) { cancel(); }
  }
  function held(v) {
    return !!(cue && cue.v === v && Math.abs(v.currentTime - cue.end) < 0.025);
  }
  function advance(v) {
    if (!live(v)) return;
    if (held(v)) {
      const layer = cue.layer;
      releaseCue(true);
      if (v.seeking || v.readyState < 2) untilPaint(v,layer);
      else clearCover(layer);
    } else {
      releaseCue(false);
      v.currentTime = Math.floor(v.currentTime)+1;
    }
    v.play();
  }
  window.NyanContinuity = {cut,bind,hold,held,advance};
})();
