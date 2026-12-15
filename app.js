const $ = id => document.getElementById(id);
const reduceWallMotion = matchMedia('(prefers-reduced-motion: reduce)');
const publishedWall = readPublishedWall();
const editor = $('editor');
const studioControls = editor ? initStudio(editor) : null;

const wallView = $('wall');
initWallReveal(wallView, reduceWallMotion);
initWallWeather(wallView, reduceWallMotion);

window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

function onMediaChange(query, listener) {
  if (typeof query.addEventListener === 'function') query.addEventListener('change', listener);
  else query.addListener?.(listener);
}

function searchMatcher(query) {
  const normalize = value => value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  return (...fields) => {
    if (!terms.length) return true;
    const text = normalize(fields.join(' '));
    return terms.every(term => text.includes(term));
  };
}

function readPublishedWall() {
  const seed = $('publishedStudioData');
  const playlist = $('publishedPlaylist');
  if (!seed || !playlist) return null;
  try {
    const {profile, stories} = JSON.parse(seed.textContent);
    const music = JSON.parse(playlist.textContent);
    const pages = $('publishedStoryPages')?.content;

    function mediaUrl(path) {
      if (!path) return '';
      const url = new URL(path, document.baseURI);
      const localFile = location.protocol === 'file:' && url.protocol === 'file:';
      return localFile || ['http:', 'https:', 'data:'].includes(url.protocol) ? url.href : '';
    }

    function image(parent, selector) {
      return mediaUrl(parent?.querySelector(selector)?.getAttribute('src'));
    }

    profile.avatar = image(document, '#avatarImage');
    profile.cover = image(document, '#coverImage');
    for (const story of stories) {
      const series = pages?.getElementById('truyen-' + encodeURIComponent(story.id));
      story.cover = mediaUrl(story.cover) || image(series, '.series-cover img');
      story.backdrop = mediaUrl(story.backdrop) || image(series, '.story-backdrop img');
    }
    for (const track of music.tracks) {
      track.source = mediaUrl(track.source);
      track.cover = mediaUrl(track.cover);
    }
    return {profile, music, stories};
  } catch {
    return null;
  }
}

