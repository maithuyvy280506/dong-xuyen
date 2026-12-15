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

  async function buildPublic(data) {
    const wall = document.getElementById('wall').cloneNode(true);
    wall.insertAdjacentHTML('afterbegin', `<nav class="public-wall-nav" aria-label="Điều hướng Wall">
      <a href="#wallBio">Hồ sơ</a>
      <a href="#wallMusic">Âm nhạc</a>
      <a href="#wallArchive">Truyện</a>
      <a id="publicStudioLink" href="studio.html">Thiết lập</a>
    </nav>`);
    wall.querySelector('.wall-weather')?.remove();
    for (const element of wall.querySelectorAll('.wall-reveal-pending,.wall-reveal-arrived')) {
      element.classList.remove('wall-reveal-pending', 'wall-reveal-arrived');
      element.style.removeProperty('--wall-reveal-delay');
    }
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

    const musicStatus = document.createElement('p');
    musicStatus.id = 'publicMusicStatus';
    musicStatus.setAttribute('role', 'status');
    wall.querySelector('.playlist-disclosure').after(musicStatus);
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
    const title = document.createElement('title');
    title.textContent = document.getElementById('studioHeader').querySelector('.brand b').textContent;
    return '<!doctype html><html lang="vi"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' + title.outerHTML +
      '<link rel="stylesheet" href="style.css?v=studio-tabs-3"><script src="app.js?v=studio-tabs-3" defer></script></head>' +
      '<body class="exported-wall">' + wall.outerHTML + storyPages.outerHTML +
      '<script id="publishedPlaylist" type="application/json">' + playlist + '</script></body></html>';
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], {type}));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  window.wallPublication = {snapshot, buildPublic, download};
})();
