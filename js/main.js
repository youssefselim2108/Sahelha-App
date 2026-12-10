/* Wire up events and start the app. Every button carries data-act="name" (and optionally data-arg);
   the matching function in SH.act changes state or calls the API, then the page re-renders. */
(function (SH) {
  var AUTH = { signin: 1, signup: 1, pending: 1 };

  // An API error shows on the auth form it came from, or above the phone everywhere else
  function fail(err) {
    if (window.console) console.error(err);
    var U = SH.U();
    if (AUTH[U.screen]) U.err = err.message; else SH.S.apiErr = err.message;
  }

  function settle(p) {
    if (!p || !p.then) return;
    SH.busy = true;
    p.catch(fail).then(function () { SH.busy = false; SH.render(); });
  }

  function run(name, arg) {
    if (SH.busy) return;                      /* one API call at a time */
    var fn = SH.act[name];
    if (!fn) { if (window.console) console.warn('Unknown action: ' + name); return; }
    var U = SH.U(), p;
    if (U) { U.flash = null; U.err = ''; }   /* messages show for one step only */
    SH.S.apiErr = '';
    try { p = fn(arg); } catch (err) { fail(err); }
    settle(p);
    SH.render();
  }
  SH.run = run;

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    run(el.getAttribute('data-act'), el.getAttribute('data-arg'));
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el.matches || !el.matches('[data-in]')) return;
    SH.setIn(el.getAttribute('data-in'), el.value);
    if (el.hasAttribute('data-live')) SH.render();
  });

  // <input type=file data-file="photo:before">: shrink the image, then hand it to the screen's hook
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el.matches || !el.matches('[data-file]') || !el.files || !el.files[0] || SH.busy) return;
    var p = el.getAttribute('data-file').split(':'), hook = SH.fileHooks[p[0]];
    SH.S.apiErr = '';
    settle(SH.readImage(el.files[0]).then(function (img) { el.value = ''; return hook && hook(p[1], img); }));
    SH.render();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var el = e.target;
    if (!el.matches || !el.matches('[data-enter]')) return;
    e.preventDefault();
    run(el.getAttribute('data-enter'));
  });

  // No push yet: refresh what the visible phone shows every few seconds (FR-TRK live status, FR-NOT)
  function poll() {
    if (SH.busy || document.hidden || !SH.U().token) return;
    SH.sync().then(SH.render, function (err) { if (window.console) console.warn(err.message); });
  }

  SH.reset();
  SH.render();
  SH.restore().then(SH.render);
  window.setInterval(poll, 4000);
  window.setInterval(SH.tickClock, 20000);
})((window.SH = window.SH || {}));