function initStudio(form) {
  const defaults = {
    name: 'Đông Xuyên',
    alias: '',
    quote: '',
    bio: '',
    tags: '',
    avatar: '',
    cover: '',
    avatarFrame: null,
    coverFrame: null,
    theme: 'ink',
    accent: '#d4b57b',
    shape: 'circle',
    effect: 'none'
  };
  const state = {...defaults, ...publishedWall?.profile};

  const palette = {ink: '#d4b57b', paper: '#88652e', moon: '#b4b9ff', rose: '#e6a2b7'};
  const wall = $('wall');
  const profileImages = {};
  let wallAppearance;

  function safeImage(url) {
    if (location.protocol === 'file:' && /^file:\/\//i.test(url || '')) return url;
    return /^(https?:\/\/|data:image\/(png|jpeg|webp|gif|avif);base64,)/i.test(url || '') ? url : '';
  }

  function fill() {
    for (const key of Object.keys(defaults)) {
      if (form.elements[key]) form.elements[key].value = state[key];
    }
  }

  function renderImage(id, source) {
    const image = $(id);
    const url = safeImage(source);
    if (url) {
      if (image.getAttribute('src') !== url) image.src = url;
    } else {
      image.removeAttribute('src');
    }
    image.hidden = !url;
  }

  function syncWallColors() {
    const source = safeImage(state.cover);
    const frame = state.coverFrame;
    const {theme, accent} = state;
    if (wallAppearance?.source === source && wallAppearance.frame === frame &&
        wallAppearance.theme === theme && wallAppearance.accent === accent) return;
    const appearance = {source, frame, theme, accent};
    wallAppearance = appearance;
    for (const name of ['--bg', '--fg', '--muted']) wall.style.removeProperty(name);
    wall.style.setProperty('--accent', state.accent);

    function syncStoryColors() {
      const style = getComputedStyle(wall);
      for (const [name, property] of Object.entries({background: '--bg', ink: '--fg', accent: '--accent'})) {
        document.body.style.setProperty('--wall-book-' + name, style.getPropertyValue(property).trim());
      }
      const background = style.getPropertyValue('--bg').trim();
      const hasHexBackground = /^#[0-9a-f]{6}$/i.test(background);
      if (hasHexBackground) {
        const accent = style.getPropertyValue('--accent').trim();
        wall.style.setProperty('--player-accent', imageTools.readable(background, accent));
      }
    }
    syncStoryColors();
    imageTools.dominant(source, frame, 2.7).then(background => {
      if (!background || wallAppearance !== appearance) return;
      wall.style.setProperty('--bg', background);
      wall.style.setProperty('--fg', imageTools.readable(background));
      wall.style.setProperty('--muted', imageTools.readable(background, '#a2a5b3'));
      wall.style.setProperty('--accent', imageTools.readable(background, state.accent));
      syncStoryColors();
    });
  }

  function render() {
    for (const key of ['name', 'alias', 'bio']) $(key).textContent = state[key];
    $('quote').textContent = String(state.quote ?? '').normalize('NFC');
    document.body.dataset.theme = state.theme;
    document.body.style.setProperty('--accent', state.accent);
    wall.dataset.theme = state.theme;
    wall.dataset.effect = state.effect;
    $('avatarBox').classList.toggle('square', state.shape === 'square');
    for (const key of ['avatar', 'cover']) {
      const id = key + 'Image';
      renderImage(id, state[key]);
      imageTools.frameImage($(id), state[key + 'Frame']);
      profileImages[key]?.();
    }
    $('tags').replaceChildren(...state.tags.split(',').map(tag => tag.trim()).filter(Boolean).map(tag => {
      const label = document.createElement('span');
      label.textContent = tag;
      return label;
    }));
    syncWallColors();
  }

  function status(message) {
    $('status').textContent = message;
  }

  function save(event) {
    event.preventDefault();
    render();
    status('Đã áp dụng thay đổi cho lần xem này.');
    location.hash = '/wall';
  }

  form.addEventListener('input', event => {
    const key = event.target.name;
    if (!key || !(key in defaults)) return;
    state[key] = event.target.value;
    if (key === 'avatar' || key === 'cover') state[key + 'Frame'] = null;
    if (key === 'theme') {
      state.accent = palette[state.theme];
      form.elements.accent.value = state.accent;
    }
    render();
  });
  form.addEventListener('submit', save);

  for (const input of form.querySelectorAll('[data-image]')) {
    const key = input.dataset.image;
    profileImages[key] = imageTools.bind(input, {
      ratio: key === 'avatar' ? 1 : 2.7,
      round: () => key === 'avatar' && state.shape === 'circle',
      max: 2,
      error: status,
      get: () => state[key] ? {source: state[key], frame: state[key + 'Frame']} : null,
      apply: async (source, frame) => {
        $('save').disabled = true;
        try {
          state[key] = await imageTools.readData(source);
          state[key + 'Frame'] = frame;
          form.elements[key].value = '';
          render();
          status('Đã căn ảnh cho lần xem này.');
        } finally {
          $('save').disabled = false;
        }
      }
    });
  }
  $('save').addEventListener('click', save);
  for (const id of ['avatarImage', 'coverImage']) {
    $(id).onerror = () => {
      $(id).hidden = true;
      status('Không tải được ảnh. Kiểm tra đường dẫn.');
    };
  }

  fill();
  render();
  const tabs = [...document.querySelectorAll('.editor-nav [role="tab"]')];

  function selectTab(route) {
    const selected = tabs.find(tab => tab.dataset.route === route) || $('appearanceTabButton');
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      location.hash = tab.dataset.route;
    });
    tab.addEventListener('keydown', event => {
      const destinations = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1};
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      const next = tabs[(destinations[event.key] + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });
  }

  return {status, selectTab};
}

