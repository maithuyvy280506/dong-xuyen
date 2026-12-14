(() => {
  'use strict';

  const themes = {
    paper: {background: '#f7f1e7', ink: '#292421', accent: '#8c4931'},
    night: {background: '#1c1d25', ink: '#f3e8dc', accent: '#efb183'},
    mist: {background: '#eaf0ec', ink: '#21342e', accent: '#376653'}
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const page = $('storyPage');
  const appearances = new WeakMap();
  const originalTitle = document.title;
  let library = [];
  let database;
  let wallScroll = 0;
  let flash = '';
  let previewUrls = [];
  let activeTransition;
  let loading = true;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function anchor(text, href, className = 'story-action') {
    const element = node('a', className, text);
    element.href = href;
    return element;
  }

  function newId() {
    return crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
  }

  function oldStories() {
    try {
      const saved = JSON.parse(localStorage.getItem('gh-wall-stories') || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(story => story && typeof story.title === 'string').map((story, index) => {
        const content = typeof story.content === 'string' ? story.content : '';
        return {
          id: String(story.id || 'old-' + index),
          title: story.title,
          description: '',
          tags: story.genre ? [String(story.genre)] : [],
          colors: themes.paper,
          theme: 'paper',
          created: index,
          chapters: content.trim() ? [{id: 'chuong-1', title: 'Chương 1', content, published: true}] : []
        };
      });
    } catch {
      return [];
    }
  }

  function openStories() {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('gh-wall-story-studio', 1);
      open.onupgradeneeded = () => {
        const store = open.result.createObjectStore('series', {keyPath: 'id'});
        for (const story of oldStories()) store.put(story);
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error('Kho truyện đang được mở trong tab khác.'));
    });
  }

  function loadLibrary() {
    return new Promise((resolve, reject) => {
      const read = database.transaction('series').objectStore('series').getAll();
      read.onsuccess = () => resolve(read.result.sort((first, second) => first.created - second.created));
      read.onerror = () => reject(read.error);
    });
  }

  async function changeStory(id, update) {
    if (!database) throw new Error('Kho truyện chưa khả dụng. Hãy kiểm tra quyền lưu trữ của trình duyệt.');
    await new Promise((resolve, reject) => {
      const transaction = database.transaction('series', 'readwrite');
      const store = transaction.objectStore('series');
      const read = store.get(id);
      let changeError;
      read.onsuccess = () => {
        try {
          const updated = update(read.result);
          if (updated) store.put(updated);
          else store.delete(id);
        } catch (error) {
          changeError = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(changeError || new Error('Không lưu được thay đổi. Hãy kiểm tra dung lượng trình duyệt.'));
    });
    library = await loadLibrary();
    renderLibrary();
  }

  const published = story => story.chapters.filter(chapter => chapter.published);
  const settingsLink = story => '#/bo-truyen/' + encodeURIComponent(story.id);
  const editorLink = (story, chapter) => '#/soan/' + encodeURIComponent(story.id) + '/' + encodeURIComponent(chapter?.id || 'moi');

  function readLink(story, chapter, exported = false) {
    const id = encodeURIComponent(story.id);
    const suffix = chapter ? '/' + encodeURIComponent(chapter.id) : '';
    return (exported ? '#truyen-' : '#/truyen/') + id + suffix;
  }

  function artwork(story, className, canAnimate = false) {
    const frame = node('div', 'story-artwork image-frame ' + className);
    frame.setAttribute('aria-hidden', 'true');
    if (canAnimate) frame.dataset.coverId = story.id;
    if (story.cover) {
      const image = node('img');
      image.src = story.cover;
      image.alt = '';
      imageTools.frameImage(image, story.coverFrame);
      frame.append(image);
    }
    return frame;
  }

  function storyCard(story, exported) {
    const card = node('div', 'story-card');
    const link = anchor('', readLink(story, null, exported), 'story-card-link');
    const info = node('div', 'story-card-info');
    const details = [...story.tags, published(story).length + ' chương'].join(' · ');
    info.append(node('h4', '', story.title), node('p', 'story-card-count', details));
    if (story.description) info.append(node('p', 'story-excerpt', story.description));
    info.append(node('span', 'story-card-read', 'Mở truyện ↗'));
    link.append(artwork(story, 'story-card-cover', !exported), info);
    card.append(link);
    return card;
  }

  function renderLibrary() {
    const wall = $('storyWall');
    const editor = $('storyLibrary');
    wall.replaceChildren();
    editor.replaceChildren();
    if (!library.length) {
      wall.append(node('p', 'empty-story', loading ? 'Đang tải truyện…' : 'Chưa có bộ truyện.'));
      return;
    }
    for (const story of library) {
      wall.append(storyCard(story));
      const item = node('div', 'story-library-item');
      item.append(anchor(story.title, readLink(story), 'story-library-title'),
        anchor('Chỉnh sửa', settingsLink(story), 'story-library-edit'));
      editor.append(item);
    }
  }

  function usesManualColors(story) {
    if (story?.colorMode) return story.colorMode === 'manual';
    return Boolean(story?.colors && Object.keys(themes.paper).some(key => story.colors[key] !== themes.paper[key]));
  }

  function appearance(element, story, useWallColors = false) {
    const manualColors = !useWallColors && usesManualColors(story) ? story.colors : null;
    const key = JSON.stringify([useWallColors, manualColors, story.backdrop, story.backdropFrame]);
    if (appearances.get(element)?.key === key) return;
    const appearance = {key};
    appearances.set(element, appearance);

    for (const name of Object.keys(themes.paper)) element.style.removeProperty('--book-' + name);
    if (manualColors && /^#[0-9a-f]{6}$/i.test(manualColors.background)) {
      const {background, ink, accent} = manualColors;
      element.style.setProperty('--book-background', background);
      element.style.setProperty('--book-ink', imageTools.readable(background, ink));
      element.style.setProperty('--book-accent', imageTools.readable(background, accent));
    }

    element.querySelector('.story-backdrop')?.remove();
    if (!story.backdrop) return;
    const background = node('div', 'story-backdrop image-frame');
    const image = node('img');
    image.src = story.backdrop;
    image.alt = '';
    imageTools.frameImage(image, story.backdropFrame);
    background.append(image);
    element.prepend(background);

    if (!useWallColors && !manualColors) {
      appearance.ready = imageTools.dominant(story.backdrop, story.backdropFrame, 2).then(color => {
        if (!color || appearances.get(element) !== appearance) return;
        const accent = document.body.style.getPropertyValue('--wall-book-accent').trim();
        element.style.setProperty('--book-background', color);
        element.style.setProperty('--book-ink', imageTools.readable(color));
        element.style.setProperty('--book-accent', imageTools.readable(color, accent));
      });
    }
  }

  function pageBar(parent, backText, back, action) {
    const bar = node('div', 'story-topbar');
    const content = node('div', 'story-topbar-inner');
    content.append(anchor(backText, back, 'story-back'));
    if (action) content.append(action);
    bar.append(content);
    parent.append(bar);
  }

  function pageHeading(title) {
    const heading = node('h1', 'story-page-heading', title);
    heading.tabIndex = -1;
    return heading;
  }

  function chapterList(story, current, exported) {
    const list = node('ol', 'story-chapter-list');
    published(story).forEach((chapter, index) => {
      const item = node('li');
      const number = 'Chương ' + (index + 1);
      const label = chapter.title === number ? number : number + ' · ' + chapter.title;
      const link = anchor(label, readLink(story, chapter, exported), 'story-chapter-link');
      if (chapter === current) link.setAttribute('aria-current', 'page');
      item.append(link);
      list.append(item);
    });
    return list;
  }

  function renderSeries(parent, story, exported = false) {
    appearance(parent, story);
    const chapters = published(story);
    pageBar(parent, '← Về wall', exported ? '#wall' : '#/wall',
      exported ? null : anchor('Chỉnh sửa truyện', settingsLink(story)));

    const frame = node('div', 'story-page-frame series-frame');
    const hero = node('div', 'series-hero');
    const info = node('div', 'series-info');
    info.append(node('p', 'story-kicker', chapters.length + ' chương'), pageHeading(story.title));
    if (story.tags.length) {
      const tags = node('ul', 'series-tags');
      for (const tag of story.tags) tags.append(node('li', '', tag));
      info.append(tags);
    }
    if (story.description) info.append(node('p', 'story-description', story.description));
    if (chapters.length) info.append(anchor('Bắt đầu đọc →', readLink(story, chapters[0], exported), 'story-action story-action-primary'));
    hero.append(artwork(story, 'series-cover', !exported), info);
    frame.append(hero);

    const contents = node('section', 'series-contents');
    const heading = node('div', 'series-contents-heading');
    heading.append(node('h2', '', 'Danh sách chương'));
    if (!exported) heading.append(anchor('＋ Viết chương', editorLink(story)));
    contents.append(heading);
    contents.append(chapters.length ? chapterList(story, null, exported) : node('p', 'story-empty', 'Chưa có chương được đăng.'));

    const drafts = story.chapters.filter(chapter => !chapter.published);
    if (!exported && drafts.length) {
      const draftList = node('ul', 'story-chapter-list');
      for (const chapter of drafts) {
        const item = node('li');
        item.append(anchor(chapter.title, editorLink(story, chapter), 'story-chapter-link'));
        draftList.append(item);
      }
      contents.append(node('h3', 'series-drafts-heading', 'Bản nháp'), draftList);
    }
    frame.append(contents);
    parent.append(frame);
  }

  function chapterNav(story, chapter, chapters, index, bottom, exported) {
    const nav = node('nav', 'chapter-nav' + (bottom ? ' chapter-nav-bottom' : ''));
    nav.setAttribute('aria-label', bottom ? 'Điều hướng cuối chương' : 'Điều hướng đầu chương');
    const prev = chapters[index - 1];
    const next = chapters[index + 1];
    const toc = node('details', 'chapter-toc');
    toc.append(node('summary', 'story-action', 'Mục lục'), chapterList(story, chapter, exported));
    const previous = prev ? anchor('← Chương trước', readLink(story, prev, exported)) : node('span', 'story-action is-disabled', '← Chương trước');
    const following = next ? anchor('Chương sau →', readLink(story, next, exported)) : node('span', 'story-action is-disabled', 'Chương sau →');
    nav.append(previous, toc, following);
    return nav;
  }

  function prose(element, content) {
    const paragraphs = content.trim().split(/\r?\n[ \t]*\r?\n+/);
    element.replaceChildren(...paragraphs.map(paragraph => node('p', '', paragraph)));
  }

  function renderChapter(parent, story, chapter, exported = false) {
    const chapters = published(story);
    const index = chapters.indexOf(chapter);
    appearance(parent, story);
    pageBar(parent, '← Về bộ truyện', readLink(story, null, exported),
      exported ? null : anchor('Sửa chương', editorLink(story, chapter)));

    const frame = node('div', 'story-page-frame chapter-frame');
    frame.append(chapterNav(story, chapter, chapters, index, false, exported));
    const heading = node('div', 'chapter-heading');
    heading.append(anchor(story.title, readLink(story, null, exported), 'story-kicker'));
    if (chapter.title !== 'Chương ' + (index + 1)) {
      heading.append(node('p', 'chapter-position', 'Chương ' + (index + 1) + ' / ' + chapters.length));
    }
    heading.append(pageHeading(chapter.title));
    const content = node('div', 'chapter-prose');
    prose(content, chapter.content);
    frame.append(heading, content, chapterNav(story, chapter, chapters, index, true, exported));
    parent.append(frame);
  }

  function formError(form, message) {
    form.querySelector('.story-form-message').textContent = message;
  }

  async function submitForm(form, operation) {
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    formError(form, 'Đang lưu…');
    try {
      await operation();
    } catch (error) {
      formError(form, error.message || 'Không lưu được thay đổi.');
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  function nextPage(form, hash, message) {
    if (!form.isConnected) return;
    flash = message;
    location.hash = hash;
  }

  function renderSeriesForm(story) {
    pageBar(page, story ? '← Về bộ truyện' : '← Về kho truyện', story ? readLink(story) : '#/kho-truyen');
    const frame = node('div', 'story-page-frame workspace-frame');
    frame.append(pageHeading(story ? 'Chỉnh sửa bộ truyện' : 'Tạo bộ truyện'));
    const workspace = $('seriesFormTemplate').content.cloneNode(true);
    const form = workspace.querySelector('form');
    const fields = form.elements;
    fields.title.value = story?.title || '';
    fields.description.value = story?.description || '';
    fields.tags.value = story?.tags.join(', ') || '';
    fields.theme.value = story?.theme || 'paper';
    fields.autoColors.checked = !usesManualColors(story);
    const customColors = workspace.querySelector('.story-custom-colors');
    const colors = story?.colors || themes.paper;
    for (const key of Object.keys(themes.paper)) fields[key].value = colors[key];

    const assets = {
      cover: {saved: story?.cover, frame: story?.coverFrame, remove: fields.removeCover},
      backdrop: {saved: story?.backdrop, frame: story?.backdropFrame, remove: fields.removeBackdrop}
    };
    const preview = workspace.querySelector('.story-theme-preview');
    const previewDisplay = preview.querySelector('.story-preview-display');
    const previewCover = preview.querySelector('.story-preview-cover');
    const previewMode = preview.querySelector('.story-preview-toolbar button');
    previewMode.onclick = () => {
      const active = previewMode.getAttribute('aria-pressed') === 'true';
      previewMode.setAttribute('aria-pressed', String(!active));
      updatePreview();
    };
    let shownCover;
    let shownFrame;

    function updatePreview() {
      const colorMode = fields.autoColors.checked ? 'auto' : 'manual';
      customColors.hidden = fields.autoColors.checked;
      const data = {colorMode, colors: {}};
      for (const key of Object.keys(themes.paper)) data.colors[key] = fields[key].value;
      for (const [key, asset] of Object.entries(assets)) {
        data[key] = asset.remove.checked ? '' : asset.preview || asset.saved;
        data[key + 'Frame'] = asset.frame;
      }
      appearance(previewDisplay, data, previewMode.getAttribute('aria-pressed') !== 'true');
      if (data.cover !== shownCover || data.coverFrame !== shownFrame || !previewCover.firstChild) {
        previewCover.replaceChildren(artwork(data, 'story-preview-art'));
        shownCover = data.cover;
        shownFrame = data.coverFrame;
      }
      previewDisplay.querySelector('h2').textContent = fields.title.value.trim() || 'Tên bộ truyện';
      previewDisplay.querySelector('.story-description').textContent = fields.description.value.trim() || 'Mô tả truyện';
    }

    for (const [key, asset] of Object.entries(assets)) {
      const removeLabel = asset.remove.closest('label');
      removeLabel.hidden = !asset.saved;
      const refresh = imageTools.bind(fields[key], {
        ratio: key === 'cover' ? .75 : 2,
        max: 8,
        error: message => formError(form, message),
        get: () => {
          const source = asset.upload || asset.saved;
          return source && !asset.remove.checked ? {source, frame: asset.frame} : null;
        },
        apply: (source, frame) => {
          if (source instanceof Blob && source !== asset.upload) {
            if (asset.preview) URL.revokeObjectURL(asset.preview);
            asset.upload = source;
            asset.preview = URL.createObjectURL(source);
            previewUrls.push(asset.preview);
          }
          asset.frame = frame;
          asset.edited = true;
          asset.remove.checked = false;
          removeLabel.hidden = false;
          formError(form, '');
          updatePreview();
        }
      });
      asset.remove.onchange = () => {
        refresh();
        updatePreview();
      };
    }
    form.addEventListener('input', event => {
      if (event.target.type !== 'file' && event.target !== fields.theme) updatePreview();
    });
    fields.theme.onchange = () => {
      for (const key of Object.keys(themes.paper)) fields[key].value = themes[fields.theme.value][key];
      updatePreview();
    };
    updatePreview();

    form.onsubmit = event => {
      event.preventDefault();
      const title = fields.title.value.trim();
      if (!title) return formError(form, 'Nhập tên bộ truyện.');
      const id = story?.id || newId();
      const entry = {
        title,
        description: fields.description.value.trim(),
        tags: [...new Set(fields.tags.value.split(',').map(tag => tag.trim()).filter(Boolean))],
        theme: fields.theme.value,
        colorMode: fields.autoColors.checked ? 'auto' : 'manual',
        colors: Object.fromEntries(Object.keys(themes.paper).map(key => [key, fields[key].value]))
      };
      submitForm(form, async () => {
        const images = await Promise.all(Object.entries(assets).map(async ([key, asset]) => {
          const remove = asset.remove.checked;
          const upload = !remove && asset.upload ? await imageTools.readData(asset.upload) : '';
          return {key, remove, upload, frame: asset.frame, edited: asset.edited};
        }));
        await changeStory(id, current => {
          if (story && !current) throw new Error('Bộ truyện đã bị xóa.');
          const result = {...(current || {id, created: Date.now(), chapters: []}), ...entry};
          for (const {key, remove, upload, frame, edited} of images) {
            if (remove || upload) result[key] = upload;
            if (remove || edited) result[key + 'Frame'] = remove ? null : frame;
          }
          return result;
        });
        nextPage(form, readLink({id}), 'Đã lưu bộ truyện.');
      });
    };

    if (story) {
      const remove = form.querySelector('[data-delete]');
      remove.hidden = false;
      remove.onclick = () => {
        if (!confirm('Xóa bộ truyện này cùng toàn bộ chương?')) return;
        submitForm(form, async () => {
          await changeStory(story.id, () => null);
          nextPage(form, '#/kho-truyen', 'Đã xóa bộ truyện.');
        });
      };
    }
    frame.append(workspace);
    page.append(frame);
  }

  function renderChapterForm(story, chapter) {
    const back = readLink(story, chapter?.published ? chapter : null);
    pageBar(page, chapter?.published ? '← Về trang đọc' : '← Về bộ truyện', back);
    const frame = node('div', 'story-page-frame workspace-frame chapter-workspace');
    frame.append(pageHeading(chapter ? 'Chỉnh sửa chương' : 'Viết chương mới'), node('p', 'story-kicker', story.title));
    const fragment = $('chapterFormTemplate').content.cloneNode(true);
    const form = fragment.querySelector('form');
    const fields = form.elements;
    const preview = form.querySelector('.chapter-prose');
    fields.title.value = chapter?.title || '';
    fields.title.placeholder = 'Chương ' + (published(story).length + 1);
    fields.content.value = chapter?.content || '';
    fields.content.oninput = () => prose(preview, fields.content.value);
    prose(preview, fields.content.value);

    if (chapter) {
      const remove = form.querySelector('[data-delete]');
      remove.hidden = false;
      remove.onclick = () => {
        if (!confirm('Xóa chương này?')) return;
        submitForm(form, async () => {
          await changeStory(story.id, current => {
            if (!current) throw new Error('Bộ truyện đã bị xóa.');
            return {...current, chapters: current.chapters.filter(item => item.id !== chapter.id)};
          });
          nextPage(form, readLink(story), 'Đã xóa chương.');
        });
      };
    }
    if (chapter?.published) {
      form.querySelector('[value="draft"]').hidden = true;
      form.querySelector('[value="publish"]').textContent = 'Lưu thay đổi';
    }
    form.onsubmit = event => {
      event.preventDefault();
      const title = fields.title.value.trim();
      const content = fields.content.value.trim();
      if (!title || !content) return formError(form, 'Nhập tên và nội dung chương.');
      const publish = chapter?.published || event.submitter?.value !== 'draft';
      const edited = {id: chapter?.id || newId(), title, content, published: publish};
      submitForm(form, async () => {
        await changeStory(story.id, current => {
          if (!current) throw new Error('Bộ truyện đã bị xóa.');
          if (!chapter) return {...current, chapters: [...current.chapters, edited]};
          if (!current.chapters.some(item => item.id === chapter.id)) throw new Error('Chương đã bị xóa.');
          return {...current, chapters: current.chapters.map(item => item.id === chapter.id ? {...edited, published: item.published || publish} : item)};
        });
        const saved = library.find(item => item.id === story.id)?.chapters.find(item => item.id === edited.id);
        if (!saved) return nextPage(form, readLink(story), 'Chương đã bị xóa.');
        const message = saved.published ? (chapter?.published ? 'Đã lưu chương.' : 'Đã đăng chương.') : 'Đã lưu bản nháp.';
        nextPage(form, readLink(story, saved.published ? saved : null), message);
      });
    };
    frame.append(fragment);
    page.append(frame);
  }

  function routeFromHash() {
    try {
      if (location.hash.startsWith('#/')) return location.hash.slice(2).split('/').map(decodeURIComponent);
    } catch {}
    return [];
  }

  function coverFor(root, id) {
    return [...root.querySelectorAll('[data-cover-id]')].find(cover => cover.dataset.coverId === id);
  }

  function showPage(animate = false) {
    const hash = location.hash;
    const [view, id, chapterId] = routeFromHash();
    const reading = ['truyen', 'bo-truyen', 'soan'].includes(view);
    const wasOnStudio = page.hidden;
    const story = library.find(item => item.id === id);
    const chapter = story?.chapters.find(item => item.id === chapterId);
    activeTransition?.skipTransition();
    if (wasOnStudio && reading) wallScroll = window.scrollY;

    const paint = movingCover => {
      if (hash !== location.hash) return;
      previewUrls.forEach(url => URL.revokeObjectURL(url));
      previewUrls = [];
      page.replaceChildren();
      page.removeAttribute('style');
      appearances.delete(page);
      page.hidden = !reading;
      page.classList.toggle('story-editing', view === 'bo-truyen' || view === 'soan');
      $('studio').hidden = reading;
      $('studioHeader').hidden = reading;

      if (reading) {
        if (view === 'bo-truyen' && (story || id === 'moi')) renderSeriesForm(story);
        else if (view === 'soan' && story && (chapter || chapterId === 'moi')) renderChapterForm(story, chapter);
        else if (view === 'truyen' && story && !chapterId) renderSeries(page, story);
        else if (view === 'truyen' && story && chapter?.published) renderChapter(page, story, chapter);
        else {
          pageBar(page, '← Về wall', '#/wall');
          const frame = node('div', 'story-page-frame workspace-frame');
          frame.append(pageHeading(loading ? 'Đang tải truyện…' : 'Không tìm thấy truyện hoặc chương.'));
          page.append(frame);
        }
        if (movingCover) {
          const cover = coverFor(page, id);
          if (cover) cover.style.viewTransitionName = 'book-cover';
        }
        if (flash) {
          const notice = node('p', 'story-flash', flash);
          notice.setAttribute('role', 'status');
          page.querySelector('.story-topbar').after(notice);
        }
        const title = page.querySelector('h1');
        document.title = title.textContent + ' · ' + originalTitle;
        if (animate) title.focus({preventScroll: true});
        window.scrollTo(0, 0);
      } else {
        document.title = originalTitle;
        if (view === 'kho-truyen') {
          document.body.classList.remove('phone-wall');
          document.querySelector('[data-tab="story"]').click();
          if (flash) status(flash);
          $('newStory').focus({preventScroll: true});
          window.scrollTo(0, 0);
        } else if (view === 'wall' || !wasOnStudio) {
          if (view === 'wall' && phoneScreen.matches) document.body.classList.add('phone-wall');
          const focus = phoneScreen.matches && !document.body.classList.contains('phone-wall') ? $('openWall') : $('wall');
          focus.tabIndex = 0;
          if (animate) focus.focus({preventScroll: true});
          window.scrollTo(0, wallScroll);
        }
      }
      flash = '';
    };

    if (animate && !reduceMotion.matches && document.startViewTransition && (reading || !wasOnStudio)) {
      const oldCover = view === 'truyen' && !chapterId && wasOnStudio && story ? coverFor($('storyWall'), id) : null;
      const visibleCover = oldCover && oldCover.getBoundingClientRect().width > 0;
      if (visibleCover) oldCover.style.viewTransitionName = 'book-cover';
      const transition = document.startViewTransition(() => paint(visibleCover));
      activeTransition = transition;
      transition.ready.catch(() => {});
      transition.finished.catch(() => {}).finally(() => {
        if (visibleCover) oldCover.style.removeProperty('view-transition-name');
        if (activeTransition === transition) activeTransition = null;
      });
    } else {
      paint(false);
      if (animate && reading && !reduceMotion.matches) {
        page.animate([{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'translateY(0)'}],
          {duration: 280, easing: 'ease-out'});
      }
    }
  }

  window.wallStories = async function () {
    await ready;
    if (!database) throw new Error('Không đọc được kho truyện để sao lưu.');
    return loadLibrary();
  };

  window.exportStoryPages = async function (wall, snapshot) {
    const seriesList = snapshot ?? await window.wallStories();
    const archive = wall.querySelector('#storyWall');
    const pages = node('div', 'export-story-pages');
    for (const color of Object.keys(themes.paper)) {
      const property = '--wall-book-' + color;
      pages.style.setProperty(property, document.body.style.getPropertyValue(property));
    }
    archive.replaceChildren();
    for (const story of seriesList) {
      archive.append(storyCard(story, true));
      const series = node('div', 'story-page export-story-page');
      series.id = readLink(story, null, true).slice(1);
      renderSeries(series, story, true);
      pages.append(series);
      for (const chapter of published(story)) {
        const reader = node('div', 'story-page export-story-page');
        reader.id = readLink(story, chapter, true).slice(1);
        renderChapter(reader, story, chapter, true);
        pages.append(reader);
      }
    }
    if (!seriesList.length) archive.append(node('p', 'empty-story', 'Chưa có bộ truyện.'));
    await Promise.all([...pages.children].map(element => appearances.get(element)?.ready));
    return pages;
  };

  if (typeof IntersectionObserver === 'function' && !reduceMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('reveal');
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      }
    }, {rootMargin: '0px 0px -36px 0px'});
    document.querySelectorAll('.bio,.music-card,.stories > .eyebrow,.stories > h3,.closing').forEach(element => {
      element.classList.add('reveal');
      observer.observe(element);
    });
  }

  window.addEventListener('hashchange', () => showPage(true));
  const ready = (async () => {
    try {
      database = await openStories();
      library = await loadLibrary();
    } catch {
      library = oldStories();
      status('Không mở được kho truyện. Hãy kiểm tra quyền lưu trữ của trình duyệt.');
    }
    loading = false;
    renderLibrary();
    if (location.hash) showPage();
  })();
  renderLibrary();
})();
