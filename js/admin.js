/* Admin website (desktop, not a phone app): verification queue with the technician's ID photos (FR-VER) and a job monitor (FR-ADM). */
(function (SH) {
  var D = SH.data, J = SH.jobs, esc = SH.esc, A = SH.act, SA = SH.screens.admin;

  function U() { return SH.U('admin'); }

  // The admin uses a desktop website, not the phone app: sidebar navigation + a wide content area.
  var NAV = [['home', 'Verification', 'shield'], ['jobs', 'All jobs', 'briefcase'], ['account', 'Account', 'user']];
  function shell(active, title, sub, body) {
    var a = SH.acct('admin') || {};
    var nav = NAV.map(function (n) {
      return '<button class="wnav' + (n[0] === active ? ' on' : '') + '" data-act="adTab" data-arg="' + n[0] + '"' + (n[0] === active ? ' aria-current="page"' : '') + '>' +
        SH.icon(n[2], 18) + '<span>' + n[1] + '</span>' + (n[0] === 'home' && U().stats && U().stats.pending ? '<em>' + U().stats.pending + '</em>' : '') + '</button>';
    }).join('');
    return SH.scr('a-' + active, '<div class="wshell"><aside class="wside"><div class="wbrand"><span class="logo" aria-hidden="true">سهّلها</span><div><b>Sahelha</b><small>Admin dashboard</small></div></div>' +
      '<nav aria-label="Admin sections">' + nav + '</nav>' +
      '<div class="wme"><span class="avatar" style="background:#2F5FA8">' + esc(SH.initials(a.name || 'Admin')) + '</span><div><b>' + esc(a.name || 'Admin') + '</b><small>Administrator</small></div></div></aside>' +
      '<div class="wmain"><header class="whead"><h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p></header>' +
      '<div class="body wbody">' + SH.flashHtml() + body + '</div></div></div>');
  }

  SA.home = function () {
    var u = U(), s = u.stats || {};
    var n = function (v) { return v == null ? '–' : v; };
    var h = '<div class="wstats"><div><small>Customers</small><b>' + n(s.customers) + '</b></div><div><small>Verified technicians</small><b>' + n(s.technicians) + '</b></div>' +
      '<div class="' + (s.pending ? 'warn' : '') + '"><small>Waiting for verification</small><b>' + n(s.pending) + '</b></div></div>' +
      '<h2 class="wsec">Verification queue</h2>';
    if (!u.queue.length) {
      h += '<div class="card emptycard"><div class="bigicon sm">' + SH.icon('check', 30) + '</div><b>Nobody is waiting</b><p>New technician accounts appear here until you approve or reject them.</p></div>';
    }
    h += u.queue.map(function (t) {
      var docs = u.docs[t._id];
      return '<article class="card wtech"><div class="wtech-who">' + SH.avatar(SH.techCard(t)) + '<div><h3>' + esc(t.name) + '</h3>' +
        '<p>' + esc(t.trades.map(D.tradeLabel).join(', ')) + ' · ' + t.years + ' years · fee ' + esc(SH.egp(t.diagnosticFee)) + '</p>' +
        '<p class="plain">' + esc(SH.fmtPhone(t.user && t.user.phone)) + (t.areas && t.areas.length ? ' · ' + esc(t.areas.join(', ')) : '') + ' · joined ' + esc(SH.ago(t.createdAt)) + '</p></div></div>' +
        '<div class="wtech-docs">' + (!t.hasDocuments ? SH.note('warn', 'No ID photos yet. You can approve once they arrive.', 'id')
          : docs ? '<div class="docpair"><figure><img src="' + esc(docs.front) + '" alt="National ID front of ' + esc(t.name) + '"><figcaption>ID front</figcaption></figure>' +
            '<figure><img src="' + esc(docs.back) + '" alt="National ID back of ' + esc(t.name) + '"><figcaption>ID back</figcaption></figure></div>'
          : SH.btn('Show ID photos', 'adDocs', { kind: 'soft', sm: true, arg: t._id })) + '</div>' +
        '<div class="wtech-act">' + SH.btn('Approve', 'adVerify', { sm: true, arg: t._id + ':1', disabled: !t.hasDocuments }) +
        SH.btn('Reject', 'adVerify', { kind: 'ghost', sm: true, arg: t._id + ':0' }) + '</div></article>';
    }).join('');
    return shell('home', 'Verification', 'Check each new technician\'s ID before customers can book them.', h);
  };

  SA.jobs = function () {
    var rows = U().jobs.map(J.view);
    var h = rows.length ? '<div class="card wtable-wrap"><table class="wtable"><thead><tr><th>Service</th><th>Customer</th><th>Technician</th><th>When</th><th>Status</th><th>Quote</th><th>Invoice</th><th>Review</th></tr></thead><tbody>' +
      rows.map(function (j) {
        return '<tr><td><b>' + esc(j.title) + '</b></td><td>' + esc(j.customerName) + '</td><td>' + esc(j.tech.name) + '</td><td>' + esc(j.slot.label) + '</td>' +
          '<td><span class="pillst ' + SH.pill(j.status) + '">' + esc(SH.statusWord(j.status)) + '</span></td>' +
          '<td>' + (j.quote ? 'v' + j.quote.ver + ' · ' + esc(SH.egp(j.quote.total)) + ' · ' + esc(j.quote.status) : '–') + '</td>' +
          '<td>' + (j.paid ? esc(j.invoiceNo) : '–') + '</td><td>' + (j.review ? j.review.stars + '/5' : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="card emptycard"><b>No bookings yet</b><p>Bookings show up here as soon as a customer books.</p></div>';
    return shell('jobs', 'All jobs', rows.length + ' booking' + (rows.length === 1 ? '' : 's') + ', newest first.', h);
  };

  SA.account = function () {
    var a = SH.acct('admin');
    var h = '<div class="card wacct"><div class="acc-top"><span class="avatar lg" style="background:#2F5FA8">' + esc(SH.initials(a.name)) + '</span><div><h2>' + esc(a.name) + '</h2><p>' + esc(SH.fmtPhone(a.phone)) + '</p></div></div>' +
      '<ul class="rows"><li><span>Account type</span><b>Admin</b></li></ul>' + SH.btn('Sign out', 'signOut', { kind: 'ghost', icon: 'logout' }) + '</div>';
    return shell('account', 'Account', 'Your admin account.', h);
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