function initWallReveal(wall, reduceMotion) {
  if (typeof IntersectionObserver !== 'function') return;

  const pending = 'wall-reveal-pending';
  const arrived = 'wall-reveal-arrived';
  const visible = new Set();
  let frame = null;

  function schedule() {
    if (frame === null && visible.size) {
      frame = requestAnimationFrame(update);
    }
  }

  function update() {
    frame = null;
    const height = window.innerHeight;
    const pageEnd = document.documentElement.scrollHeight - window.scrollY;
    const wallEnd = wall.getBoundingClientRect().bottom;
    const remaining = Math.max(0, Math.min(pageEnd, wallEnd) - height);
    const revealLine = height - Math.min(height * 0.3, remaining);
    const ready = [];
    for (const element of visible) {
      if (!element.classList.contains(pending)) continue;
      const {top, bottom} = element.getBoundingClientRect();
      if (top <= revealLine && bottom > Math.max(0, top)) ready.push({element, top});
    }
    ready.sort((left, right) => left.top - right.top);
    ready.forEach(({element}, index) => reveal(element, reduceMotion.matches ? undefined : Math.min(index * 65, 195)));
  }

  function reveal(element, delay) {
    element.classList.remove(pending);
    if (delay === undefined) {
      element.classList.remove(arrived);
      element.style.removeProperty('--wall-reveal-delay');
    } else {
      element.style.setProperty('--wall-reveal-delay', delay + 'ms');
      element.classList.add(arrived);
    }
  }

  function watch(element) {
    element.classList.add(pending);
    observer.observe(element);
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting, boundingClientRect, rootBounds} of entries) {
      if (isIntersecting) {
        visible.add(target);
      } else {
        visible.delete(target);
        if (rootBounds && boundingClientRect.top >= rootBounds.bottom) {
          target.classList.remove(arrived);
          target.classList.add(pending);
        }
      }
    }
    schedule();
  });

  const blocks = [
    '.profile-intro > :is(.avatar, .chapter, h2, .alias, .ornament, blockquote, .tags)',
    '.bio > *',
    '.music-card > :is(.eyebrow, h3, .playlist-disclosure)',
    '.player-panel > :is(.record-stage, .track-info, .track-timeline, .transport)',
    '.stories > :is(.eyebrow, h3)'
  ];
  wall.querySelectorAll(blocks.join(', ')).forEach(watch);
  for (const archive of wall.querySelectorAll('#storyWall, #moreStoryWall')) {
    [...archive.children].forEach(watch);
    new MutationObserver(records => {
      for (const {addedNodes, removedNodes} of records) {
        for (const item of removedNodes) {
          if (!(item instanceof Element)) continue;
          observer.unobserve(item);
          visible.delete(item);
        }
        for (const item of addedNodes) if (item instanceof Element) watch(item);
      }
    }).observe(archive, {childList: true});
  }
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  wall.addEventListener('focusin', event => {
    const section = event.target.closest('.' + pending + ', .' + arrived);
    if (section) reveal(section);
  });
  onMediaChange(reduceMotion, schedule);
}

function initWallWeather(wall, reduceMotion) {
  const cover = wall.querySelector('.cover');
  if (!cover) return;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.className = 'wall-weather';
  canvas.setAttribute('aria-hidden', 'true');
  cover.append(canvas);

  const presets = {
    stars: {count: 32, size: 16, speed: 17, wind: 7, sway: 7, pulse: 0.45},
    petals: {count: 32, size: 24, speed: 32, wind: 15, sway: 14, pulse: 0},
    snow: {count: 58, size: 19, speed: 39, wind: 12, sway: 11, pulse: 0.1},
    fireflies: {count: 29, size: 34, speed: -12, wind: 2, sway: 18, pulse: 0.75},
    rain: {count: 65, size: 43, speed: 420, wind: -95, sway: 0, pulse: 0}
  };
  let visible = typeof IntersectionObserver !== 'function';
  let frame = null;
  let lastFrame = null;
  let elapsed = 0;
  let width = 0;
  let height = 0;
  let effect;
  let preset;
  let sprites = [];
  let particles = [];

  function setup() {
    const next = wall.dataset.effect;
    if (next !== effect) {
      effect = next;
      preset = Object.prototype.hasOwnProperty.call(presets, effect) ? presets[effect] : null;
      sprites = preset ? [weatherSprite(effect, false), weatherSprite(effect, true)] : [];
      particles = [];
    }
    canvas.hidden = !preset || reduceMotion.matches;
    const nextWidth = cover.clientWidth;
    const nextHeight = cover.clientHeight;
    if (!visible || document.hidden || canvas.hidden || !nextWidth || !nextHeight) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = lastFrame = null;
      return;
    }

    const scale = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(nextWidth * scale);
    const pixelHeight = Math.round(nextHeight * scale);
    if (width !== nextWidth || height !== nextHeight || canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      particles = [];
    }
    if (!particles.length) {
      const count = Math.round(preset.count * Math.min(1, Math.max(0.35, width * height / 220000)));
      particles = Array.from({length: count}, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        depth: 0.2 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2
      }));
    }
    if (frame === null) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    const delta = lastFrame === null ? 0 : Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    elapsed += delta;
    context.clearRect(0, 0, width, height);
    const gutter = preset.size;
    for (const particle of particles) {
      const depth = particle.depth;
      particle.x += preset.wind * depth * delta;
      particle.y += preset.speed * (0.38 + 0.62 * depth) * delta;
      if (particle.x > width + gutter) particle.x = -gutter;
      if (particle.x < -gutter) particle.x = width + gutter;
      if (particle.y > height + gutter) particle.y = -gutter;
      if (particle.y < -gutter) particle.y = height + gutter;

      const wave = Math.sin(elapsed * (0.9 + depth) + particle.phase);
      const x = particle.x + preset.sway * wave;
      const size = preset.size * (0.38 + 0.62 * depth);
      const sprite = sprites[depth > 0.68 ? 1 : 0];
      context.globalAlpha = (0.28 + 0.58 * depth) * (1 - preset.pulse * (1 - wave) / 2);
      if (effect === 'petals') {
        context.save();
        context.translate(x, particle.y);
        context.rotate(particle.phase + elapsed * (0.5 + depth) + wave * 0.4);
        context.drawImage(sprite, -size / 2, -size / 2, size, size);
        context.restore();
      } else {
        context.drawImage(sprite, x - size / 2, particle.y - size / 2, size, size);
      }
    }
    frame = requestAnimationFrame(draw);
  }

  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      setup();
    }).observe(cover);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(setup).observe(cover);
  window.addEventListener('resize', setup);
  document.addEventListener('visibilitychange', setup);
  onMediaChange(reduceMotion, setup);
  new MutationObserver(setup).observe(wall, {attributes: true, attributeFilter: ['data-effect']});
  setup();
}

