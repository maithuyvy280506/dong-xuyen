(() => {
  'use strict';

  async function snapshot() {
    const [profile, music, stories] = await Promise.all([wallProfile(), wallMusic(), wallStories()]);
    const tracks = await Promise.all(music.tracks.map(async track => ({
      ...track,
      audio: track.audio ? await imageTools.readData(track.audio) : null,
      audioName: track.audio?.name || '',
      cover: track.cover ? await imageTools.readData(track.cover) : null,
      coverName: track.cover?.name || ''
    })));
    return {version: 1, savedAt: new Date().toISOString(), profile, music: {...music, tracks}, stories};
  }

  function runPublishedPlayer(playlist) {
    const get = id => document.getElementById(id);
    const audio = get('audio');
    const disc = get('discImage');
    const play = get('play');
    const songs = playlist.tracks;
    const buttons = [];
    let selected = -1;

    function showPlaying(on) {
      get('record').classList.toggle('playing', on);
      get('record').closest('.music-card').classList.toggle('is-playing', on);
      get('playIcon').toggleAttribute('hidden', on);
      get('pauseIcon').toggleAttribute('hidden', !on);
      play.setAttribute('aria-label', on ? 'Tạm dừng' : 'Phát nhạc');
    }

    function start() {
      if (selected < 0) return;
      get('publicMusicStatus').textContent = '';
      audio.play().catch(error => {
        if (error.name !== 'AbortError') get('publicMusicStatus').textContent = 'Không phát được bản nhạc này.';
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
        get('nowTitle').textContent = song.name;
        get('nowArtist').textContent = song.artist;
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
      get('elapsed').textContent = clock(audio.currentTime);
      get('duration').textContent = clock(audio.duration);
      get('seek').value = Number.isFinite(audio.duration) && audio.duration > 0 ? 1000 * audio.currentTime / audio.duration : 0;
    }

    const list = get('wallPlaylist');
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
    get('wallTrackCount').textContent = songs.length;
    for (const id of ['play', 'prev', 'next', 'seek', 'repeat']) get(id).disabled = !songs.length;

    audio.loop = playlist.repeat;
    get('repeat').setAttribute('aria-pressed', String(audio.loop));
    get('repeat').onclick = () => {
      audio.loop = !audio.loop;
      get('repeat').setAttribute('aria-pressed', String(audio.loop));
    };
    get('prev').onclick = () => move(-1);
    get('next').onclick = () => move(1);
    play.onclick = () => audio.paused ? start() : audio.pause();
    get('seek').oninput = event => {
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
      if (audio.src) get('publicMusicStatus').textContent = 'Không tải được bản nhạc này.';
    });
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'emptied']) {
      audio.addEventListener(event, updateTime);
    }
    select(Math.max(0, songs.findIndex(song => song.id === playlist.selected)), false);
  }

  async function buildPublic(data) {
    const [css, art] = await Promise.all(['style.css', 'landscape.svg'].map(async path => {
      const response = await fetch(path);
      if (!response.ok) throw new Error('Không tải được tệp giao diện.');
      return response.text();
    }));

    const wall = document.getElementById('wall').cloneNode(true);
    wall.querySelectorAll('.reveal,.revealed').forEach(element => element.classList.remove('reveal', 'revealed'));
    wall.querySelector('#audio').removeAttribute('src');
    wall.querySelector('#discImage').removeAttribute('src');
    wall.querySelector('#discImage').hidden = true;
    wall.querySelector('#wallPlaylist').replaceChildren();
    wall.querySelector('.playlist-disclosure').open = false;
    wall.querySelector('#nowTitle').textContent = 'Chưa chọn nhạc';
    wall.querySelector('#nowArtist').textContent = '';
    wall.querySelector('#play').setAttribute('aria-label', 'Phát nhạc');
    wall.querySelector('#playIcon').removeAttribute('hidden');
    wall.querySelector('#pauseIcon').setAttribute('hidden', '');
    wall.querySelector('#record').classList.remove('playing');
    wall.querySelector('.music-card').classList.remove('is-playing');

    const status = document.createElement('p');
    status.id = 'publicMusicStatus';
    status.setAttribute('role', 'status');
    wall.querySelector('.playlist-disclosure').after(status);
    const storyPages = await window.exportStoryPages(wall, data.stories);

    const http = value => /^https?:\/\//i.test(value || '') ? value : '';
    const tracks = data.music.tracks.flatMap(track => {
      const source = track.audio || http(track.audioLink);
      if (!source) return [];
      const image = document.createElement('img');
      imageTools.frameImage(image, track.coverFrame);
      return [{
        id: track.id, name: track.name, artist: track.artist, source,
        cover: track.cover || http(track.coverLink),
        coverClass: image.className, coverStyle: image.style.cssText
      }];
    });

    const playlist = JSON.stringify({...data.music, tracks}).replaceAll('<', '\\u003c');
    const stylesheet = css.replaceAll("url('landscape.svg')", "url('data:image/svg+xml," + encodeURIComponent(art) + "')");
    const title = document.createElement('title');
    title.textContent = document.getElementById('studioHeader').querySelector('.brand b').textContent;
    return '<!doctype html><html lang="vi"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' + title.outerHTML +
      '<style>' + stylesheet + '#publicMusicStatus:empty{display:none}</style></head>' +
      '<body class="exported-wall">' + wall.outerHTML + storyPages.outerHTML +
      '<script id="publishedPlaylist" type="application/json">' + playlist + '</script>' +
      '<script>(' + runPublishedPlayer.toString() +
      ')(JSON.parse(document.getElementById("publishedPlaylist").textContent));</script></body></html>';
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], {type}));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function run(button, action) {
    button.disabled = true;
    status('Đang tập hợp dữ liệu…');
    try {
      await action(await snapshot());
    } catch (error) {
      status(error.message || 'Không thể lưu bản sao.');
    } finally {
      button.disabled = false;
    }
  }

  const backup = document.getElementById('backup');
  backup?.addEventListener('click', () => run(backup, async data => {
    download('dong-xuyen-sao-luu-' + data.savedAt.slice(0, 10) + '.json', JSON.stringify(data), 'application/json');
    status('Đã tạo bản sao lưu toàn bộ, gồm cả bản nháp.');
  }));

  const publish = document.getElementById('export');
  publish?.addEventListener('click', () => run(publish, async data => {
    download('wall.html', await buildPublic(data), 'text/html;charset=utf-8');
    status('Đã tạo wall.html chỉ xem, có nhạc và các chương đã đăng.');
  }));

  window.wallPublication = {snapshot, buildPublic, download};
})();
