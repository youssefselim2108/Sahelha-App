/* Sign in, create account, and the technician's verification screen (FR-AUTH, FR-VER).
   The same screens serve every app; SH.S.view says which phone is showing. */
(function (SH) {
  var D = SH.data, esc = SH.esc;

  function role() { return SH.S.view; }
  var TITLE = { customer: 'Customer sign-in', provider: 'Technician sign-in', admin: 'Admin sign-in' };
  var TAG = { customer: 'Home services, made simple', provider: 'Sahelha for service providers', admin: 'Sahelha operations' };
  function logo() { return '<div class="mark" aria-hidden="true">سهّلها</div>'; }
  function errHtml() { var U = SH.U(); return U.err ? '<p class="err" role="alert">' + esc(U.err) + '</p>' : ''; }

  /* ---------------- screens ---------------- */
  function signin() {
    var U = SH.U(), r = role();
    return SH.scr('signin',
      '<div class="body authbody">' +
        '<div class="brandblock">' + logo() + '<h1 class="wordmark">Sahelha</h1>' +
        '<p class="tagline">' + TAG[r] + '</p><span class="rolechip">' + TITLE[r] + '</span></div>' +
        SH.input('fPhone', 'Mobile number', 'f.phone', U.f.phone, { type: 'tel', mode: 'tel', max: 16, enter: 'signIn' }) +
        SH.input('fPass', 'Password', 'f.password', U.f.password, { type: 'password', max: 64, enter: 'signIn' }) +
        errHtml() + SH.btn('Sign in', 'signIn') +
        (r === 'admin' ? '' : SH.btn('Create account', 'aGo', { kind: 'ghost', arg: 'signup' })) +
        '<p class="hint">Demo accounts use the password ' + SH.DEMO_PASSWORD + '. ' +
        (r === 'provider' ? 'Technicians 01110000000 to 01110000005 are Ahmed, Mostafa, Karim, Youssef (AC), Hany (plumbing) and Sameh (electrical).' : 'The demo number is filled in.') + '</p>' +
      '</div>');
  }

  function areaChips(multi) {
    var U = SH.U();
    return '<div class="chips">' + D.AREAS.map(function (a) {
      var on = multi ? U.f.areas.indexOf(a) >= 0 : U.f.area === a;
      return SH.chip(a, multi ? 'toggleArea' : 'setArea', a, on);
    }).join('') + '</div>';
  }
  function stepper(label, key, unit, step) {
    var v = SH.U().f[key];
    return '<div class="field"><span class="lbl">' + label + '</span><div class="stepper">' +
      '<button class="sbtn" data-act="fStep" data-arg="' + key + ':-' + step + '" aria-label="Less">' + SH.icon('minus', 20) + '</button>' +
      '<output class="sval">' + esc(unit(v)) + '</output>' +
      '<button class="sbtn" data-act="fStep" data-arg="' + key + ':' + step + '" aria-label="More">' + SH.icon('plus', 20) + '</button></div></div>';
  }

  function signup() {
    var U = SH.U(), c = role() === 'customer', f = U.f;
    var h = '<div class="body">' +
      '<p class="lede">' + (c ? 'Book trusted technicians and keep a record of every visit.' : 'Tell us about your work. An admin checks your ID before you can take jobs.') + '</p>' +
      SH.input('fName', 'Full name', 'f.name', f.name, { max: 60, ph: c ? 'Nour Hassan' : 'Ahmed Salah' }) +
      SH.input('fSPhone', 'Mobile number', 'f.sPhone', f.sPhone, { type: 'tel', mode: 'tel', max: 16, ph: '010 0123 4567' }) +
      SH.input('fSPass', 'Password (8 characters or more)', 'f.sPassword', f.sPassword, { type: 'password', max: 64 });
    if (c) {
      h += '<div class="field"><span class="lbl">Your area</span>' + areaChips(false) + '</div>';
    } else {
      h += '<div class="field"><span class="lbl">Your trade</span><div class="chips">' + D.TRADES.map(function (t) {
        return SH.chip(t.label, 'setTrade', t.id, f.trade === t.id);
      }).join('') + '</div></div>' +
      SH.input('fSkills', 'What are you best at? (separate with commas)', 'f.skills', f.skills, { max: 300, ph: 'AC leak repair, gas refill' }) +
      stepper('Years of experience', 'years', function (v) { return v + (v === 1 ? ' year' : ' years'); }, 1) +
      stepper('Diagnostic fee per visit', 'fee', SH.egp, 10) +
      '<div class="field"><span class="lbl">Areas you cover (the first is your base)</span>' + areaChips(true) + '</div>';
    }
    h += errHtml() + '</div>';
    return SH.scr('signup', SH.hdr('Create account', 'aGo', 'signin') + h + SH.foot(SH.btn(c ? 'Create account' : 'Create account and continue', 'register')));
  }

  function idTile(side) {
    var have = SH.U().f['id' + side];
    return '<div class="idtile' + (have ? ' on' : '') + '"><span class="idic">' + SH.icon(have ? 'check' : 'id', 22) + '</span>' +
      '<span class="idtx"><b>National ID, ' + side + '</b><small>' + (have ? 'Ready to send' : 'Take a photo or choose a file') + '</small></span>' +
      '<label class="btn btn-soft btn-sm filebtn"><input type="file" accept="image/*" capture="environment" data-file="id:' + side + '" hidden><span>' + (have ? 'Change' : 'Add') + '</span></label></div>';
  }

  function pending() {
    var U = SH.U(), t = U.tech, f = U.f;
    if (!t) return SH.scr('pending', '<div class="body centerbody"><p class="lede">Loading your profile…</p></div>');
    function row(done, text) {
      return '<li class="' + (done ? 'done' : 'wait') + '"><span class="dot">' + SH.icon(done ? 'check' : 'hourglass', 16) + '</span><span>' + esc(text) + '</span></li>';
    }
    var h = '<div class="body">' +
      '<div class="centerbody"><div class="bigicon">' + SH.icon(t.hasDocuments ? 'hourglass' : 'id', 40) + '</div>' +
      '<h2>' + (t.hasDocuments ? 'We are checking your ID' : 'Add your national ID') + '</h2>' +
      '<p class="lede">Thanks, ' + esc(SH.first(t.name)) + '. Customers can book you once an admin has checked your identity.</p></div>' +
      '<ul class="steps">' + row(true, 'Account created') + row(t.hasDocuments, 'National ID sent') + row(false, 'Admin review') + '</ul>';
    if (t.rejected) {
      h += SH.note('warn', '<b>Your application was not approved.</b> Contact Sahelha support to find out why.', 'bell');
    } else if (!t.hasDocuments) {
      h += idTile('front') + idTile('back') +
        SH.btn('Use sample ID photos (demo)', 'sampleIds', { kind: 'ghost', sm: true }) + errHtml() +
        SH.btn('Send for review', 'sendIds', { disabled: !(f.idfront && f.idback) });
    } else {
      h += SH.note('info', 'An admin reviews new technicians from the Admin view. This page updates on its own.', 'shield');
    }
    h += SH.btn('Sign out', 'signOut', { kind: 'ghost' }) + '</div>';
    return SH.scr('pending', SH.hdr('Verification') + h);
  }

  SH.screens.customer.signin = SH.screens.provider.signin = SH.screens.admin.signin = signin;
  SH.screens.customer.signup = SH.screens.provider.signup = signup;
  SH.screens.provider.pending = pending;

  /* ---------------- actions ---------------- */
  var A = SH.act;

  A.aGo = function (screen) { SH.go(screen); };

  A.signIn = function () {
    var U = SH.U(), r = role(), phone = SH.normPhone(U.f.phone);
    if (!phone) { U.err = 'Enter a valid Egyptian mobile number, like 0100 123 4567.'; return; }
    return SH.api('POST', '/auth/login', { phone: phone, password: U.f.password }, r).then(function (res) {
      if (res.user.role !== SH.SERVER_ROLE[r]) throw new Error('This number belongs to a ' + res.user.role + ' account. Use the ' + res.user.role + ' view.');
      SH.mark(r === 'customer' ? 'c_auth' : r === 'provider' ? 'p_auth' : 'a_auth');
      return SH.signIn(r, res);
    });
  };

  A.register = function () {
    var U = SH.U(), r = role(), f = U.f;
    var name = f.name.trim(), phone = SH.normPhone(f.sPhone);
    if (name.length < 2) { U.err = 'Enter your full name.'; return; }
    if (!phone) { U.err = 'Enter a valid Egyptian mobile number, like 0100 123 4567.'; return; }
    if (f.sPassword.length < 8) { U.err = 'Use a password of at least 8 characters.'; return; }
    var body = { name: name, phone: phone, password: f.sPassword, role: SH.SERVER_ROLE[r] };
    if (r === 'customer') body.area = f.area;
    else {
      if (!f.areas.length) { U.err = 'Choose at least one area you cover.'; return; }
      var skills = f.skills.split(/[,،]/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!skills.length) { U.err = 'Add at least one skill, so customers with that problem find you.'; return; }
      var base = D.AREA_POINTS[f.areas[0]];
      body.technician = { trades: [f.trade], skills: skills.slice(0, 20), years: f.years, areas: f.areas.slice(), lat: base.lat, lng: base.lng, radiusKm: 20, diagnosticFee: f.fee };
    }
    return SH.api('POST', '/auth/register', body, r).then(function (res) {
      SH.mark(r === 'customer' ? 'c_auth' : 'p_auth');
      f.name = ''; f.sPhone = ''; f.sPassword = ''; f.phone = phone;
      return SH.signIn(r, res).then(function () {
        if (r === 'customer') SH.flash('ok', 'Welcome to Sahelha, ' + SH.first(name) + '.');
      });
    });
  };

  A.sampleIds = function () {
    var f = SH.U('provider').f;
    return Promise.all([SH.sampleImage('front'), SH.sampleImage('back')]).then(function (x) { f.idfront = x[0]; f.idback = x[1]; });
  };
  SH.fileHooks['id'] = function (side, dataUrl) { SH.U('provider').f['id' + side] = dataUrl; };
  A.sendIds = function () {
    var f = SH.U('provider').f;
    if (!f.idfront || !f.idback) return;
    return SH.api('POST', '/technicians/me/documents', { front: f.idfront, back: f.idback }, 'provider').then(function (t) {
      SH.U('provider').tech = t; f.idfront = f.idback = null;
    });
  };

  A.signOut = function () { SH.signOutRole(role()); };

  A.setArea = function (a) { SH.U().f.area = a; };
  A.toggleArea = function (a) {
    var list = SH.U().f.areas, i = list.indexOf(a);
    if (i >= 0) list.splice(i, 1); else list.push(a);
  };
  A.setTrade = function (t) { SH.U().f.trade = t; };
  A.fStep = function (arg) {
    var f = SH.U().f, p = String(arg).split(':'), lim = { years: [0, 40], fee: [50, 1000] }[p[0]];
    if (lim) f[p[0]] = Math.min(lim[1], Math.max(lim[0], f[p[0]] + Number(p[1])));
  };
})((window.SH = window.SH || {}));
