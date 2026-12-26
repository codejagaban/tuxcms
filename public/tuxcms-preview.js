/**
 * TuxCMS preview bridge.
 *
 * A site built elsewhere loads this on the page it shows editors (the one its
 * /api/draft route opens). Framed by the TuxCMS page editor, it lets the two
 * work as one screen:
 *
 *   - the editor sends the page as it stands, unsaved changes included, and
 *     the site redraws with it:  window.addEventListener('tuxcms:page', (e) => e.detail)
 *   - the editor says when the page was saved:  'tuxcms:saved'
 *   - picking a section in the editor scrolls the page to it
 *   - clicking something on the page opens its field in the editor
 *
 * The site marks what it draws, as a TuxCMS theme does:
 *
 *   <section data-tuxcms-section="12">            the section's key
 *   <h2 data-tuxcms-field="12:title">             key, then the field's path
 *   <p data-tuxcms-field="12:data.items.0.text">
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

  var state = { page: null };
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

  var scrollTo = function (key) {
    var element = document.querySelector('[data-tuxcms-section="' + css(key) + '"]');
    var box = element && drawn(element);
    if (!box) return;
    var padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, box.top + window.scrollY - padding), behavior: calm ? 'auto' : 'smooth' });
  };

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.origin !== editor || event.source !== window.parent || !data || data.tuxcms !== 'editor') return;

    if (data.type === 'page') {
      state.page = data.page;
      announce('tuxcms:page', data.page);
    } else if (data.type === 'saved') {
      announce('tuxcms:saved', null);
    } else if (data.type === 'scroll') {
      scrollTo(data.section);
    }
  });

  // A click on something marked opens it in the editor. Links go nowhere:
  // leaving the page would leave the editor looking at something else.
  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    var field = target.closest('[data-tuxcms-field]');
    var section = target.closest('[data-tuxcms-section]');
    var link = target.closest('a[href]');

    if (field) {
      var marker = field.getAttribute('data-tuxcms-field') || '';
      var at = marker.indexOf(':');
      if (at > 0) {
        event.preventDefault();
        event.stopPropagation();
        tell('focus', { section: marker.slice(0, at), path: marker.slice(at + 1) });
        return;
      }
    }

    if (link) event.preventDefault();
    if (section) tell('select', { section: section.getAttribute('data-tuxcms-section') });
  }, true);

  // What can be clicked says so under the pointer, and only there: the page
  // otherwise looks exactly as visitors see it.
  var style = document.createElement('style');
  style.textContent = [
    '[data-tuxcms-field] { cursor: pointer; }',
    // Only the innermost thing under the pointer, not every list around it.
    '[data-tuxcms-field]:hover:not(:has([data-tuxcms-field]:hover)) { outline: 2px solid oklch(54.6% 0.245 262.881); outline-offset: 4px; border-radius: 3px; }',
  ].join('\n');
  document.head.appendChild(style);

  tell('ready');
  // A site whose own code starts after this script asks again once it listens.
  window.addEventListener('tuxcms:listening', function () {
    if (state.page) announce('tuxcms:page', state.page); else tell('ready');
  });
})();
