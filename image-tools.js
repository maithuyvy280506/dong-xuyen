const imageTools = (() => {
  'use strict';

  const dialog = document.getElementById('imageEditor');
  const dialogForm = dialog.querySelector('form');
  const viewport = document.getElementById('imageViewport');
  const preview = viewport.querySelector('img');
  const zoomControl = document.getElementById('imageZoom');
  const paletteCache = new Map();
  const heicDecoderUrl = new URL('vendor/heic-to/heic-to.js', document.currentScript.src);
  const directImageTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']);
  let heicDecoder;
  let editing;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function frameImage(image, frame) {
    image.classList.toggle('framed-image', !!frame);
    const sideways = Boolean(frame && frame.turn % 2 !== 0);
    image.classList.toggle('framed-sideways', sideways);
    if (!frame) return;
    image.style.setProperty('--frame-ratio', sideways ? 1 / frame.ratio : frame.ratio);
    image.style.setProperty('--frame-x', frame.x);
    image.style.setProperty('--frame-y', frame.y);
    image.style.setProperty('--frame-zoom', frame.zoom);
    image.style.setProperty('--frame-turn', frame.turn * 90 + 'deg');
  }

  function loadImage(source, forSampling = false) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      if (forSampling && /^https?:\/\//i.test(source)) image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Không mở được ảnh. Hãy thử tệp ảnh khác.'));
      image.src = source;
    });
  }

  async function imageType(file) {
    const bytes = new Uint8Array(await file.slice(0, 256).arrayBuffer());
    const header = String.fromCharCode(...bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (/^GIF8[79]a/.test(header)) return 'image/gif';
    if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp';
    if (header.startsWith('BM')) return 'image/bmp';
    if (header.startsWith('\0\0\x01\0')) return 'image/x-icon';
    if (/^(II\x2a\x00|MM\x00\x2a)/.test(header)) return 'image/tiff';
    if (header.slice(4, 8) === 'ftyp') {
      const boxEnd = new DataView(bytes.buffer).getUint32(0);
      const brands = [header.slice(8, 12), ...(header.slice(16, boxEnd).match(/.{4}/gs) || [])];
      if (brands.some(brand => /^(avif|avis)$/.test(brand))) return 'image/avif';
      if (brands.some(brand => /^(hei[cfmsx]|hev[cmxs]|mi[fs]1)$/.test(brand))) return 'image/heic';
    }
    if (/\.svg$/i.test(file.name || '')) return 'image/svg+xml';
    return file.type.startsWith('image/') ? file.type : '';
  }

  function loadHeicDecoder() {
    if (!heicDecoder) {
      heicDecoder = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = heicDecoderUrl;
        script.onload = () => resolve(window.HeicTo);
        script.onerror = () => {
          script.remove();
          heicDecoder = undefined;
          reject(new Error('Không tải được bộ đọc ảnh HEIC. Vui lòng thử lại.'));
        };
        document.head.append(script);
      });
    }
    return heicDecoder;
  }

  async function prepareImage(file) {
    if (file.size > 20 * 1024 * 1024) throw new Error('Ảnh vượt quá 20 MB. Hãy chọn ảnh nhỏ hơn.');
    const type = await imageType(file);
    if (!type) throw new Error('Tệp này không phải ảnh hợp lệ.');
    const source = file.type === type ? file : new File([file], file.name, {type, lastModified: file.lastModified});
    if (directImageTypes.has(type)) return source;

    const url = URL.createObjectURL(source);
    try {
      const image = await loadImage(url);
      const canvas = document.createElement('canvas');
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      const scale = Math.min(1, 2560 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('Không chuyển được ảnh sang PNG.');
      return png;
    } catch (error) {
      if (!/^image\/hei[cf](?:-sequence)?$/.test(type)) throw error;
      const decode = await loadHeicDecoder();
      try {
        return await decode({blob: source, type: 'image/jpeg', quality: .9});
      } catch {
        throw new Error('Không đọc được ảnh HEIC/HEIF này. Hãy thử tải lại ảnh gốc.');
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function readData(file) {
    if (typeof file === 'string') return Promise.resolve(file);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Không đọc được ảnh từ thiết bị.'));
      reader.readAsDataURL(file);
    });
  }

  function layout(frame, width, height) {
    const sideways = frame.turn % 2 !== 0;
    const ratio = sideways ? 1 / frame.ratio : frame.ratio;
    return {
      width: Math.max(width, height * ratio) * frame.zoom,
      height: Math.max(height, width / ratio) * frame.zoom
    };
  }

  async function open(source, options, existing) {
    if (editing) return null;
    const session = {};
    editing = session;
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    try {
      const image = await loadImage(url);
      const initial = {ratio: image.naturalWidth / image.naturalHeight, aspect: options.ratio, zoom: 1, x: 0, y: 0, turn: 0};
      session.frame = {...initial, ...existing, ratio: initial.ratio, aspect: initial.aspect};
      session.initial = initial;
      preview.src = url;
      viewport.style.setProperty('--crop-aspect', initial.aspect);
      viewport.classList.toggle('crop-circle', Boolean(options.round?.()));
      zoomControl.value = session.frame.zoom;
      frameImage(preview, session.frame);
      return await new Promise(resolve => {
        dialogForm.onsubmit = event => {
          event.preventDefault();
          resolve(event.submitter?.value === 'apply' ? session.frame : null);
          dialog.close();
        };
        dialog.onclose = () => resolve(null);
        dialog.showModal();
        viewport.focus();
      });
    } finally {
      dialogForm.onsubmit = null;
      dialog.onclose = null;
      preview.removeAttribute('src');
      if (source !== url) URL.revokeObjectURL(url);
      editing = null;
    }
  }

  function bind(input, options) {
    input.accept = 'image/*,.jpg,.jpeg,.jfif,.png,.webp,.gif,.avif,.bmp,.ico,.tif,.tiff,.svg,.heic,.heif';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiet reframe-image';
    button.textContent = 'Căn lại ảnh';
    input.closest('label').after(button);

    function refresh() {
      const current = options.get();
      button.hidden = !current?.source;
      button.title = current?.source?.name || '';
    }

    async function edit(source, frame, uploaded = false) {
      try {
        if (uploaded) source = await prepareImage(source);
        if (!input.isConnected) return;
        const updated = await open(source, options, frame);
        if (updated && input.isConnected) await options.apply(source, updated);
        refresh();
      } catch (error) {
        options.error(error.message);
      }
    }

    input.addEventListener('change', () => {
      const file = input.files[0];
      input.value = '';
      if (file) edit(file, null, true);
    });
    button.onclick = () => {
      const current = options.get();
      if (current) edit(current.source, current.frame);
    };
    refresh();
    return refresh;
  }

  function moveFrame(dx, dy) {
    const frame = editing.frame;
    const area = viewport.getBoundingClientRect();
    const image = layout(frame, area.width, area.height);
    const roomX = image.width - area.width;
    const roomY = image.height - area.height;
    if (roomX > 0.5) frame.x = clamp(frame.x - dx / roomX, -0.5, 0.5);
    if (roomY > 0.5) frame.y = clamp(frame.y - dy / roomY, -0.5, 0.5);
    frameImage(preview, frame);
  }

  viewport.onkeydown = event => {
    if (!editing?.frame) return;
    const offsets = {ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12]};
    if (!offsets[event.key]) return;
    event.preventDefault();
    moveFrame(...offsets[event.key]);
  };
  viewport.onpointerdown = event => {
    if (!editing?.frame || !event.isPrimary) return;
    viewport.setPointerCapture(event.pointerId);
    editing.pointer = {x: event.clientX, y: event.clientY};
  };
  viewport.onpointermove = event => {
    const pointer = editing?.pointer;
    if (!pointer || !viewport.hasPointerCapture(event.pointerId)) return;
    moveFrame(event.clientX - pointer.x, event.clientY - pointer.y);
    editing.pointer = {x: event.clientX, y: event.clientY};
  };

  zoomControl.oninput = () => {
    editing.frame.zoom = Number(zoomControl.value);
    frameImage(preview, editing.frame);
  };
  for (const button of dialog.querySelectorAll('[data-turn]')) {
    button.onclick = () => {
      const frame = editing.frame;
      frame.turn = (frame.turn + Number(button.dataset.turn) + 4) % 4;
      frame.x = 0;
      frame.y = 0;
      frameImage(preview, frame);
    };
  }
  dialog.querySelector('[data-reset-frame]').onclick = () => {
    editing.frame = {...editing.initial};
    zoomControl.value = editing.frame.zoom;
    frameImage(preview, editing.frame);
  };

  const toHex = rgb => '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');
  const channels = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));
  const mix = (start, end, amount) => toHex(channels(start).map((value, i) => value * (1 - amount) + channels(end)[i] * amount));
  function luminance(hex) {
    const [r, g, b] = channels(hex).map(value => {
      const channel = value / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function contrast(first, second) {
    const a = luminance(first);
    const b = luminance(second);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  function readable(background, preferred, minimum = 4.5) {
    const foreground = contrast(background, '#ffffff') > contrast(background, '#000000') ? '#ffffff' : '#000000';
    if (!/^#[0-9a-f]{6}$/i.test(preferred)) return foreground;
    for (let step = 0; step <= 10; step++) {
      const candidate = mix(preferred, foreground, step / 10);
      if (contrast(background, candidate) >= minimum) return candidate;
    }
    return foreground;
  }

  async function sample(source, frame, aspect) {
    const image = await loadImage(source, true);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(36 * aspect);
    canvas.height = 36;
    const width = canvas.width;
    const height = canvas.height;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    const crop = frame || {ratio: image.naturalWidth / image.naturalHeight, zoom: 1, turn: 0, x: 0, y: 0};
    const box = layout(crop, width, height);
    const sideways = crop.turn % 2 !== 0;
    const drawnWidth = sideways ? box.height : box.width;
    const drawnHeight = sideways ? box.width : box.height;
    context.translate(width / 2 + (width - box.width) * crop.x, height / 2 + (height - box.height) * crop.y);
    context.rotate(crop.turn * Math.PI / 2);
    context.drawImage(image, -drawnWidth / 2, -drawnHeight / 2, drawnWidth, drawnHeight);
    const pixels = context.getImageData(0, 0, width, height).data;
    const colors = new Map();
    let best = [0, 0, 0, 0];
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      const group = colors.get(key) || [0, 0, 0, 0];
      group[0]++;
      group[1] += r;
      group[2] += g;
      group[3] += b;
      colors.set(key, group);
      if (group[0] > best[0]) best = group;
    }
    return best[0] ? toHex(best.slice(1).map(sum => sum / best[0])) : '';
  }

  function dominant(source, frame, aspect) {
    if (!source) return Promise.resolve('');
    const key = source + '|' + JSON.stringify(frame) + '|' + aspect;
    if (!paletteCache.has(key)) {
      if (paletteCache.size >= 12) paletteCache.delete(paletteCache.keys().next().value);
      paletteCache.set(key, sample(source, frame, aspect).catch(() => ''));
    }
    return paletteCache.get(key);
  }

  return {bind, frameImage, readData, dominant, readable};
})();
