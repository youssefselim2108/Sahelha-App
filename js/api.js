/* Talks to the Sahelha REST API. Each app (customer, technician, admin) sends its own JWT.
   There is no push yet, so SH.sync() polls the data the current screen needs (FR-TRK, FR-NOT). */
(function (SH) {
  var KEY = 'sahelha.tokens';

  SH.api = function (method, path, body, role) {
    var U = SH.U(role), headers = { 'Content-Type': 'application/json' };
    if (U.token) headers.Authorization = 'Bearer ' + U.token;
    return fetch('/api' + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new Error('Cannot reach the Sahelha API. Start it with "npm start" in backend/.'); })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.ok) return data;
          if (res.status === 401 && U.token) { SH.signOutRole(role || SH.S.view); throw new Error('Your session ended. Sign in again.'); }
          throw new Error(data.error || 'Something went wrong (' + res.status + ')');
        });
      });
  };

  /* ---- keep sign-ins across page reloads (this tab only) ---- */
  SH.saveSession = function () {
    var t = {};
    SH.ROLES.forEach(function (r) { if (SH.U(r).token) t[r] = SH.U(r).token; });
    try { sessionStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { /* private mode: sign-in lasts until reload */ }
  };
  SH.signIn = function (role, res) {
    var U = SH.U(role);
    U.token = res.token; U.me = res.user; U.tab = 'home';
    SH.go('home', role);
    SH.saveSession();
    return SH.sync(role);
  };
  SH.signOutRole = function (role) {
    var f = SH.U(role).f;
    SH.S.ui[role] = SH.newUi(role);
    SH.S.ui[role].f.phone = f.phone;
    SH.saveSession();
  };
  SH.restore = function () {
    var t = {};
    try { t = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { t = {}; }
    return Promise.all(SH.ROLES.map(function (r) {
      if (!t[r]) return null;
      SH.U(r).token = t[r];
      return SH.api('GET', '/auth/me', undefined, r).then(function (m) {
        SH.U(r).me = m.user; SH.go('home', r);
        return SH.sync(r);
      }).catch(function () { SH.signOutRole(r); });
    }));
  };

  /* ---- fetch what the current screen shows ---- */
  SH.sync = function (role) {
    role = role || SH.S.view;
    var U = SH.U(role);
    if (!U.token) return Promise.resolve();
    function get(path) { return SH.api('GET', path, undefined, role); }
    var jobs = [get('/notifications').then(function (a) { U.alerts = a; })];

    if (role === 'admin') {
      jobs.push(get('/admin/technicians?pending=1').then(function (q) { U.queue = q; }));
      jobs.push(get('/admin/bookings').then(function (b) { U.jobs = b; }));
      jobs.push(get('/admin/stats').then(function (s) { U.stats = s; }));
    } else {
      jobs.push(get('/bookings/mine').then(function (b) { U.bookings = b; return SH.loadPhotos(role); }));
      if (role === 'provider') jobs.push(get('/technicians/me').then(function (t) { U.tech = t; }));
      if (U.screen === 'history' || U.screen === 'earnings') jobs.push(get('/bookings/history').then(function (h) { U.history = h; }));
      if (U.screen === 'chat' && U.jobId) jobs.push(get('/bookings/' + U.jobId + '/messages').then(function (m) { U.msgs = m; }));
    }
    return Promise.all(jobs);
  };

  /* Before/after photos of the open booking, fetched again only when a new one was added */
  SH.loadPhotos = function (role) {
    var U = SH.U(role), b = SH.find(U.bookings, function (x) { return x._id === U.jobId; });
    if (!b) return null;
    var key = b._id + ':' + b.hasPhoto.before + ':' + b.hasPhoto.after, have = SH.S.photos[b._id];
    if (!(b.hasPhoto.before || b.hasPhoto.after) || (have && have.key === key)) return null;
    return SH.api('GET', '/bookings/' + b._id + '/photos', undefined, role).then(function (p) { p.key = key; SH.S.photos[b._id] = p; });
  };

  /* ---- images: shrink a camera photo, or draw a sample one for the demo ---- */
  function toJpeg(img) {
    var max = 1024, k = Math.min(1, max / Math.max(img.width, img.height));
    var c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  }
  function loadImg(src) {
    return new Promise(function (ok, fail) {
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = function () { fail(new Error('That file is not an image we can read.')); };
      img.src = src;
    });
  }
  SH.readImage = function (file) {
    return new Promise(function (ok, fail) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { fail(new Error('Could not read the file.')); };
      r.readAsDataURL(file);
    }).then(loadImg).then(toJpeg);
  };
  SH.sampleImage = function (kind) {
    var svg = SH.art[kind] ? SH.art[kind]() : SH.art.id(kind);
    svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440" ');
    return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)).then(toJpeg);
  };
})((window.SH = window.SH || {}));