function weatherSprite(effect, foreground) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const brush = tile.getContext('2d');
  brush.translate(32, 32);

  if (effect === 'petals') {
    const tint = brush.createLinearGradient(-20, -20, 20, 22);
    tint.addColorStop(0, foreground ? '#ffe1e7' : '#f5b2c2');
    tint.addColorStop(0.6, '#dc859f');
    tint.addColorStop(1, '#a95676');
    brush.fillStyle = tint;
    brush.beginPath();
    brush.moveTo(-21, 20);
    brush.bezierCurveTo(-27, 1, -13, -24, 10, -25);
    brush.bezierCurveTo(11, -19, 18, -19, 23, -22);
    brush.bezierCurveTo(31, 0, 10, 23, -21, 20);
    brush.fill();
    brush.beginPath();
    brush.moveTo(-19, 19);
    brush.quadraticCurveTo(-3, 5, 11, -13);
    brush.strokeStyle = '#ffe8ef7a';
    brush.lineWidth = 1.5;
    brush.stroke();
  } else if (effect === 'rain') {
    const water = brush.createLinearGradient(6, -30, -7, 30);
    water.addColorStop(0, '#9cc2db00');
    water.addColorStop(0.8, '#b7d6ed9c');
    water.addColorStop(1, '#e4f3ff');
    brush.strokeStyle = water;
    brush.lineWidth = foreground ? 3 : 1.7;
    brush.lineCap = 'round';
    brush.beginPath();
    brush.moveTo(6, -30);
    brush.lineTo(-7, 30);
    brush.stroke();
  } else {
    const light = brush.createRadialGradient(0, 0, 0, 0, 0, 31);
    const white = effect === 'snow';
    const green = effect === 'fireflies';
    light.addColorStop(0, white ? '#ffffff' : '#fff8ce');
    light.addColorStop(green ? 0.19 : 0.24, white ? '#e9f5ffa8' : green ? '#dce178b0' : '#e7c88883');
    light.addColorStop(1, '#ffffff00');
    brush.fillStyle = light;
    brush.fillRect(-32, -32, 64, 64);
    if (foreground && !green) {
      const rays = white ? 6 : 4;
      brush.strokeStyle = white ? '#f2f8ffe6' : '#fff5d5c9';
      brush.lineWidth = white ? 2 : 1.5;
      brush.lineCap = 'round';
      for (let i = 0; i < rays; i++) {
        brush.beginPath();
        brush.moveTo(0, 0);
        brush.lineTo(0, -19);
        if (white) {
          brush.moveTo(-5, -13);
          brush.lineTo(0, -10);
          brush.lineTo(5, -13);
        }
        brush.stroke();
        brush.rotate(Math.PI * 2 / rays);
      }
    }
  }
  return tile;
}
