'use strict';
const m=id=>document.getElementById(id), audio=m('audio');
let editing=null; let tracks=[], current=null, audioURL='', imageURL='', generation=0;
const msg=t=>m('status').textContent=t;

async function publishedTracks(music) {
  async function embeddedFile(source) {
    if (!source.startsWith('data:')) return null;
    const response = await fetch(source);
    if (!response.ok) throw new Error('Không đọc được tệp nhúng từ Wall.');
    return response.blob();
  }

  return Promise.all((music?.tracks || []).filter(track => track.source).map(async (track, index) => {
    const [audio, cover] = await Promise.all([embeddedFile(track.source), embeddedFile(track.cover)]);
    return {
      id: track.id, name: track.name, artist: track.artist,
      created: track.created ?? index,
      audio, audioLink: audio ? '' : track.source,
      cover, coverLink: cover ? '' : track.cover,
      coverFrame: track.coverFrame || null,
      inPlaylist: track.inPlaylist !== false
    };
  }));
}
function writeTrack(id, change) {
  const index = tracks.findIndex(track => track.id === id);
  const next = change(tracks[index]);
  if (index === -1) {
    if (next) tracks.push(next);
  } else if (next) {
    tracks[index] = next;
  } else {
    tracks.splice(index, 1);
  }
}

const inPlaylist = track => track.inPlaylist !== false;
const playlistTracks = () => tracks.filter(inPlaylist);
function trackButton(label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = handler;
  return button;
}

function playButton(track) {
  const active = current === track.id;
  const button = trackButton((active ? '♫  ' : '♪  ') + track.name, () => selectTrack(track.id, true));
  button.title = track.name;
  button.classList.toggle('active', active);
  if (active) button.setAttribute('aria-current', 'true');
  return button;
}

function renderWallPlaylist() {
  const wall = m('wallPlaylist');
  const wasFocused = wall.contains(document.activeElement);
  const playlist = playlistTracks();
  wall.replaceChildren();
  if (!playlist.length) wall.textContent = 'Chưa có bản nhạc nào trong danh sách phát.';
  for (const track of playlist) {
    const row = document.createElement('div');
    row.className = 'track-row';
    row.append(playButton(track));
    wall.append(row);
  }
  m('wallTrackCount').textContent = playlist.length;
  m('prev').disabled = m('next').disabled = !playlist.length;
  if (wasFocused) (wall.querySelector('[aria-current]') || wall.querySelector('button') || m('wallPlaylistToggle')).focus({preventScroll: true});
}

function renderMusicLibrary() {
  const library = m('library');
  const matches = searchMatcher(m('musicSearch').value);
  const results = tracks.filter(track => matches(track.name, track.artist));
  library.replaceChildren();

  if (!results.length) library.textContent = tracks.length ? 'Không tìm thấy bản nhạc phù hợp.' : 'Chưa có bản nhạc nào.';
  for (const track of results) {
    const row = document.createElement('div');
    row.className = 'library-track';
    row.dataset.track = track.id;

    const play = playButton(track);
    play.classList.add('library-track-title');
    row.append(play);
    if (track.artist) {
      const artist = document.createElement('p');
      artist.className = 'library-track-artist';
      artist.textContent = track.artist;
      row.append(artist);
    }

    const actions = document.createElement('div');
    actions.className = 'library-track-actions';
    const included = inPlaylist(track);
    const toggle = trackButton(included ? 'Gỡ khỏi danh sách phát' : '＋ Thêm vào danh sách phát',
      () => changePlaylist(track.id, !included, toggle));
    toggle.className = included ? 'quiet playlist-membership' : 'editor-primary playlist-membership';
    const edit = trackButton('Sửa', () => editTrack(track));
    edit.className = 'quiet';
    edit.setAttribute('aria-label', 'Sửa ' + track.name);
    const remove = trackButton('Xóa', () => deleteTrack(track.id));
    remove.className = 'quiet';
    remove.setAttribute('aria-label', 'Xóa ' + track.name);
    actions.append(toggle, edit, remove);
    row.append(actions);
    library.append(row);
  }
  m('libraryCount').textContent = m('musicSearch').value.trim()
    ? results.length + ' / ' + tracks.length + ' bản nhạc'
    : tracks.length + ' bản nhạc trong kho.';
}

m('musicSearch').addEventListener('input', renderMusicLibrary);

function renderLists() {
  renderWallPlaylist();
  renderMusicLibrary();
}

async function loadFirstPlaylistTrack() {
  const first = playlistTracks()[0];
  if (!current && first) await selectTrack(first.id);
}

