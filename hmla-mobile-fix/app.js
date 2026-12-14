const defaults={name:'Trình Ngạn Khương',alias:'Một người qua vạn dặm giang hồ',quote:'“Nhân gian như mộng, chỉ mong một đời không phụ lòng mình.”',bio:'Giữa dòng đời vạn biến, có những câu chuyện chưa từng được kể.\n\nĐây là nơi lưu giữ những dấu chân, những cuộc gặp gỡ và những hồi ức của nhân vật.',tags:'OC, Cổ phong, Roleplay',avatar:'',cover:'',avatarFrame:null,coverFrame:null,theme:'ink',accent:'#d4b57b',shape:'circle',effect:'stars'};
const $=id=>document.getElementById(id),form=$('editor');let state={...defaults};try{state={...defaults,...JSON.parse(localStorage.getItem('gh-wall-v1')||'{}')}}catch{}
const palette={ink:'#d4b57b',paper:'#88652e',moon:'#b4b9ff',rose:'#e6a2b7'};function safeImage(s){return /^(https?:\/\/|data:image\/(png|jpeg|webp|gif|avif);base64,)/i.test(s||'')?s:''}function fill(){for(const k of Object.keys(defaults)){if(form.elements[k])form.elements[k].value=state[k]}}function img(id,url){let el=$(id);url=safeImage(url);if(url){if(el.getAttribute('src')!==url){el.src=url}el.hidden=false}else{el.removeAttribute('src');el.hidden=true}}const wall = $('wall');
const profileImages = {};
let wallColorKey = '';
let wallAppearance = Promise.resolve();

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
    img(id, state[key]);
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
  } catch {
    status('Bộ nhớ trình duyệt đã đầy. Hãy dùng ảnh nhỏ hơn hoặc xuất HTML.');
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
$('save')?.addEventListener('click', save);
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

const particles = wall.querySelector('.particles');
if (particles) {
  for (let index = 0; index < 24; index++) {
    const particle = document.createElement('b');
    particle.style.setProperty('--x', (index * 37) % 100 + '%');
    particle.style.setProperty('--s', 2 + index % 4 + 'px');
    particle.style.setProperty('--d', 7 + index % 8 + 's');
    particle.style.setProperty('--delay', -index * .73 + 's');
    particles.append(particle);
  }
}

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


// Mobile: editor and wall are separate screens; audio stays mounted.
const phoneScreen=matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)');
function showPhoneWall(){if(phoneScreen.matches){document.body.classList.add('phone-wall');window.scrollTo({top:0,behavior:'instant'})}}
$('openWall')?.addEventListener('click', showPhoneWall);
$('backEditor')?.addEventListener('click',()=>{document.body.classList.remove('phone-wall');window.scrollTo({top:0,behavior:'instant'})});
$('save')?.addEventListener('click',showPhoneWall);
function syncPhone(){if(phoneScreen.matches){$('preview').classList.remove('mobile');if ($('mobile')) $('mobile').textContent='Chế độ điện thoại'}else{document.body.classList.remove('phone-wall')}}
phoneScreen.addEventListener('change',syncPhone);syncPhone();
