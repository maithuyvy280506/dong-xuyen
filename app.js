const $ = id => document.getElementById(id);
const reduceWallMotion = matchMedia('(prefers-reduced-motion: reduce)');
const editor = $('editor');
const studioControls = editor ? initStudio(editor) : null;

const wallView = $('wall');
if (wallView) {
  initWallReveal(wallView, reduceWallMotion);
  initWallWeather(wallView, reduceWallMotion);
}

const publishedPlaylist = $('publishedPlaylist');
if (publishedPlaylist) {
  initPublishedNavigation();
  runPublishedPlayer(JSON.parse(publishedPlaylist.textContent));
}

function onMediaChange(query, listener) {
  if (typeof query.addEventListener === 'function') query.addEventListener('change', listener);
  else query.addListener?.(listener);
}

function initStudio(form) {
  const defaults = {
    name: 'Trình Ngạn Khương',
    alias: 'Một người qua vạn dặm giang hồ',
    quote: '“Nhân gian như mộng, chỉ mong một đời không phụ lòng mình.”',
    bio: 'Giữa dòng đời vạn biến, có những câu chuyện chưa từng được kể.\n\nĐây là nơi lưu giữ những dấu chân, những cuộc gặp gỡ và những hồi ức của nhân vật.',
    tags: 'OC, Cổ phong, Roleplay',
    avatar: '',
    cover: '',
    avatarFrame: null,
    coverFrame: null,
    theme: 'ink',
    accent: '#d4b57b',
    shape: 'circle',
    effect: 'stars'
  };
  let state = {...defaults};
  try {
    state = {...defaults, ...JSON.parse(localStorage.getItem('gh-wall-v1') || '{}')};
  } catch {}

  const palette = {ink: '#d4b57b', paper: '#88652e', moon: '#b4b9ff', rose: '#e6a2b7'};
  const wall = $('wall');
  const profileImages = {};
  let wallColorKey = '';
  let wallAppearance = Promise.resolve();

  function safeImage(url) {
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
    const key = JSON.stringify([source, frame, state.theme, state.accent]);
    if (key === wallColorKey) return;
    wallColorKey = key;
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
      const dark = hasHexBackground && imageTools.readable(background) === '#ffffff';
      document.body.style.setProperty('--wall-book-scheme', dark ? 'dark' : 'light');
    }
    syncStoryColors();
    wallAppearance = imageTools.dominant(source, frame, 2.7).then(background => {
      if (!background || key !== wallColorKey) return;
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

  function save() {
    try {
      localStorage.setItem('gh-wall-v1', JSON.stringify(state));
      status('Đã lưu trên trình duyệt này.');
      return true;
    } catch {
      status('Bộ nhớ trình duyệt đã đầy. Hãy dùng ảnh nhỏ hơn hoặc xuất HTML.');
      return false;
    }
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
    status('Có thay đổi chưa lưu.');
  });
  form.addEventListener('submit', event => event.preventDefault());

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
          status('Đã căn ảnh. Bấm Lưu wall để lưu.');
        } finally {
          $('save').disabled = false;
        }
      }
    });
  }
  $('save').addEventListener('click', save);
  $('reset')?.addEventListener('click', () => {
    if (!confirm('Khôi phục wall mẫu?')) return;
    state = {...defaults};
    fill();
    render();
    save();
  });
  $('mobile')?.addEventListener('click', () => {
    const narrow = $('preview').classList.toggle('mobile');
    $('mobile').textContent = narrow ? 'Chế độ máy tính' : 'Chế độ điện thoại';
  });

  for (const id of ['avatarImage', 'coverImage']) {
    $(id).onerror = () => {
      $(id).hidden = true;
      status('Không tải được ảnh. Kiểm tra đường dẫn.');
    };
  }

  Object.defineProperty(window, 'wallProfile', {
    value: async () => {
      await wallAppearance;
      return structuredClone(state);
    }
  });

  fill();
  render();

  const phoneScreen = matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)');
  const editorTabs = [...document.querySelectorAll('.editor-nav [data-tab]')];
  const editorPanel = form.closest('aside');
  const previewButton = $('openWall');
  const preview = $('wallPreview');
  let activeEditor = 'profile';
  let panelAnimation;

  function animatePanel(panel) {
    panelAnimation?.cancel();
    if (reduceWallMotion.matches || typeof panel.animate !== 'function') return;
    panelAnimation = panel.animate([
      {opacity: 0.35, translate: '0 8px'},
      {opacity: 1, translate: '0 0'}
    ], {duration: 240, easing: 'cubic-bezier(.2,.7,.25,1)'});
  }
  onMediaChange(reduceWallMotion, () => {
    if (reduceWallMotion.matches) panelAnimation?.cancel();
  });

  function setPreviewTab(selected) {
    editorPanel.hidden = selected;
    preview.hidden = !selected;
    previewButton.setAttribute('aria-pressed', String(selected));
    for (const tab of editorTabs) {
      tab.setAttribute('aria-pressed', String(!selected && tab.dataset.tab === activeEditor));
    }
  }

  function selectEditorTab(name) {
    activeEditor = name;
    for (const tab of editorTabs) $(tab.getAttribute('aria-controls')).hidden = tab.dataset.tab !== name;
    setPreviewTab(false);
  }

  function showWallPreview(savedScroll = 0) {
    setPreviewTab(true);
    window.scrollTo({top: savedScroll, behavior: 'auto'});
  }

  for (const tab of editorTabs) {
    tab.addEventListener('click', () => {
      const changed = activeEditor !== tab.dataset.tab || previewButton.getAttribute('aria-pressed') === 'true';
      selectEditorTab(tab.dataset.tab);
      window.scrollTo({top: 0, behavior: 'auto'});
      if (changed) animatePanel($(tab.getAttribute('aria-controls')));
    });
  }
  previewButton.addEventListener('click', () => {
    const changed = preview.hidden;
    showWallPreview();
    if (changed) animatePanel(preview);
  });
  const initialTab = new URLSearchParams(location.search).get('tab');
  selectEditorTab(editorTabs.some(tab => tab.dataset.tab === initialTab) ? initialTab : activeEditor);

  function syncPhone() {
    panelAnimation?.cancel();
    if (phoneScreen.matches) {
      $('preview').classList.remove('mobile');
      $('mobile').textContent = 'Chế độ điện thoại';
    }
  }
  onMediaChange(phoneScreen, syncPhone);
  syncPhone();
  return {status, selectEditorTab, showWallPreview};
}

