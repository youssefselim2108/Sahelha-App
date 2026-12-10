/* Technician app: jobs, request details, job steps with photos, quotation composer, chat,
   earnings and profile. Order follows BR-02: arrive, diagnose, quote, approval, then start. */
(function (SH) {
  var D = SH.data, J = SH.jobs, esc = SH.esc, A = SH.act, SP = SH.screens.provider;

  function U() { return SH.U('provider'); }
  function job() { return J.current('provider'); }

  function tabs(active) {
    return SH.tabbar([
      { id: 'home', label: 'Jobs', icon: 'briefcase', act: 'pTab', arg: 'home' },
      { id: 'earnings', label: 'Earnings', icon: 'wallet', act: 'pTab', arg: 'earnings' },
      { id: 'profile', label: 'Profile', icon: 'user', act: 'pTab', arg: 'profile' }
    ], active);
  }
  function custAvatar(j) { return SH.avatar({ av: '#7B3FE4', initials: SH.initials(j.customerName) }); }

  /* ---------------------------------------------------------------- home */
  SP.home = function () {
    var t = U().tech;
    if (!t) return SH.scr('p-home', SH.hdr('Jobs') + '<div class="body"><p class="lede">Loading…</p></div>' + tabs('home'));
    var list = J.list('provider'), open = list.filter(function (j) { return J.isLive(j) || j.status === 'completed'; });
    var h = '<div class="body">' + SH.flashHtml() +
      '<div class="greet"><div><p class="eyebrow">Technician</p><h2>Hi, ' + esc(SH.first(t.name)) + '</h2></div><span class="vbadge">' + SH.icon('shield', 16) + 'Verified</span></div>' +
      '<div class="stats"><div><b>' + t.completedJobs + '</b><small>Jobs done</small></div><div><b>' + (t.avgRating == null ? '–' : t.avgRating.toFixed(1)) + '</b><small>Rating</small></div>' +
      '<div><b>' + (t.reliability == null ? 'New' : t.reliability) + '</b><small>Reliability</small></div></div>' +
      '<div class="card switch"><div><b>' + (t.online ? 'Available for new jobs' : 'Not taking new jobs') + '</b><small class="hint left">' + (t.online ? 'Customers nearby can find and book you.' : 'You are hidden from matching.') + '</small></div>' +
      SH.btn(t.online ? 'Go offline' : 'Go online', 'toggleOnline', { kind: t.online ? 'ghost' : 'primary', sm: true }) + '</div>' +
      '<h3 class="sec">Your jobs</h3>';
    if (open.length) {
      h += open.map(function (j) {
        return '<button class="pjob" data-act="openPJob" data-arg="' + j.id + '">' + custAvatar(j) +
          '<span class="pj-tx"><span class="pillst ' + SH.pill(j.status) + '">' + esc(SH.statusWord(j.status)) + '</span><b>' + esc(j.title) + '</b><em>' + esc(j.customerName) + (j.area ? ' · ' + esc(j.area) : '') + '</em><em>' + esc(j.slot.label) + '</em></span>' + SH.icon('chevron', 20) + '</button>';
      }).join('');
    } else {
      h += '<div class="card emptycard"><div class="bigicon sm">' + SH.icon('briefcase', 30) + '</div><b>No jobs right now</b><p>New requests show up here as soon as a customer books you. The bell at the top tells you too.</p></div>';
    }
    var ended = list.filter(function (j) { return j.status === 'cancelled' || j.status === 'declined'; }).slice(0, 3);
    if (ended.length) h += '<h3 class="sec">Ended early</h3><ul class="hlist">' + ended.map(function (j) {
      return '<li class="hitem"><div class="hrow"><b>' + esc(j.title) + '</b><span class="pillst bad">' + esc(SH.statusWord(j.status)) + '</span></div><p>' + esc(j.customerName) + ' · ' + esc(j.slot.label) + '</p></li>';
    }).join('') + '</ul>';
    return SH.scr('p-home', SH.hdr('Jobs') + h + '</div>' + tabs('home'));
  };

  /* ------------------------------------------------------------- request */
  SP.request = function () {
    var j = job();
    if (!j) return SP.home();
    if (j.status !== 'requested') return SP.job();
    var h = '<div class="body">' +
      '<div class="card techrow">' + custAvatar(j) + '<div><b>' + esc(j.customerName) + '</b><small>' + esc(j.area || 'Address shared after you accept') + '</small></div></div>' +
      '<dl class="facts"><dt>When</dt><dd>' + esc(j.slot.label) + ' <small>(' + esc(j.slot.sub) + ')</small></dd>' +
      '<dt>Service</dt><dd>' + esc(j.title) + '</dd>' +
      '<dt>Problem, in their words</dt><dd class="quote">“' + esc(j.descr) + '”</dd>' +
      '<dt>Your diagnostic fee</dt><dd>' + esc(SH.egp(j.tech.diag)) + '</dd></dl>' +
      SH.note('info', 'Accepting means you will arrive at the time above.', 'clock') + '</div>';
    return SH.scr('p-request', SH.hdr('New request', 'pTab', 'home') + h +
      SH.foot('<div class="row2">' + SH.btn('Decline', 'declineJob', { kind: 'ghost' }) + SH.btn('Accept job', 'acceptJob') + '</div>'));
  };

  function photoStep(j, kind, text) {
    if (j.photo[kind]) return SH.photoHtml(j, kind);
    return '<div class="phototile">' + SH.icon('camera', 28) + '<b>' + (kind === 'before' ? 'Take before photos' : 'Take after photos') + '</b><small>' + text + '</small>' +
      '<div class="row2"><label class="btn btn-primary btn-sm filebtn"><input type="file" accept="image/*" capture="environment" data-file="photo:' + kind + '" hidden><span>Camera or file</span></label>' +
      SH.btn('Use sample photo (demo)', 'samplePhoto', { kind: 'ghost', sm: true, arg: kind }) + '</div></div>';
  }

  /* ----------------------------------------------------------------- job */
  SP.job = function () {
    var j = job();
    if (!j) return SP.home();
    if (j.status === 'requested') return SP.request();
    var q = j.quote, foot = '';
    var h = '<div class="body">' + SH.flashHtml() +
      '<div class="card techrow">' + custAvatar(j) + '<div><b>' + esc(j.customerName) + '</b><small>' + esc(j.area) + ' · ' + esc(j.slot.label) + '</small></div>' +
      (J.chatOpen(j) ? '<button class="iconbtn solid" data-act="pGo" data-arg="chat" aria-label="Chat">' + SH.icon('chat', 22) + '</button>' : '') + '</div>' +
      '<p class="plain"><b>' + esc(j.title) + '.</b> “' + esc(j.descr) + '”</p>';
    if (j.status !== 'cancelled' && j.status !== 'declined') h += SH.timeline(j);

    if (j.status === 'accepted') {
      h += SH.note('info', 'The customer expects you ' + esc(j.slot.label) + '. Start driving when you leave.', 'clock');
      foot = SH.btn('Start driving', 'pMove', { arg: 'OnTheWay' });
    } else if (j.status === 'enroute') {
      h += SH.note('info', 'The customer can see you are on the way.', 'pin');
      foot = SH.btn('I have arrived', 'pMove', { arg: 'Arrived' });
    } else if (j.status === 'arrived') {
      h += photoStep(j, 'before', 'Required before you send a quotation. Protects you and the customer.');
      if (!q) {
        if (j.photo.before) h += SH.note('info', 'Diagnose the problem, then send a quotation. The customer must approve it before you start.', 'receipt');
        foot = SH.btn('Write quotation', 'openQuote', { disabled: !j.photo.before });
      } else if (q.status === 'pending') {
        h += SH.quoteCard(q) + SH.note('info', 'Waiting for the customer to approve v' + q.ver + '.', 'hourglass');
      } else if (q.status === 'rejected') {
        h += SH.note('warn', 'The customer rejected v' + q.ver + ' (' + esc(SH.egp(q.total)) + '). Talk it through and send a revised quotation.', 'bell');
        foot = SH.btn('Send revised quotation', 'openQuote');
      } else {
        h += SH.quoteCard(q) + SH.note('ok', 'Quotation v' + q.ver + ' approved. You can start the work.', 'check');
        foot = SH.btn('Start service', 'pMove', { arg: 'ServiceStarted' });
      }
    } else if (j.status === 'started') {
      h += SH.photoHtml(j, 'before') + SH.quoteCard(q) + photoStep(j, 'after', 'Required to complete the job.');
      foot = SH.btn('Complete job', 'pMove', { arg: 'Completed', disabled: !j.photo.after });
    } else if (j.status === 'completed') {
      h += SH.photoHtml(j, 'after') + SH.note('info', 'Job complete. Collect ' + esc(SH.egp(j.total)) + ' in cash; the customer confirms it in their app.', 'hourglass');
    } else if (j.status === 'paid') {
      h += SH.note('ok', '<b>Paid ' + esc(SH.egp(j.total)) + ' in cash.</b> Invoice ' + esc(j.invoiceNo) + '. It is now in your Earnings.', 'wallet') +
        (j.review ? SH.reviewList([{ stars: j.review.stars, tags: j.review.tags, comment: j.review.comment, by: SH.first(j.customerName) }]) : '') +
        SH.btn('View earnings', 'pTab', { kind: 'ghost', arg: 'earnings' });
    } else {
      h += SH.note('warn', j.status === 'cancelled' ? 'The customer cancelled this booking.' : 'You declined this request.', 'bell');
    }
    h += '</div>';
    return SH.scr('p-job', SH.hdr('Job', 'pTab', 'home') + h + (foot ? SH.foot(foot) : ''));
  };

  /* --------------------------------------------------------------- quote */
  function qrow(label, key, step, val) {
    return '<div class="qrow"><span>' + label + '</span><div class="stepper sm">' +
      '<button class="sbtn" data-act="qStep" data-arg="' + key + ':-' + step + '" aria-label="Decrease ' + label + '">' + SH.icon('minus', 18) + '</button>' +
      '<output class="sval">' + esc(SH.egp(val)) + '</output>' +
      '<button class="sbtn" data-act="qStep" data-arg="' + key + ':' + step + '" aria-label="Increase ' + label + '">' + SH.icon('plus', 18) + '</button></div></div>';
  }
  SP.quote = function () {
    var j = job(), u = U();
    if (!j || j.status !== 'arrived' || !u.q) return SP.job();
    var q = u.q, diag = j.tech.diag, total = diag + q.parts + q.labor + q.extra, ver = j.quote ? j.quote.ver + 1 : 1;
    var h = '<div class="body"><p class="lede">The customer sees this exact breakdown and must approve it before you start.</p>' +
      '<div class="card qcard"><div class="qrow fixed"><span>Diagnostic fee</span><b>' + esc(SH.egp(diag)) + '</b></div>' +
      qrow('Parts', 'parts', 20, q.parts) + qrow('Labor', 'labor', 20, q.labor) + qrow('Extra work', 'extra', 10, q.extra) +
      '<div class="qline total"><span>Total</span><b>' + esc(SH.egp(total)) + '</b></div></div>' +
      (j.quote && j.quote.status === 'rejected' ? '<p class="plain">The rejected v' + j.quote.ver + ' was ' + esc(SH.egp(j.quote.total)) + '.</p>' : '') +
      '<p class="hint left">Your diagnostic fee comes from your profile. The server works out the total.</p></div>';
    return SH.scr('p-quote', SH.hdr('Quotation v' + ver, 'pGo', 'job') + h + SH.foot(SH.btn('Send to customer', 'sendQuote')));
  };

  SP.chat = function () { return SH.chatScreen('provider'); };

  /* ------------------------------------------------------------ earnings */
  SP.earnings = function () {
    var list = U().history;
    if (!list) return SH.scr('p-earnings', SH.hdr('Earnings') + '<div class="body"><p class="lede">Loading…</p></div>' + tabs('earnings'));
    var rows = list.map(J.view), paid = rows.filter(function (j) { return j.paid; });
    var sum = paid.reduce(function (s, j) { return s + j.total; }, 0);
    var h = '<div class="body"><div class="balance"><small>Total collected</small><b>' + esc(SH.egp(sum)) + '</b><span>from ' + paid.length + ' paid job' + (paid.length === 1 ? '' : 's') + '</span></div>';
    if (!rows.length) {
      h += '<div class="centerbody"><div class="bigicon">' + SH.icon('wallet', 40) + '</div><h2>No completed jobs yet</h2><p class="lede">Completed jobs and their payments appear here.</p></div>';
    } else {
      h += '<ul class="hlist">' + rows.map(function (j) {
        return '<li class="hitem"><div class="hrow"><b>' + esc(j.title) + '</b><span class="' + (j.paid ? 'okt' : '') + '">' + (j.paid ? '+' : '') + esc(SH.egp(j.total)) + '</span></div>' +
          '<p>' + esc(SH.fmtDate(j.completedAt)) + ' · ' + esc(SH.shortName(j.customerName)) + '</p><div class="tags">' +
          (j.paid ? '<span class="tag okt">Paid · ' + esc(j.invoiceNo) + '</span>' : '<span class="tag">Waiting for payment</span>') +
          (j.review ? '<span class="tag">Rated ' + j.review.stars + '/5</span>' : '') + '</div></li>';
      }).join('') + '</ul>';
    }
    return SH.scr('p-earnings', SH.hdr('Earnings') + h + '</div>' + tabs('earnings'));
  };

  /* ------------------------------------------------------------- profile */
  SP.profile = function () {
    var t = U().tech, a = SH.acct('provider');
    if (!t) return SP.home();
    var c = SH.techCard(t);
    var h = '<div class="body"><div class="pf-top">' + SH.avatar(c, 'lg') + '<div><h2>' + esc(t.name) + '</h2><p>' + esc(t.trades.map(D.tradeLabel).join(', ')) + ' · ' + t.years + ' years</p>' +
      '<span class="vbadge">' + SH.icon('shield', 16) + 'Verified identity</span></div></div>' +
      '<div class="stats"><div><b>' + t.completedJobs + '</b><small>Jobs</small></div><div><b>' + (t.avgRating == null ? '–' : t.avgRating.toFixed(1)) + '</b><small>Rating</small></div>' +
      '<div><b>' + (t.reliability == null ? 'New' : t.reliability) + '</b><small>Reliability</small></div></div>' +
      (t.reliability == null ? SH.note('info', 'Your reliability score appears after 5 completed jobs. Until then you are matched with a fair starting score.', 'star') : '') +
      '<ul class="rows"><li><span>Phone</span><b>' + esc(SH.fmtPhone(a.phone)) + '</b></li><li><span>Diagnostic fee</span><b>' + esc(SH.egp(t.diagnosticFee)) + '</b></li><li><span>Service radius</span><b>' + t.radiusKm + ' km</b></li></ul>' +
      (t.areas.length ? '<h3 class="sec">Areas you cover</h3><div class="chips">' + t.areas.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      '<h3 class="sec">Latest reviews</h3>' + SH.reviewList(t.reviews) +
      SH.btn('Sign out', 'signOut', { kind: 'ghost', icon: 'logout' }) + '</div>';
    return SH.scr('p-profile', SH.hdr('Profile') + h + tabs('profile'));
  };

  /* ------------------------------------------------------------- actions */
  A.pGo = function (screen) { SH.go(screen); if (screen === 'chat') return SH.sync('provider'); };
  A.pTab = function (tab) {
    var u = U(); u.tab = tab; u.jobId = null;
    SH.go(tab);
    if (tab === 'earnings') { u.history = null; SH.mark('p_paid'); return SH.sync('provider'); }
  };
  A.openPJob = function (id) {
    J.open(id, 'provider');
    var j = job();
    SH.go(j && j.status === 'requested' ? 'request' : 'job');
    if (j && j.status === 'requested') SH.mark('p_received');
    return SH.sync('provider');
  };
  A.toggleOnline = function () {
    var u = U();
    return SH.api('PATCH', '/technicians/me', { online: !u.tech.online }, 'provider').then(function (t) { u.tech.online = t.online; });
  };
  A.acceptJob = function () {
    var j = job();
    if (!j) return;
    return J.move(j, 'Assigned', 'provider').then(function () { SH.mark('p_accept'); SH.go('job'); SH.flash('ok', 'Job accepted. ' + SH.first(j.customerName) + ' has been told.'); });
  };
  A.declineJob = function () {
    var j = job();
    if (!j) return;
    return J.move(j, 'Declined', 'provider').then(function () { U().jobId = null; SH.go('home'); SH.flash('info', 'Request declined. The customer can pick another technician.'); });
  };
  A.pMove = function (to) {
    var j = job();
    if (!j) return;
    return J.move(j, to, 'provider').then(function () {
      if (to === 'ServiceStarted') SH.mark('p_start');
      if (to === 'Completed') SH.mark('p_complete');
    });
  };

  function addPhoto(kind, image) {
    var j = job();
    if (!j) return;
    return J.photo(j, kind, image).then(function () { if (kind === 'before') SH.mark('p_before'); });
  }
  SH.fileHooks.photo = addPhoto;
  A.samplePhoto = function (kind) { return SH.sampleImage(kind).then(function (img) { return addPhoto(kind, img); }); };

  A.openQuote = function () {
    var j = job();
    if (!j || j.status !== 'arrived') return;
    var q = j.quote;
    U().q = q ? { parts: Math.max(0, J.amount(q, 'Parts') - 20), labor: J.amount(q, 'Labor'), extra: J.amount(q, 'Extra work') } : { parts: 0, labor: 100, extra: 0 };
    SH.go('quote');
  };
  A.qStep = function (arg) {
    var q = U().q, p = String(arg).split(':');
    if (!q || !(p[0] in q)) return;
    q[p[0]] = Math.min(20000, Math.max(0, q[p[0]] + Number(p[1])));
  };
  A.sendQuote = function () {
    var j = job(), u = U();
    if (!j || !u.q) return;
    return J.sendQuote(j, J.items(j.tech.diag, u.q)).then(function () {
      SH.mark('p_quote'); u.q = null; SH.go('job'); SH.flash('ok', 'Quotation sent. The customer has to approve it.');
    });
  };
})((window.SH = window.SH || {}));