async function changePlaylist(id, include, button) {
  const restoreFocus = document.activeElement === button;
  button.disabled = true;
  try {
    writeTrack(id, track => {
      if (!track) throw new Error('Bản nhạc đã bị xóa.');
      return {...track, inPlaylist: include};
    });
    if (!include && current === id) clearTrack();
    renderLists();
    await loadFirstPlaylistTrack();
    msg('');
    if (restoreFocus) {
      m('library').querySelector('[data-track="' + CSS.escape(String(id)) + '"] .playlist-membership')?.focus({preventScroll: true});
    }
  } catch (error) {
    msg(error.message || 'Không cập nhật được danh sách phát.');
  } finally {
    button.disabled = false;
  }
}

async function deleteTrack(id) {
  if (!confirm('Xóa bản nhạc này?')) return;
  try {
    writeTrack(id, () => null);
    if (editing === id) resetEdit();
    if (current === id) clearTrack();
    renderLists();
    await loadFirstPlaylistTrack();
    msg('Đã xóa nhạc.');
  } catch {
    msg('Không thể xóa nhạc.');
  }
}

function clearTrack() {
  generation++;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (audioURL) URL.revokeObjectURL(audioURL);
  if (imageURL) URL.revokeObjectURL(imageURL);
  audioURL = imageURL = '';
  current = null;
  m('discImage').hidden = true;
  m('discImage').removeAttribute('src');
  m('nowTitle').textContent = 'Chưa chọn nhạc';
  m('nowArtist').textContent = 'Chọn bài trong kho nhạc để thêm vào danh sách phát';
  updateTime();
}

async function selectTrack(id, autoplay = false) {
  const track = tracks.find(item => item.id === id);
  if (!track) return;
  if (current === id && audio.src) {
    if (autoplay) await start();
    return;
  }
  clearTrack();
  const token = ++generation;
  current = id;
  if (track.audio) audioURL = URL.createObjectURL(track.audio);
  audio.src = audioURL || track.audioLink;
  if (track.cover) imageURL = URL.createObjectURL(track.cover);
  const disc = m('discImage');
  const cover = imageURL || track.coverLink;
  if (cover) {
    disc.src = cover;
    disc.hidden = false;
  }
  imageTools.frameImage(disc, track.coverFrame);
  m('nowTitle').textContent = track.name;
  m('nowArtist').textContent = track.artist || 'Bản nhạc của nhân vật';
  renderLists();
  if (autoplay && token === generation) await start();
}

async function start(){try{await audio.play()}catch{msg('Không phát được nhạc. Kiểm tra định dạng hoặc bấm phát lại.')}}

function move(step) {
  const playlist = playlistTracks();
  if (!playlist.length) return;
  const currentIndex = playlist.findIndex(track => track.id === current);
  const nextIndex = currentIndex < 0
    ? (step > 0 ? 0 : playlist.length - 1)
    : (currentIndex + step + playlist.length) % playlist.length;
  const next = playlist[nextIndex];
  if (next.id === current) {
    audio.currentTime = 0;
    start();
  } else {
    selectTrack(next.id, true);
  }
}

const format=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
function updateTime(){m('elapsed').textContent=format(audio.currentTime);m('duration').textContent=format(audio.duration);m('seek').value=Number.isFinite(audio.duration)&&audio.duration>0?1000*audio.currentTime/audio.duration:0}
function playing(on) {
  const record = m('record');
  record.classList.toggle('playing', on);
  record.closest('.music-card').classList.toggle('is-playing', on);

  m('playIcon').toggleAttribute('hidden', on);
  m('pauseIcon').toggleAttribute('hidden', !on);
  m('play').setAttribute('aria-label', on ? 'Tạm dừng' : 'Phát nhạc');
}

for (const event of ['pause', 'ended', 'waiting', 'error', 'emptied', 'seeking']) {
  audio.addEventListener(event, () => playing(false));
}
audio.addEventListener('playing', () => playing(true));
audio.addEventListener('seeked', () => {
  if (!audio.paused && audio.readyState >= 3) playing(true);
});
for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'emptied']) {
  audio.addEventListener(event, updateTime);
}
audio.addEventListener('ended', () => {
  const playlist = playlistTracks();
  if (!audio.loop && playlist.length > 1 && playlist.some(track => track.id === current)) move(1);
});
audio.addEventListener('error', () => {
  if (!audio.src) return;
  const track = tracks.find(item => item.id === current);
  msg(track?.audio
    ? 'Trình duyệt không hỗ trợ hoặc tệp nhạc bị lỗi.'
    : 'Không phát được link đã lưu. Hãy chọn tệp nhạc để thay thế.');
});