function initPublishedNavigation() {
  const studioLink = $('publicStudioLink');
  if (!studioLink) return;
  const studioUrl = new URL(studioLink.href);
  if (/^https?:$/.test(location.protocol)) {
    fetch(studioUrl, {method: 'HEAD'}).then(response => {
      studioLink.hidden = response.status === 404 || response.status === 410;
    }).catch(() => {});
  }
  const tabs = new Map([['#wallBio', 'profile'], ['#wallMusic', 'music'], ['#wallArchive', 'story']]);
  function syncStudioLink() {
    studioUrl.searchParams.set('tab', tabs.get(location.hash) || 'profile');
    studioLink.href = studioUrl.href;
  }
  window.addEventListener('hashchange', syncStudioLink);
  syncStudioLink();
}

function runPublishedPlayer(playlist) {
  const audio = $('audio');
  const disc = $('discImage');
  const play = $('play');
  const songs = playlist.tracks;
  const buttons = [];
  let selected = -1;

  function showPlaying(on) {
    $('record').classList.toggle('playing', on);
    $('record').closest('.music-card').classList.toggle('is-playing', on);
    $('playIcon').toggleAttribute('hidden', on);
    $('pauseIcon').toggleAttribute('hidden', !on);
    play.setAttribute('aria-label', on ? 'Tạm dừng' : 'Phát nhạc');
  }

  function start() {
    if (selected < 0) return;
    $('publicMusicStatus').textContent = '';
    audio.play().catch(error => {
      if (error.name !== 'AbortError') $('publicMusicStatus').textContent = 'Không phát được bản nhạc này.';
    });
  }

  function select(index, autoplay) {
    if (!songs.length) return;
    const song = songs[index];
    if (index !== selected) {
      selected = index;
      audio.pause();
      audio.src = song.source;
      disc.className = song.coverClass;
      disc.style.cssText = song.coverStyle;
      disc.hidden = !song.cover;
      if (song.cover) disc.src = song.cover;
      else disc.removeAttribute('src');
      $('nowTitle').textContent = song.name;
      $('nowArtist').textContent = song.artist;
      buttons.forEach((button, buttonIndex) => {
        const current = buttonIndex === index;
        button.classList.toggle('active', current);
        if (current) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
      updateTime();
    }
    if (autoplay) start();
  }

  function move(step) {
    select((selected + step + songs.length) % songs.length, true);
  }

  function clock(value) {
    if (!Number.isFinite(value)) return '0:00';
    const seconds = Math.floor(value);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  function updateTime() {
    $('elapsed').textContent = clock(audio.currentTime);
    $('duration').textContent = clock(audio.duration);
    $('seek').value = Number.isFinite(audio.duration) && audio.duration > 0 ? 1000 * audio.currentTime / audio.duration : 0;
  }

  const list = $('wallPlaylist');
  songs.forEach((song, index) => {
    const row = document.createElement('div');
    row.className = 'track-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = song.name;
    button.title = song.name;
    button.onclick = () => select(index, true);
    buttons.push(button);
    row.append(button);
    list.append(row);
  });
  if (!songs.length) list.textContent = 'Chưa có bản nhạc nào.';
  $('wallTrackCount').textContent = songs.length;
  for (const id of ['play', 'prev', 'next', 'seek', 'repeat']) $(id).disabled = !songs.length;

  audio.loop = playlist.repeat;
  $('repeat').setAttribute('aria-pressed', String(audio.loop));
  $('repeat').onclick = () => {
    audio.loop = !audio.loop;
    $('repeat').setAttribute('aria-pressed', String(audio.loop));
  };
  $('prev').onclick = () => move(-1);
  $('next').onclick = () => move(1);
  play.onclick = () => audio.paused ? start() : audio.pause();
  $('seek').oninput = event => {
    if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * event.target.value / 1000;
  };
  for (const event of ['pause', 'ended', 'waiting', 'error', 'emptied', 'seeking']) {
    audio.addEventListener(event, () => showPlaying(false));
  }
  audio.addEventListener('playing', () => showPlaying(true));
  audio.addEventListener('seeked', () => {
    if (!audio.paused && audio.readyState >= 3) showPlaying(true);
  });
  audio.addEventListener('ended', () => {
    if (songs.length > 1) move(1);
  });
  audio.addEventListener('error', () => {
    if (audio.src) $('publicMusicStatus').textContent = 'Không tải được bản nhạc này.';
  });
  for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'emptied']) {
    audio.addEventListener(event, updateTime);
  }
  select(Math.max(0, songs.findIndex(song => song.id === playlist.selected)), false);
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
  const archive = wall.querySelector('#storyWall');
  if (archive) {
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
