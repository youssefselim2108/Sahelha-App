/* Admin app: verification queue with the technician's ID photos (FR-VER) and a job monitor (FR-ADM). */
(function (SH) {
  var D = SH.data, J = SH.jobs, esc = SH.esc, A = SH.act, SA = SH.screens.admin;

  function U() { return SH.U('admin'); }
  function tabs(active) {
    return SH.tabbar([
      { id: 'home', label: 'Verify', icon: 'shield', act: 'adTab', arg: 'home' },
      { id: 'jobs', label: 'Jobs', icon: 'briefcase', act: 'adTab', arg: 'jobs' },
      { id: 'account', label: 'Account', icon: 'user', act: 'adTab', arg: 'account' }
    ], active);
  }

  SA.home = function () {
    var u = U(), s = u.stats || {};
    var h = '<div class="body">' + SH.flashHtml() +
      '<div class="stats"><div><b>' + (s.customers == null ? '–' : s.customers) + '</b><small>Customers</small></div><div><b>' + (s.technicians == null ? '–' : s.technicians) + '</b><small>Verified</small></div>' +
      '<div><b>' + (s.pending == null ? '–' : s.pending) + '</b><small>Waiting</small></div></div>' +
      '<h3 class="sec">Verification queue</h3>';
    if (!u.queue.length) {
      h += '<div class="card emptycard"><div class="bigicon sm">' + SH.icon('check', 30) + '</div><b>Nobody is waiting</b><p>New technician accounts appear here until you approve or reject them.</p></div>';
    }
    h += u.queue.map(function (t) {
      var docs = u.docs[t._id];
      return '<article class="card"><div class="tc-top">' + SH.avatar(SH.techCard(t)) + '<div class="tc-id"><h3>' + esc(t.name) + '</h3>' +
        '<p>' + esc(t.trades.map(D.tradeLabel).join(', ')) + ' · ' + t.years + ' years · ' + esc(SH.egp(t.diagnosticFee)) + '</p></div></div>' +
        '<p class="plain">' + esc(SH.fmtPhone(t.user && t.user.phone)) + (t.areas && t.areas.length ? ' · ' + esc(t.areas.join(', ')) : '') + ' · joined ' + esc(SH.ago(t.createdAt)) + '</p>' +
        (!t.hasDocuments ? SH.note('warn', 'No ID photos yet. You can approve once they arrive.', 'id')
          : docs ? '<div class="docpair"><img src="' + esc(docs.front) + '" alt="National ID front of ' + esc(t.name) + '"><img src="' + esc(docs.back) + '" alt="National ID back of ' + esc(t.name) + '"></div>'
          : SH.btn('Show ID photos', 'adDocs', { kind: 'soft', sm: true, arg: t._id })) +
        '<div class="row2">' + SH.btn('Reject', 'adVerify', { kind: 'ghost', sm: true, arg: t._id + ':0' }) +
        SH.btn('Approve', 'adVerify', { sm: true, arg: t._id + ':1', disabled: !t.hasDocuments }) + '</div></article>';
    }).join('') + '</div>';
    return SH.scr('a-home', SH.hdr('Verification') + h + tabs('home'));
  };

  SA.jobs = function () {
    var rows = U().jobs.map(J.view);
    var h = '<div class="body"><p class="lede">' + rows.length + ' booking' + (rows.length === 1 ? '' : 's') + ', newest first.</p>';
    h += rows.length ? '<ul class="hlist">' + rows.map(function (j) {
      return '<li class="hitem"><div class="hrow"><b>' + esc(j.title) + '</b><span class="pillst ' + SH.pill(j.status) + '">' + esc(SH.statusWord(j.status)) + '</span></div>' +
        '<p>' + esc(j.customerName) + ' → ' + esc(j.tech.name) + ' · ' + esc(j.slot.label) + '</p><div class="tags">' +
        (j.quote ? '<span class="tag">Quote v' + j.quote.ver + ' ' + esc(SH.egp(j.quote.total)) + ' · ' + j.quote.status + '</span>' : '') +
        (j.paid ? '<span class="tag okt">' + esc(j.invoiceNo) + '</span>' : '') +
        (j.review ? '<span class="tag">' + j.review.stars + '/5' + (j.review.comment ? ': ' + esc(j.review.comment) : '') + '</span>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<p class="plain">No bookings yet.</p>';
    return SH.scr('a-jobs', SH.hdr('All jobs') + h + '</div>' + tabs('jobs'));
  };

  SA.account = function () {
    var a = SH.acct('admin');
    var h = '<div class="body"><div class="acc-top"><span class="avatar lg" style="background:#2F5FA8">' + esc(SH.initials(a.name)) + '</span><div><h2>' + esc(a.name) + '</h2><p>' + esc(SH.fmtPhone(a.phone)) + '</p></div></div>' +
      '<ul class="rows"><li><span>Account type</span><b>Admin</b></li></ul>' + SH.btn('Sign out', 'signOut', { kind: 'ghost', icon: 'logout' }) + '</div>';
    return SH.scr('a-account', SH.hdr('Account') + h + tabs('account'));
  };

  A.adTab = function (tab) { U().tab = tab; SH.go(tab); return SH.sync('admin'); };
  A.adDocs = function (id) {
    return SH.api('GET', '/admin/technicians/' + id + '/documents', undefined, 'admin').then(function (d) { U().docs[id] = d; });
  };
  A.adVerify = function (arg) {
    var p = String(arg).split(':'), ok = p[1] === '1';
    var t = SH.find(U().queue, function (x) { return x._id === p[0]; });
    return SH.api('PATCH', '/admin/technicians/' + p[0] + '/verify', { verified: ok }, 'admin').then(function () {
      if (ok) SH.mark('a_verify');
      SH.flash(ok ? 'ok' : 'info', (t ? t.name : 'Technician') + (ok ? ' is verified and can now be booked.' : ' was rejected.'), 'admin');
      return SH.sync('admin');
    });
  };
})((window.SH = window.SH || {}));
