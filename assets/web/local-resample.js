/* Optional local video scaling. The engine's own video remains visible and owns all timing. */
(function () {
  'use strict';
  const key = 'pv.localResample.v1';
  let enabled = false, state = 'off', suspended = false;
  let gpu = null, movie = null, callback = null, watchdog = null, observer = null;
  let watchedVideo = null, appearance = null;
  const mediaEvents = ['loadeddata', 'playing', 'pause', 'ended', 'emptied', 'waiting', 'seeking', 'seeked', 'ratechange', 'error'];

  // Combine the two positive inner Catmull-Rom weights using hardware linear
  // filtering on the border taps. Keep the inner 2x2 samples for the local range.
  const vertex = `attribute vec2 pos;
    varying highp vec2 uv;
    void main() {
      gl_Position = vec4(pos, 0., 1.);
      uv = pos * vec2(.5,-.5) + .5;
    }`;
  const fragment = `precision highp float;
    varying highp vec2 uv;
    uniform sampler2D image;
    const vec2 size = vec2(764.,1080.);
    vec3 sampleAt(vec2 p) { return texture2D(image, p/size).rgb; }
    void main() {
      vec2 p = uv * size - .5, t = fract(p), o = floor(p) + .5;
      vec2 a = -.5*t*(1.-t)*(1.-t), d = -.5*t*t*(1.-t);
      vec2 b = 1. + t*t*(1.5*t-2.5), c = t*(.5+t*(2.-1.5*t));
      vec2 h = b+c, m = o+c/h;
      vec3 tl = sampleAt(o), tr = sampleAt(o+vec2(1.,0.));
      vec3 bl = sampleAt(o+vec2(0.,1.)), br = sampleAt(o+1.);
      vec3 upper = a.x*sampleAt(o-1.) + h.x*sampleAt(vec2(m.x,o.y-1.)) + d.x*sampleAt(o+vec2(2.,-1.));
      vec3 lower = a.x*sampleAt(o+vec2(-1.,2.)) + h.x*sampleAt(vec2(m.x,o.y+2.)) + d.x*sampleAt(o+2.);
      vec3 edges = a.x*sampleAt(vec2(o.x-1.,m.y)) + d.x*sampleAt(vec2(o.x+2.,m.y));
      vec3 rgb = a.y*upper + d.y*lower + h.y*edges + b.y*(b.x*tl+c.x*tr) + c.y*(b.x*bl+c.x*br);
      vec3 lo = min(min(tl,tr),min(bl,br)), hi = max(max(tl,tr),max(bl,br));
      gl_FragColor = vec4(mix(rgb,clamp(rgb,lo,hi),.8),1.);
    }`;

  function createRenderer() {
    const canvas = document.createElement('canvas');
    canvas.id = 'pv-resample'; canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText = 'position:absolute;left:338px;top:0;width:764px;height:1080px;pointer-events:none;visibility:hidden';
    const gl = canvas.getContext('webgl', { alpha:false, antialias:false, depth:false, stencil:false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const location = gl.getAttribLocation(program,'pos');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0); gl.enableVertexAttribArray(location);
    const target = gl.TEXTURE_2D;
    gl.bindTexture(target,gl.createTexture());
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    canvas.addEventListener('webglcontextlost', () => {
      if (gpu && gpu.canvas === canvas) fail('error');
    });
    return {canvas,gl};
  }

  function stop() {
    if (movie && callback !== null) movie.cancelVideoFrameCallback(callback);
    clearTimeout(watchdog); callback = null; movie = null;
    if (gpu) {
      gpu.canvas.style.visibility = 'hidden';
      gpu.canvas.remove();
    }
    state = enabled ? 'standby' : 'off';
  }
  function dispose() {
    stop();
    if (gpu) {
      const gl = gpu.gl; gpu = null;
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }
  }
  function fail(reason) {
    listen(false); dispose(); state = reason;
  }
  function eligible(v) {
    return enabled && !suspended && !document.hidden && v && v.parentNode && v.parentNode.id === 'tyrano_base' &&
      document.body.classList.contains('pv-active') && !document.body.classList.contains('pv-osh-live') &&
      v.videoWidth === 764 && v.videoHeight === 1080 && !v.paused && !v.ended && !v.seeking && !v.error &&
      v.playbackRate === 1 && v.readyState >= 2 && v.style.display !== 'none' && v.style.visibility !== 'hidden' &&
      (!v.style.opacity || Number(v.style.opacity) === 1);
  }
  function start(v,width,height) {
    if (typeof v.requestVideoFrameCallback !== 'function' || typeof v.cancelVideoFrameCallback !== 'function') {
      fail('unsupported'); return;
    }
    if (!gpu) gpu = createRenderer();
    if (!gpu) { fail('unsupported'); return; }
    const { canvas, gl } = gpu;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) { fail('unsupported'); return; }
    gl.viewport(0,0,width,height);
    canvas.style.zIndex = v.style.zIndex || '0';
    movie = v;
    // A sibling at the same layer preserves the existing caption and input ordering.
    v.after(canvas);
    const src = v.currentSrc;
    let previous = 0, slow = 0, samples = 0;
    function draw(now, meta) {
      if (movie !== v) return;
      callback = null;
      if (!eligible(v) || !v.isConnected || src !== v.currentSrc || canvas.previousSibling !== v) { stop(); return; }
      try {
        const begin = performance.now();
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);
        gl.drawArrays(gl.TRIANGLES,0,3);
        // Only synchronise for the first upload; never read back video pixels.
        if (state !== 'active') {
          if (gl.getError() !== gl.NO_ERROR) { fail('error'); return; }
          canvas.style.visibility = 'visible'; state = 'active';
        }
        if (previous && (meta.mediaTime-previous > .052 || performance.now()-begin > 22)) slow++;
        previous = meta.mediaTime;
        if (++samples >= 24) {
          if (slow >= 5) { fail('slow'); return; }
          slow = samples = 0;
        }
        clearTimeout(watchdog);
        watchdog = setTimeout(() => { if (movie === v) fail('slow'); },350);
        callback = v.requestVideoFrameCallback(draw);
      } catch (error) { fail('error'); }
    }
    callback = v.requestVideoFrameCallback(draw);
  }
  function refresh(event) {
    if (!enabled || !document.body || !observer) return;
    const v = document.getElementById('bgmovie');
    // The engine may fade a new movie in after its initial playing event.
    if (watchedVideo !== v) {
      watchedVideo = v;
      appearance.disconnect();
      if (v) appearance.observe(v,{attributes:true,attributeFilter:['style','src']});
    }
    if (!eligible(v) || (event && event.type === 'waiting' && event.target === v)) { stop(); return; }
    const bounds = v.getBoundingClientRect();
    const height = Math.round(bounds.height * window.devicePixelRatio);
    const width = Math.round(height*764/1080);
    if (height <= 1080 || width > 1920 || Math.abs(bounds.width*3-bounds.height*4) > 1) { stop(); return; }
    if (movie === v && gpu.canvas.width === width && gpu.canvas.height === height && gpu.canvas.previousSibling === v) return;
    stop();
    try { start(v,width,height); } catch (error) { fail('error'); }
  }
  function pageState(event) {
    suspended = event.type === 'pagehide' || event.type === 'blur';
    refresh();
  }
  function listen(on) {
    if (observer) { observer.disconnect(); observer = null; }
    if (appearance) { appearance.disconnect(); appearance = null; watchedVideo = null; }
    if (on) {
      appearance = new MutationObserver(refresh);
      observer = new MutationObserver(refresh);
      observer.observe(document.body,{attributes:true,attributeFilter:['class']});
      observer.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
      const base = document.getElementById('tyrano_base');
      if (base) observer.observe(base,{childList:true});
    }
    const action = on ? 'addEventListener' : 'removeEventListener';
    for (const type of mediaEvents) document[action](type,mediaChanged,true);
    document[action]('visibilitychange',refresh);
    window[action]('pagehide',pageState); window[action]('pageshow',pageState);
    window[action]('resize',refresh);
    window[action]('blur',pageState); window[action]('focus',pageState);
  }
  function mediaChanged(event) {
    if (event.target.id === 'bgmovie' || event.target === movie) refresh(event);
  }
  function sync() {
    listen(false); dispose(); suspended = false;
    if (enabled && document.body) { listen(true); refresh(); }
  }
  try { enabled = localStorage.getItem(key) === '1'; } catch (error) { /* Storage optional. */ }
  window.pvResample = {
    isEnabled: () => enabled,
    status: () => state,
    setEnabled(value) {
      enabled = !!value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); } catch (error) { /* Session only. */ }
      sync(); return state;
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',sync,{once:true});
  else sync();
})();
