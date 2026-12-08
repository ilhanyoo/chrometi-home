"use strict";
(() => {
  const stage = document.querySelector('[data-dit-stage]');
  if (stage) {
    const lines = JSON.parse(stage.querySelector('script[type="application/json"]').textContent);
    const say = stage.querySelector('[data-dit-line]'), tag = stage.querySelector('[data-dit-tag]');
    const art = stage.querySelectorAll('[data-dit-art]');
    const brands = { aio: 'AIOudit', video: 'VIDEOudit', darak: 'daraktok', look: 'LookAmigo' };
    const toggle = stage.querySelector('[data-dit-toggle]'), next = stage.querySelector('[data-dit-next]');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const order = ['aio', 'video', 'darak', 'look'];
    const beam = stage.querySelector('.ditx-scan-beam');
    let step = 0, elapsed = 0, frame = 0, previous = null, paused = motion.matches;
    function display() {
      const brand = order[step % order.length];
      const following = order[(step + 1) % order.length];
      const captions = lines.filter(line => line.svc === brand);
      tag.textContent = brands[brand];
      say.textContent = captions[Math.floor(step / order.length) % captions.length].text;
      stage.dataset.brand = brand;
      stage.classList.toggle('is-video', brand === 'video');
      art.forEach(image => {
        const key = image.dataset.ditArt;
        if (key === 'look' && (key === brand || key === following)) {
          const lookLines = lines.filter(line => line.svc === 'look');
          const index = Math.floor((key === brand ? step : step + 1) / order.length);
          const src = lookLines[index % lookLines.length].art;
          if (image.getAttribute('src') !== src) image.setAttribute('src', src);
        }
        image.hidden = key !== brand && key !== following;
        image.classList.toggle('ditx-incoming', key === following);
        image.setAttribute('aria-hidden', String(key !== brand));
      });
    }
    function paint() {
      const progress = Math.max(0, Math.min(1, (elapsed - 2000) / 1600));
      stage.style.setProperty('--scan-edge', progress * 100 + '%');
      beam.style.opacity = Math.min(1, progress * 12, (1 - progress) * 12);
    }
    function tick(now) {
      if (previous !== null) elapsed += Math.min(now - previous, 100);
      previous = now;
      if (elapsed >= 3600) { step++; elapsed = 0; display(); }
      paint();
      frame = requestAnimationFrame(tick);
    }
    function playback() {
      cancelAnimationFrame(frame);
      previous = null;
      toggle.textContent = paused ? '재생' : '멈춤';
      toggle.setAttribute('aria-pressed', String(paused));
      if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
    }
    toggle.addEventListener('click', () => { paused = !paused; playback(); });
    next.addEventListener('click', () => {
      if (paused) { step++; elapsed = 0; display(); }
      else elapsed = Math.max(elapsed, 2000);
      paint();
    });
    motion.addEventListener('change', () => { paused = motion.matches; playback(); });
    document.addEventListener('visibilitychange', playback);
    display(); paint(); playback();
  }
  const faces = document.querySelector('[data-dit-faces]');
  if (faces) {
    const buttons = document.querySelectorAll('[data-palette]');
    buttons.forEach(button => button.addEventListener('click', () => {
      const palette = button.dataset.palette;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      faces.classList.toggle('is-video', palette === 'video');
      faces.querySelectorAll('img[data-face]').forEach(img => { img.src = `../assets/dit/dit-${palette}-${img.dataset.face}.svg`; });
    }));
  }
})();
