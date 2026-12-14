'use strict';
// Local browser storage: binary audio + artwork are stored as Blobs.
const m=id=>document.getElementById(id), audio=m('audio');
let editing=null; let db, tracks=[], current=null, audioURL='', imageURL='', generation=0;
const msg=t=>m('status').textContent=t;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
function openLibrary(){return new Promise((resolve,reject)=>{const r=indexedDB.open('gh-wall-music',1);r.onupgradeneeded=()=>r.result.createObjectStore('tracks',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Hãy đóng tab cũ.'))})}
function write(method,value){return new Promise((resolve,reject)=>{const tx=db.transaction('tracks','readwrite');tx.objectStore('tracks')[method](value);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
function remember(){try{localStorage.setItem('gh-wall-player',JSON.stringify({id:current,repeat:audio.loop}))}catch{}}
function renderList() {
  const wall = m('wallPlaylist');
  const library = m('library');
  const wasFocused = wall.contains(document.activeElement);
  wall.replaceChildren();
  library.replaceChildren();

  if (!tracks.length) {
    wall.textContent = library.textContent = 'Chưa có bản nhạc nào.';
  }

  for (const track of tracks) {
    for (const list of [wall, library]) {
      const row = document.createElement('div');
      row.className = 'track-row';
      const play = document.createElement('button');
      play.type = 'button';
      play.textContent = (current === track.id ? '♫  ' : '♪  ') + track.name;
      play.title = track.name;
      play.classList.toggle('active', current === track.id);
      if (current === track.id) play.setAttribute('aria-current', 'true');
      play.onclick = () => selectTrack(track.id, true);
      row.append(play);

      if (list === library) {
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'track-edit';
        edit.textContent = 'Sửa';
        edit.setAttribute('aria-label', 'Sửa nhạc');
        edit.onclick = () => editTrack(track);

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Xóa';
        remove.onclick = async () => {
          if (!confirm('Xóa bản nhạc này?')) return;
          try {
            await write('delete', track.id);
            if (editing === track.id) resetEdit();
            if (current === track.id) clearTrack();
            await refresh();
            msg('Đã xóa nhạc.');
          } catch {
            msg('Không thể xóa nhạc.');
          }
        };
        row.append(edit, remove);
      }
      list.append(row);
    }
  }

  m('wallTrackCount').textContent = tracks.length;
  m('libraryCount').textContent = tracks.length + ' bản nhạc lưu trên thiết bị này.';
  if (wasFocused) wall.querySelector('[aria-current]')?.focus({preventScroll: true});
}
async function refresh(){tracks=await request(db.transaction('tracks').objectStore('tracks').getAll());tracks.sort((a,b)=>a.created-b.created);renderList()}
function clearTrack(updateList=true){generation++;audio.pause();audio.removeAttribute('src');audio.load();if(audioURL)URL.revokeObjectURL(audioURL);if(imageURL)URL.revokeObjectURL(imageURL);audioURL=imageURL='';current=null;m('discImage').hidden=true;m('discImage').removeAttribute('src');m('nowTitle').textContent='Chưa chọn nhạc';m('nowArtist').textContent='Thêm bản nhạc của riêng bạn';updateTime();if(updateList){remember();renderList()}}
async function selectTrack(id,autoplay=false){const t=tracks.find(x=>x.id===id);if(!t)return;if(current===id&&audio.src){if(autoplay)await start();return}clearTrack(false);const token=++generation;current=id;if(t.audio){audioURL=URL.createObjectURL(t.audio);audio.src=audioURL}else audio.src=t.audioLink;if(t.cover){imageURL=URL.createObjectURL(t.cover);m('discImage').src=imageURL;m('discImage').hidden=false}else if(t.coverLink){m('discImage').src=t.coverLink;m('discImage').hidden=false}imageTools.frameImage(m('discImage'),t.coverFrame);m('nowTitle').textContent=t.name;m('nowArtist').textContent=t.artist||'Bản nhạc của nhân vật';renderList();remember();if(autoplay&&token===generation)await start()}
async function start(){try{await audio.play()}catch{msg('Không phát được nhạc. Kiểm tra định dạng hoặc bấm phát lại.')}}
function move(step){if(!tracks.length)return;const i=tracks.findIndex(t=>t.id===current);const j=i<0?0:(i+step+tracks.length)%tracks.length;if(tracks[j].id===current){audio.currentTime=0;start()}else selectTrack(tracks[j].id,true)}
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
  if (!audio.loop && tracks.length > 1) move(1);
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
    if (tracks.length) selectTrack(tracks[0].id, true);
    else msg('Hãy thêm nhạc trong tab Âm nhạc.');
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
  remember();
};

for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{for(const k of ['profile','music','story'])m(k+'Editor').hidden=b.dataset.tab!==k;for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('active',x===b)};document.querySelector('[data-tab=profile]').classList.add('active');
function link(v){try{const u=new URL(v);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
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
  m('trackSubmit').textContent = '＋ Lưu vào playlist';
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
  if (!db) return msg('Kho nhạc chưa khả dụng.');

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
  const submit = m('trackSubmit');
  submit.disabled = true;
  try {
    await write('put', {
      id,
      name: m('trackName').value.trim() || 'Unknown Track',
      artist: m('artistName').value.trim() || 'Unknown Artist',
      audio: file || null,
      audioLink: existingLink,
      cover: cover || (keepCover ? old?.cover : null) || null,
      coverLink: cover ? '' : coverLink,
      coverFrame: coverDraft?.frame || (keepCover || coverLink === old?.coverLink ? old?.coverFrame : null) || null,
      created: old?.created || Date.now()
    });
    const selected = current === id;
    await refresh();
    if (selected) clearTrack();
    if (selected || !old) await selectTrack(id);
    resetEdit();
    msg('Đã lưu bản nhạc.');
  } catch {
    msg('Không lưu được nhạc.');
  } finally {
    submit.disabled = false;
  }
};

const musicReady = (async () => {
  try {
    db = await openLibrary();
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem('gh-wall-player') || '{}') || {};
    } catch {}
    audio.loop = Boolean(saved.repeat);
    m('repeat').setAttribute('aria-pressed', String(audio.loop));
    await refresh();
    if (tracks.length) await selectTrack(tracks.some(track => track.id === saved.id) ? saved.id : tracks[0].id);
    return true;
  } catch {
    msg('Không mở được kho nhạc. Hãy dùng localhost và cho phép lưu trữ trình duyệt.');
    return false;
  }
})();

window.wallMusic = async function () {
  if (!await musicReady) throw new Error('Không đọc được kho nhạc để sao lưu.');
  const saved = await request(db.transaction('tracks').objectStore('tracks').getAll());
  saved.sort((first, second) => first.created - second.created);
  return {selected: current, repeat: audio.loop, tracks: saved};
};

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
