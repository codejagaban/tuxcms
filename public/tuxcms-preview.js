/**
 * TuxCMS preview bridge.
 *
 * A site built elsewhere loads this on the page it shows editors (the one its
 * /api/draft route opens). Framed by the TuxCMS page editor, the page is then
 * edited the way a TuxCMS theme is, on the page itself:
 *
 *   - marked text is typed into where it stands, and saved when left
 *   - a marked photo opens the media library, from the photo or its button
 *   - a link to another page opens that page in the editor
 *   - picking a section in the editor scrolls the page to it
 *   - the editor sends the page as it stands, unsaved changes included, and
 *     the site redraws with it:  window.addEventListener('tuxcms:page', (e) => e.detail)
 *   - the editor says when the page was saved:  'tuxcms:saved'
 *
 * The site marks what it draws, as a TuxCMS theme does:
 *
 *   <section data-tuxcms-section="12">            the section's key
 *   <h2 data-tuxcms-field="12:title">             key, then the field's path
 *   <p data-tuxcms-field="12:data.items.0.text">
 *   <img data-tuxcms-image="12:data.image">       or data-tuxcms-field on an img
 *
 * A site that draws with a library that owns its elements (React and the like)
 * can draw a section afresh after it was typed into: 'tuxcms:edited' names the
 * section, in e.detail.section, just before the new page arrives.
 *
 * A TuxCMS theme is edited by this same script: the editor puts it into the
 * page it renders, and says the page is "fixed", one that does not draw itself
 * again, so the script keeps its words and photos in step with the editor.
 *
 * Load it from the dashboard's own address, which is also the only address it
 * listens to:  <script src="https://app.tuxcms.com/tuxcms-preview.js" async></script>
 * Opened outside the editor it does nothing.
 */