m('play').onclick = () => {
  if (!current) {
    const first = playlistTracks()[0];
    if (first) selectTrack(first.id, true);
    else msg('Hãy chọn bài trong kho nhạc để thêm vào danh sách phát.');
  } else if (audio.paused) {
    start();
  } else {
    audio.pause();
  }
};
m('prev').onclick = () => move(-1);
m('next').onclick = () => move(1);
m('seek').oninput = () => {
  if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * m('seek').value / 1000;
};
m('repeat').onclick = () => {
  audio.loop = !audio.loop;
  m('repeat').setAttribute('aria-pressed', String(audio.loop));
};

function link(value) {
  try {
    const url = new URL(value);
    const localFile = location.protocol === 'file:' && url.protocol === 'file:';
    return localFile || /^https?:$/.test(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}
let editURL = '';
let coverDraft = null;

function showEditCover(source, frame) {
  if (editURL) URL.revokeObjectURL(editURL);
  editURL = source instanceof Blob ? URL.createObjectURL(source) : '';
  const preview = m('editCover');
  const url = editURL || source;
  if (url) preview.src = url;
  else preview.removeAttribute('src');
  imageTools.frameImage(preview, frame);
  preview.hidden = !url;
}


function resetEdit() {
  editing = null;
  m('musicForm').reset();
  m('musicHeading').textContent = 'Thêm đĩa nhạc';
  m('trackSubmit').textContent = '＋ Lưu vào kho nhạc';
  for (const id of ['cancelEdit', 'existingMedia', 'editCover', 'removeCoverLabel']) m(id).hidden = true;
  coverDraft = null;
  showEditCover(null);
  discSource.select.value = 'file';
  discSource.sync();
  refreshDiscFrame();
}

function editTrack(track) {
  resetEdit();
  editing = track.id;
  m('trackName').value = track.name || '';
  m('artistName').value = track.artist || '';
  m('discLink').value = track.coverLink || '';
  discSource.select.value = track.coverLink ? 'url' : 'file';
  discSource.sync();
  m('musicHeading').textContent = 'Chỉnh sửa đĩa nhạc';
  m('trackSubmit').textContent = 'Lưu thay đổi';
  m('cancelEdit').hidden = false;
  m('existingMedia').hidden = false;
  m('existingMedia').textContent = track.audio
    ? 'Tệp hiện tại: ' + (track.audio.name || 'Nhạc đã lưu')
    : 'Bài này dùng link đã lưu. Chọn tệp nhạc để thay thế.';
  if (track.cover || track.coverLink) {
    showEditCover(track.cover || track.coverLink, track.coverFrame);
    m('removeCoverLabel').hidden = false;
  }
  refreshDiscFrame();
  m('musicHeading').scrollIntoView({behavior: 'smooth', block: 'center'});
}

m('cancelEdit').onclick = resetEdit;
m('removeCover').onchange = () => {
  if (m('removeCover').checked) {
    m('discLink').value = '';
    coverDraft = null;
    showEditCover(null);
    refreshDiscFrame();
  }
};

m('musicForm').onsubmit = async event => {
  event.preventDefault();
  if (!await musicReady) return msg('Kho nhạc chưa khả dụng.');
  const submit = m('trackSubmit');
  if (submit.disabled) return;

  const old = tracks.find(track => track.id === editing);
  const file = m('audioFile').files[0] || old?.audio;
  const existingLink = file ? '' : old?.audioLink || '';
  const cover = coverDraft?.source instanceof Blob ? coverDraft.source : null;
  const rawCoverLink = m('discLink').value.trim();
  const coverLink = link(rawCoverLink);

  if (!file && !existingLink) return msg('Chọn tệp nhạc từ thiết bị.');
  if (file && (file.size > 50 * 1024 * 1024 ||
      !(/^(audio|video)\//.test(file.type) || /\.(mp3|m4a|ogg|wav|flac|aac|opus|mp4|webm|mov)$/i.test(file.name || '')))) {
    return msg('Chọn tệp âm thanh hoặc video hợp lệ tối đa 50 MB.');
  }
  if (cover && (cover.size > 8 * 1024 * 1024 || !/^image\//.test(cover.type))) {
    return msg('Ảnh đĩa phải là tệp ảnh tối đa 8 MB.');
  }
  if (rawCoverLink && !coverLink && !cover) return msg('Link ảnh không hợp lệ.');

  const keepCover = !m('removeCover').checked && !rawCoverLink && !cover;
  const id = old?.id || (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random());
  const entry = {
    id,
    name: m('trackName').value.trim() || 'Unknown Track',
    artist: m('artistName').value.trim() || 'Unknown Artist',
    audio: file || null,
    audioLink: existingLink,
    cover: cover || (keepCover ? old?.cover : null) || null,
    coverLink: cover ? '' : coverLink,
    coverFrame: coverDraft?.frame || (keepCover || coverLink === old?.coverLink ? old?.coverFrame : null) || null
  };
  submit.disabled = true;
  try {
    writeTrack(id, stored => {
      if (old && !stored) throw new Error('Bản nhạc đã bị xóa.');
      return {
        ...(stored || {inPlaylist: false}),
        ...entry,
        created: stored?.created ?? Date.now()
      };
    });
    const selected = current === id;
    if (selected) clearTrack();
    renderLists();
    if (selected) await selectTrack(id);
    if (editing === (old?.id ?? null)) resetEdit();
    msg(old ? 'Đã lưu thay đổi cho lần xem này.' : 'Đã thêm nhạc cho lần xem này. Chọn bài để thêm vào danh sách phát.');
  } catch {
    msg('Không lưu được nhạc.');
  } finally {
    submit.disabled = false;
  }
};

const musicReady = (async () => {
  try {
    const music = publishedWall?.music;
    tracks = await publishedTracks(music);
    tracks.sort((first, second) => first.created - second.created);
    audio.loop = Boolean(music?.repeat);
    m('repeat').setAttribute('aria-pressed', String(audio.loop));
    renderLists();
    const playlist = playlistTracks();
    const preferred = playlist.find(track => track.id === music?.selected) || playlist[0];
    if (preferred) await selectTrack(preferred.id);
    else clearTrack();
    return true;
  } catch {
    msg('Không tải được kho nhạc mặc định.');
    return false;
  }
})();

function addImageSourceControl(title,urlInput,fileInput,position,initialValue){
  const control=document.createElement('label');
  control.className='image-source-control';
  control.append(document.createTextNode(title));
  const select=document.createElement('select');
  select.className='image-source-select';
  select.innerHTML='<option value="file">Tệp thiết bị</option><option value="url">Link trực tiếp</option>';
  control.append(select);
  position.before(control);
  const urlLabel=urlInput.closest('label'),fileLabel=fileInput.closest('label');
  const sync=()=>{urlLabel.hidden=select.value!=='url';fileLabel.hidden=select.value!=='file'};
  select.value=initialValue||'file';
  sync();
  select.addEventListener('change',()=>{
    if(select.value==='file'){
      urlInput.value='';
      fileInput.value='';
      urlInput.dispatchEvent(new Event('input',{bubbles:true}));
    }else{
      fileInput.value='';
      urlInput.value='';
      urlInput.dispatchEvent(new Event('input',{bubbles:true}));
    }
    sync();
  });
  return {select,sync};
}

for(const key of ['avatar','cover']){
  const urlInput=m('editor').elements[key],fileInput=m('editor').querySelector(`[data-image="${key}"]`);
  const initial=urlInput.value&&!urlInput.value.startsWith('data:')?'url':'file';
  addImageSourceControl(key==='avatar'?'Avatar — nguồn ảnh':'Ảnh bìa — nguồn ảnh',urlInput,fileInput,urlInput.closest('label'),initial);
}

const discSource=addImageSourceControl('Ảnh đĩa — nguồn ảnh',m('discLink'),m('discFile'),m('fileSource'),'file');

const refreshDiscFrame = imageTools.bind(m('discFile'), {
  ratio: 1,
  round: () => true,
  max: 8,
  error: msg,
  get: () => {
    if (m('removeCover').checked) return null;
    const old = tracks.find(track => track.id === editing);
    const source = old?.cover;
    return coverDraft || (source ? {source, frame: old.coverFrame} : null);
  },
  apply: (source, frame) => {
    coverDraft = {source, frame};
    m('discLink').value = '';
    m('removeCover').checked = false;
    showEditCover(source, frame);
  }
});
m('discLink').addEventListener('input', () => {
  coverDraft = null;
  const old = tracks.find(track => track.id === editing);
  const url = link(m('discLink').value);
  showEditCover(url || old?.cover, url === old?.coverLink || !url ? old?.coverFrame : null);
  refreshDiscFrame();
});
