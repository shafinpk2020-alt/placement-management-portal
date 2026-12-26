/* Light and dark theme, and the width of the side menu. Loaded in <head> as a plain script, before the page is
   drawn, so a dark page never flashes white. Light is the default; the choice
   made with the sun/moon button is remembered on this device. */
(function () {
  var KEY = 'meskc.theme';
  var root = document.documentElement;

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { return saved() === 'dark' ? 'dark' : 'light'; }
  function apply(theme) {
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1f3a' : '#0866ff');
  }

  window.portalTheme = {
    get: current,
    toggle: function () {
      var next = current() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) { /* private window: applies until reload */ }
      root.classList.add('theme-shift');
      apply(next);
      setTimeout(function () { root.classList.remove('theme-shift'); }, 260);
      return next;
    }
  };

  /* The side menu is full, or slim with icons only. Tablets get the slim one;
     on wider screens it is a choice, remembered on this device. On phones the
     menu slides in, so neither applies. */
  var MENU = 'meskc.menu';
  var tablet = window.matchMedia('(max-width: 1100px)');
  var phone = window.matchMedia('(max-width: 720px)');
  function choice() { try { return localStorage.getItem(MENU); } catch (e) { return null; } }
  function layout(slim) {
    root.classList.toggle('menu-slim', !phone.matches && (tablet.matches || slim));
  }
  window.portalMenu = {
    /** True where the full menu opens over the page instead of beside it. */
    slides: function () { return tablet.matches; },
    isSlim: function () { return root.classList.contains('menu-slim'); },
    toggle: function () {
      var slim = !root.classList.contains('menu-slim');
      try { localStorage.setItem(MENU, slim ? 'slim' : 'full'); } catch (e) { /* private window */ }
      // Slides only when pressed, never while a window is resized or turned.
      root.classList.add('menu-moving');
      setTimeout(function () { root.classList.remove('menu-moving'); }, 300);
      layout(slim);
    },
    onChange: function (fn) { tablet.addEventListener('change', fn); phone.addEventListener('change', fn); }
  };
  window.portalMenu.onChange(function () { layout(choice() === 'slim'); });
  layout(choice() === 'slim');

  apply(current());
  // Paper is always white.
  window.addEventListener('beforeprint', function () { root.setAttribute('data-theme', 'light'); });
  window.addEventListener('afterprint', function () { apply(current()); });
})();