(function () {
  if (window.self === window.top || window.__tuxcmsPreview) return;

  var script = document.currentScript;
  var editor = window.TUXCMS_EDITOR_ORIGIN || (script && script.src ? new URL(script.src).origin : null);
  if (!editor) return;

  var state = { page: null, fixed: false };
  // Where this page's own links lead. A page the editor wrote into the frame
  // has no address of its own, so the one its links resolve from is used.
  var home = new URL(document.baseURI).origin;
  window.__tuxcmsPreview = state;

  var tell = function (type, more) {
    var message = { tuxcms: 'preview', type: type };
    for (var key in more || {}) message[key] = more[key];
    window.parent.postMessage(message, editor);
  };

  var announce = function (name, detail) {
    window.dispatchEvent(new CustomEvent(name, { detail: detail }));
  };

  var css = function (value) {
    return window.CSS && CSS.escape ? CSS.escape(value) : String(value).replace(/"/g, '\\"');
  };

  // "12:data.items.0.question" to ['12', 'data.items.0.question']. Only the
  // first colon divides them; the path may contain more.
  var parseMarker = function (marker) {
    var at = (marker || '').indexOf(':');
    return at > 0 ? [marker.slice(0, at), marker.slice(at + 1)] : null;
  };

  var sectionOf = function (key) {
    var sections = (state.page && state.page.sections) || [];
    for (var i = 0; i < sections.length; i++) {
      if (String(sections[i].key) === String(key)) return sections[i];
    }
    return null;
  };

  // The value at a dotted path inside a section.
  var valueAt = function (section, path) {
    return path.split('.').reduce(function (value, key) {
      return value == null ? undefined : value[key];
    }, section);
  };

  var normalise = function (value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  };

  // Text with every space taken out, to tell whether two pieces of text are
  // the same words however a site breaks them into lines.
  var squash = function (value) {
    return (value || '').replace(/\s+/g, '');
  };

  // Text that may run to several lines and paragraphs: tidy the spaces but
  // keep the line breaks, and never more than one blank line in a row.
  var tidyLines = function (value) {
    return (value || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v\u00a0]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  var isMultiline = function (element, value) {
    if (typeof value === 'string' && value.indexOf('\n') !== -1) return true;
    if (element.matches('div, blockquote, section, article')) return true;
    for (var i = 0; i < element.children.length; i++) {
      if (element.children[i].matches('p, div, ul, ol, blockquote')) return true;
    }
    return false;
  };

  // An element with display: contents has no box of its own, so a wrapper
  // made that way is found by the first child that is drawn.
  var drawn = function (node) {
    var box = node.getBoundingClientRect();
    if (box.width || box.height) return box;
    for (var i = 0; i < node.children.length; i++) {
      var inner = drawn(node.children[i]);
      if (inner) return inner;
    }
    return null;
  };

  var scrollTo = function (key, instant) {
    var element = document.querySelector('[data-tuxcms-section="' + css(key) + '"]');
    var box = element && drawn(element);
    if (!box) return;
    var padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, box.top + window.scrollY - padding), behavior: calm || instant ? 'auto' : 'smooth' });
  };

  // ── The lines that show what can be edited ────────────────
  // The same lines a TuxCMS theme gets in the editor: a resting dashed line on
  // everything editable, firmer under the pointer, heavier while typing, and
  // a lighter blue where the line falls on a dark band.
  var style = document.createElement('style');
  style.setAttribute('data-tuxcms-preview', 'true');
  style.textContent = [
    '[data-tuxcms-editable] { cursor: text; outline: 1.5px dashed oklch(54.6% 0.245 262.881 / .7); outline-offset: 5px; }',
    '[data-tuxcms-editable]:hover { outline: 1.5px solid oklch(54.6% 0.245 262.881); }',
    '[data-tuxcms-editable]:focus { outline: 2px solid oklch(54.6% 0.245 262.881); }',
    '[data-tuxcms-image-editable] { cursor: pointer; outline: 1.5px dashed oklch(54.6% 0.245 262.881 / .7); outline-offset: 5px; }',
    '[data-tuxcms-image-editable]:hover { outline: 2px solid oklch(54.6% 0.245 262.881); }',
    '[data-tuxcms-on-dark][data-tuxcms-editable]:not(:hover):not(:focus) { outline-color: oklch(70.7% 0.165 254.624 / .85); }',
    '[data-tuxcms-on-dark][data-tuxcms-image-editable]:not(:hover) { outline-color: oklch(70.7% 0.165 254.624 / .85); }',
    '[data-tuxcms-on-dark][data-tuxcms-editable]:hover { outline-color: oklch(80.9% 0.105 251.813); }',
    '[data-tuxcms-on-dark][data-tuxcms-editable]:focus { outline-color: oklch(80.9% 0.105 251.813); }',
    '[data-tuxcms-on-dark][data-tuxcms-image-editable]:hover { outline-color: oklch(80.9% 0.105 251.813); }',
    '.tuxcms-photo-button { position: absolute; z-index: 2147483000; margin: 0; padding: 7px 12px; border: 0; border-radius: 6px; background: oklch(14.5% 0 0); color: oklch(100% 0 0); font: 600 12px/1 system-ui, sans-serif; letter-spacing: 0; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, .35); }',
    '.tuxcms-photo-button:hover, .tuxcms-photo-button:focus-visible { background: oklch(100% 0 0); color: oklch(14.5% 0 0); outline: 2px solid oklch(14.5% 0 0); }',
  ].join('\n');
  document.head.appendChild(style);

  var probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  var ink = probe.getContext('2d', { willReadFrequently: true });
  // Any CSS colour, whatever its notation, as [lightness 0-1, alpha 0-1].
  var readColour = function (colour) {
    ink.clearRect(0, 0, 1, 1);
    ink.fillStyle = '#000';
    ink.fillStyle = colour;
    ink.fillRect(0, 0, 1, 1);
    var data = ink.getImageData(0, 0, 1, 1).data;
    if (!data[3]) return [0, 0];
    var scale = 255 / data[3];
    return [(0.2126 * data[0] + 0.7152 * data[1] + 0.0722 * data[2]) * scale / 255, data[3] / 255];
  };
  var onDark = function (element) {
    // The line is drawn outside the element, so it sits on whatever
    // surrounds it, not on the element's own fill.
    var start = element.parentElement;
    for (var node = start; node && node.nodeType === 1; node = node.parentElement) {
      var around = getComputedStyle(node);
      var fill = readColour(around.backgroundColor);
      if (fill[1] > 0.5) return fill[0] < 0.45;
      // A photo or gradient cannot be read; light text on it means it is dark.
      if (around.backgroundImage !== 'none') break;
    }
    var filled = readColour(getComputedStyle(element).backgroundColor)[1] > 0.5 || element.matches('img, video');
    var text = readColour(getComputedStyle(filled && start ? start : element).color);
    return text[1] > 0.5 && text[0] > 0.6;
  };
  var judge = function (element) {
    try {
      element.toggleAttribute('data-tuxcms-on-dark', onDark(element));
    } catch (error) {
      // A colour that cannot be read leaves the line as it is.
    }
  };
  var judgeUnder = function (event) {
    var element = event.target && event.target.closest && event.target.closest('[data-tuxcms-editable], [data-tuxcms-image-editable]');
    if (element) judge(element);
  };
  document.addEventListener('pointerover', judgeUnder);
  document.addEventListener('focusin', judgeUnder);

  // ── Text ──────────────────────────────────────────────────
  // Text kept as markup is edited in the editor's panel, where it has a
  // proper editor; typing over it here would flatten it.
  var isPlainText = function (value) {
    return typeof value === 'string' && !/<[a-z][^>]*>/i.test(value);
  };

  var makeEditable = function (element, key, path, value) {
    if (element.getAttribute('data-tuxcms-editable') === 'true') return;
    var multiline = isMultiline(element, value);
    var read = function () {
      return multiline ? tidyLines(element.innerText) : normalise(element.textContent);
    };
    var before = read();

    element.setAttribute('data-tuxcms-editable', 'true');
    element.setAttribute('data-tuxcms-field-key', 'marker:' + key + ':' + path);
    if (multiline) element.setAttribute('data-tuxcms-multiline', 'true');
    // Plain text only, so pasting cannot carry styling into the site; the
    // older value where a browser does not know it.
    element.contentEditable = 'plaintext-only';
    if (element.contentEditable !== 'plaintext-only') element.contentEditable = 'true';
    element.setAttribute('role', 'textbox');
    element.setAttribute('aria-label', 'Edit ' + element.tagName.toLowerCase() + ' text');
    element.setAttribute('aria-multiline', multiline ? 'true' : 'false');
    element.spellcheck = true;

    element.addEventListener('focus', function () {
      before = read();
    });
    element.addEventListener('keydown', function (event) {
      // The site's own shortcuts must not hear what is being typed.
      event.stopPropagation();
      // One line: Enter finishes. Several lines: Enter starts a new one.
      if (event.key === 'Enter' && !multiline) {
        event.preventDefault();
        element.blur();
      }
    });
    element.addEventListener('blur', function () {
      var now = read();
      if (!now || now === before) return;
      before = now;
      announce('tuxcms:edited', { section: key, path: path });
      tell('edit', { section: key, path: path, value: now });
    });
  };

  // ── Photos ────────────────────────────────────────────────
  // A photo is marked as one (data-tuxcms-image), or is a marked picture, or
  // is a marked box that holds a picture and no words of its own.
  var photoMarker = function (element) {
    var named = element.getAttribute('data-tuxcms-image');
    if (named) return named;
    var marker = element.getAttribute('data-tuxcms-field');
    if (!marker) return null;
    if (element.matches('img, picture, video')) return marker;
    return !normalise(element.textContent) && element.querySelector('img, video') ? marker : null;
  };

  // The picture or film a marked element is, or holds.
  var mediaIn = function (element) {
    return element.matches('img, video') ? element : element.querySelector('video, img');
  };

  // Whether the site can show a film here: it says so, or it shows one now.
  // A page TuxCMS rendered has a fixed element for each photo, so never there.
  var takesVideo = function (element) {
    var media = mediaIn(element);
    return !state.fixed && (element.getAttribute('data-tuxcms-accepts') === 'video' || !!(media && media.matches('video')));
  };

  // Some picture files move: a GIF, or an AVIF that holds many frames, which
  // only the file's first bytes tell. Each file is looked at once: true or
  // false when known, and null while it is being found out, which calls `then`.
  var moving = {};
  var moves = function (media, then) {
    if (!media) return false;
    if (media.matches('video')) return true;
    var src = media.currentSrc || media.src || '';
    if (/\.gif([?#]|$)/i.test(src)) return true;
    if (!/\.avif([?#]|$)/i.test(src) || !window.fetch) return false;
    if (src in moving) return moving[src];
    moving[src] = null;
    fetch(src, { headers: { Range: 'bytes=0-15' } }).then(function (answer) {
      if (!answer.ok || !answer.body) return false;
      var reader = answer.body.getReader();
      return reader.read().then(function (part) {
        // The rest is not wanted, should the server send the whole file.
        reader.cancel().catch(function () {});
        return !!part.value && String.fromCharCode.apply(null, part.value.slice(4, 12)) === 'ftypavis';
      });
    }).catch(function () { return false; }).then(function (film) {
      moving[src] = film;
      if (film) then();
    });
    return null;
  };

  var askForPhoto = function (element) {
    var marker = parseMarker(photoMarker(element));
    if (!marker) return;
    var picture = mediaIn(element);
    tell('select', { section: marker[0] });
    tell('image', {
      section: marker[0],
      path: marker[1],
      url: (picture && picture.getAttribute('src')) || '',
      alt: (picture && picture.getAttribute('alt')) || '',
      video: takesVideo(element),
    });
  };

  // A photo that sits under a heading, a link or a tint never receives the
  // click itself, so every changeable photo also gets a button laid over its
  // corner, above everything else on the page.
  var photoButtons = [];
  var placePhotoButtons = function () {
    // A hero photo starts underneath the site's navigation bar, so a button
    // in its corner would be hidden there. Start below the bar. Its height is
    // used, not its position: the bar may hide as the page scrolls.
    var bar = document.querySelector('.site-header, body > header, header');
    var barBottom = bar ? bar.offsetHeight : 0;
    photoButtons.forEach(function (pair) {
      var box = pair.element.getBoundingClientRect();
      var shown = box.width > 60 && box.height > 40;
      pair.button.hidden = !shown;
      if (!shown) return;
      pair.button.style.left = (Math.max(box.left, 0) + window.scrollX + 12) + 'px';
      pair.button.style.top = (Math.max(box.top + window.scrollY, barBottom) + 12) + 'px';
    });
  };
  window.addEventListener('resize', placePhotoButtons);
  if (window.ResizeObserver && document.body) new ResizeObserver(placePhotoButtons).observe(document.body);

  // ── A page that does not draw itself again ────────────────
  // A site built elsewhere draws the page again from 'tuxcms:page'. A page
  // TuxCMS rendered stays as it was written, so what changed in the editor
  // (the panel, a photo picked, a revision restored) is put into it here.
  var follow = function () {
    if (!state.fixed) return;
    document.querySelectorAll('[data-tuxcms-field][data-tuxcms-editable]').forEach(function (element) {
      var marker = parseMarker(element.getAttribute('data-tuxcms-field'));
      var section = marker && sectionOf(marker[0]);
      var value = section ? valueAt(section, marker[1]) : undefined;
      if (typeof value !== 'string' || element === document.activeElement) return;
      if (element.getAttribute('data-tuxcms-multiline')) {
        if (tidyLines(element.innerText) !== tidyLines(value)) element.innerText = value;
      } else if (normalise(element.textContent) !== normalise(value)) {
        element.textContent = value;
      }
    });
    document.querySelectorAll('[data-tuxcms-image-editable]').forEach(function (element) {
      var marker = parseMarker(photoMarker(element));
      var section = marker && sectionOf(marker[0]);
      var picture = element.matches('img') ? element : element.querySelector('img');
      var value = section ? valueAt(section, marker[1]) : undefined;
      if (!picture || typeof value !== 'string' || !value) return;
      if (picture.getAttribute('src') !== value) {
        picture.removeAttribute('srcset');
        picture.setAttribute('src', value);
      }
      var parts = marker[1].split('.');
      var name = parts.pop();
      var parent = parts.length ? valueAt(section, parts.join('.')) : null;
      var alt = parent && parent[name === 'image' ? 'image_alt' : name + '_alt'];
      if (typeof alt === 'string' && picture.getAttribute('alt') !== alt) picture.setAttribute('alt', alt);
    });
  };

  // ── Marking the page ──────────────────────────────────────
  var watcher = null;
  var watch = function () {
    if (watcher) watcher.observe(document.body, { childList: true, subtree: true });
  };

  var install = function () {
    if (!state.page || !document.body) return;
    if (watcher) watcher.disconnect();

    document.querySelectorAll('[data-tuxcms-field]').forEach(function (element) {
      if (photoMarker(element)) return;
      var marker = parseMarker(element.getAttribute('data-tuxcms-field'));
      var section = marker && sectionOf(marker[0]);
      var value = section ? valueAt(section, marker[1]) : undefined;
      if (!section) return;
      // A page TuxCMS rendered marks exactly the element that shows a field.
      // On a site built elsewhere a marker is trusted only where the element
      // shows the field's own plain words: a link marked with its address,
      // say, shows other words, and typing over those would save them as the
      // address.
      if (state.fixed || (isPlainText(value) && squash(element.textContent) === squash(value))) makeEditable(element, marker[0], marker[1], value);
    });

    photoButtons.forEach(function (pair) { pair.button.remove(); });
    photoButtons = [];
    var buttoned = {};
    document.querySelectorAll('[data-tuxcms-image], [data-tuxcms-field]').forEach(function (element) {
      var marker = parseMarker(photoMarker(element));
      if (!marker || !sectionOf(marker[0])) return;
      element.setAttribute('data-tuxcms-image-editable', 'true');
      element.title = 'Click to replace image';

      // One button a photo, where a site draws the same one twice (a still
      // under a film, say): the first that is on the page.
      var name = marker.join(':');
      var box = element.getBoundingClientRect();
      if (buttoned[name] || box.width <= 60 || box.height <= 40) return;
      buttoned[name] = true;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'tuxcms-photo-button';
      // Marked again once a file is found to move, by then with its answer.
      var film = moves(mediaIn(element), install);
      button.textContent = film ? 'Change video' : 'Change photo';
      if (film) element.title = 'Click to replace video';
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        askForPhoto(element);
      });
      document.body.appendChild(button);
      photoButtons.push({ button: button, element: element });
    });
    placePhotoButtons();

    judgeAll();
    watch();
  };
  var judgeAll = function () {
    document.querySelectorAll('[data-tuxcms-editable], [data-tuxcms-image-editable]').forEach(judge);
  };
  // Again once the page's photos and fonts have settled.
  window.addEventListener('load', function () {
    placePhotoButtons();
    judgeAll();
  });

  // A site that draws itself again (after each change the editor sends, or as
  // its own parts load) is marked again once it has settled.
  var pending = 0;
  var settle = function () {
    window.clearTimeout(pending);
    pending = window.setTimeout(install, 150);
  };
  if (window.MutationObserver) watcher = new MutationObserver(settle);

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.origin !== editor || event.source !== window.parent || !data || data.tuxcms !== 'editor') return;

    if (data.type === 'page') {
      var first = !state.page;
      state.page = data.page;
      state.fixed = !!data.page.fixed;
      announce('tuxcms:page', data.page);
      if (first) install();
      follow();
      settle();
    } else if (data.type === 'saved') {
      announce('tuxcms:saved', null);
    } else if (data.type === 'scroll') {
      scrollTo(data.section, !!data.instant);
    }
  });

  // Every click is the editor's. Text is typed into, a photo opens the media
  // library, a link to another page opens that page in the editor, and no
  // link leaves the page: that would leave the editor looking at something
  // else.
  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('.tuxcms-photo-button')) return;

    var text = target.closest('[data-tuxcms-editable]');
    if (text) {
      var typed = parseMarker(text.getAttribute('data-tuxcms-field'));
      event.preventDefault();
      event.stopImmediatePropagation();
      if (typed) tell('select', { section: typed[0] });
      return;
    }

    var photo = target.closest('[data-tuxcms-image-editable]');
    if (photo) {
      event.preventDefault();
      event.stopImmediatePropagation();
      askForPhoto(photo);
      return;
    }

    var link = target.closest('a[href]');
    if (link) {
      event.preventDefault();
      var href = link.getAttribute('href') || '';
      if (href.charAt(0) === '#') {
        var place = document.getElementById(decodeURIComponent(href.slice(1)));
        if (place) place.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      try {
        var url = new URL(link.href, document.baseURI);
        if (url.origin === home) {
          tell('navigate', { path: url.pathname });
          return;
        }
      } catch (error) {
        // Not an address; nothing to open.
      }
    }

    // Something marked that is not one line of text or a photo (a list, a
    // card, formatted text) opens its field in the editor's panel.
    var field = target.closest('[data-tuxcms-field]');
    var marked = field && parseMarker(field.getAttribute('data-tuxcms-field'));
    if (marked) {
      event.preventDefault();
      event.stopPropagation();
      tell('focus', { section: marked[0], path: marked[1] });
      return;
    }

    var section = target.closest('[data-tuxcms-section]');
    if (section) tell('select', { section: section.getAttribute('data-tuxcms-section') });
  }, true);

  tell('ready');
  // A site whose own code starts after this script asks again once it listens.
  window.addEventListener('tuxcms:listening', function () {
    if (state.page) announce('tuxcms:page', state.page); else tell('ready');
  });
})();
