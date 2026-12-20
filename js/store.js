/* Screen state for the three apps shown on this page (customer, technician, admin).
   Each app has its own sign-in token; all data is read from and written to the Sahelha API. */
(function (SH) {
  SH.pad = function (n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; };

  /* Egyptian mobile numbers: 010, 011, 012, 015 + 8 digits. Accepts +20 / 0020 / 20 prefixes. */
  SH.normPhone = function (raw) {
    var s = String(raw || '').replace(/[\s\-()]/g, '');
    if (s.indexOf('+20') === 0) s = '0' + s.slice(3);
    else if (s.indexOf('0020') === 0) s = '0' + s.slice(4);
    else if (/^20\d{10}$/.test(s)) s = '0' + s.slice(2);
    return /^01[0125]\d{8}$/.test(s) ? s : null;
  };
  SH.fmtPhone = function (p) {
    p = String(p || '');
    return /^01\d{9}$/.test(p) ? '+20 ' + p.slice(1, 4) + ' ' + p.slice(4, 7) + ' ' + p.slice(7) : p;
  };

  SH.ROLES = ['customer', 'provider', 'admin'];
  SH.SERVER_ROLE = { customer: 'customer', provider: 'technician', admin: 'admin' };
  var DEMO_PHONE = { customer: '01001234567', provider: '01110000000', admin: '01000000000' };
  SH.DEMO_PASSWORD = 'sahelha123';

  function newUi(role) {
    return {
      token: null, me: null,  /* signed-in account (from /api/auth) */
      screen: 'signin', tab: 'home', err: '', flash: null,
      f: {
        phone: DEMO_PHONE[role], password: SH.DEMO_PASSWORD,
        name: '', sPhone: '', sPassword: '',
        area: 'Maadi', trade: 'ac', skills: '', years: 3, fee: 150, areas: ['Maadi']
      },
      bookings: [], alerts: { items: [], unread: 0 }, history: null,
      tech: null,             /* technician: own profile; customer: the profile being viewed */
      jobId: null,            /* booking open on the track / job screen */
      msgs: [], chatText: '',
      req: null,              /* customer: the request being built */
      q: null,                /* technician: quotation being composed */
      queue: [], jobs: [], stats: null, docs: {}, /* admin */
      cc: false               /* customer: "really cancel?" prompt open */
    };
  }
  SH.newUi = newUi;

  SH.reset = function () {
    SH.S = { view: 'customer', progress: {}, photos: {}, apiErr: '', ui: {} };
    SH.ROLES.forEach(function (r) { SH.S.ui[r] = newUi(r); });
    return SH.S;
  };

  SH.U = function (role) { return SH.S.ui[role || SH.S.view]; };
  SH.find = function (arr, fn) { for (var i = 0; i < (arr || []).length; i++) if (fn(arr[i])) return arr[i]; return null; };
  SH.acct = function (role) { return SH.U(role).me; };

  SH.mark = function (k) { SH.S.progress[k] = true; };

  SH.go = function (screen, role) {
    var U = SH.U(role);
    U.screen = screen; U.err = ''; U.flash = null; U.cc = false;
  };
  SH.flash = function (kind, text, role) { SH.U(role).flash = { kind: kind, text: text }; };

  /* Set a value on the current app from a data-in path like "req.descr" or "f.name" */
  SH.inHooks = {};
  SH.setIn = function (path, value) {
    var U = SH.U(), parts = path.split('.'), o = U;
    for (var i = 0; i < parts.length - 1; i++) { o = o[parts[i]]; if (!o) return; }
    o[parts[parts.length - 1]] = value;
    if (SH.inHooks[path]) SH.inHooks[path](value);
  };

  SH.fileHooks = {}; /* <input type=file data-file="key:arg"> → SH.fileHooks[key](arg, jpegDataUrl) */
  SH.act = {};
  SH.screens = { customer: {}, provider: {}, admin: {} };
})((window.SH = window.SH || {}));
