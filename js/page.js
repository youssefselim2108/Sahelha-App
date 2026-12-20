/* The page around the phone: top bar, intro, demo checklist, the phone frame with its
   notification bell (FR-NOT), the shared alerts screen, and the render loop. */
(function (SH) {
  var esc = SH.esc;

  var COPY = {
    customer: {
      h1: 'Fix it at home, with a price you approve first.',
      lead: 'Describe what is broken, compare verified technicians, then follow the visit from booking to payment. Work starts only after you approve the quotation.',
      more: 'This phone and the Technician phone use the same live backend. Book Ahmed Salah here, then switch to Technician view (signed in as Ahmed) to accept the job.',
      done: 'Customer journey finished. Your review is now on the technician\'s profile.'
    },
    provider: {
      h1: 'Take the job, quote it honestly, get paid.',
      lead: 'Receive a request, accept it, drive over and document the work with photos. Send a quotation the customer has to approve, finish the job and see the payment in Earnings.',
      more: 'Requests come from the Customer view. New technician accounts send their ID and wait for the Admin view to approve them.',
      done: 'Technician journey finished. Check the Customer view to see the same job from the other side.'
    },
    admin: {
      h1: 'Only checked technicians reach customers.',
      lead: 'Review each new technician\'s ID photos before they can be matched, and watch every booking as it moves through its statuses.',
      more: 'Create a technician account in Technician view, send the sample ID photos, then approve it here.',
      done: 'Admin checks finished.'
    }
  };
  var CHECK = {
    customer: [
      ['c_auth', 'Sign in, or create a customer account'],
      ['c_ai', 'Describe a problem in Arabic or English and get the AI suggestion'],
      ['c_compare', 'Compare the top three and the reasons, then open a profile'],
      ['c_book', 'Pick a time and confirm the booking'],
      ['c_quote', 'Approve the technician\'s quotation'],
      ['c_pay', 'Check the before and after photos and pay in cash'],
      ['c_rate', 'Rate the technician, then open History']
    ],
    provider: [
      ['p_auth', 'Sign in (Ahmed is 01110000000)'],
      ['p_received', 'Open an incoming request'],
      ['p_accept', 'Accept the job'],
      ['p_before', 'Drive over, arrive and add a before photo'],
      ['p_quote', 'Send a quotation for the customer to approve'],
      ['p_start', 'Start the service once it is approved'],
      ['p_complete', 'Add an after photo and complete the job'],
      ['p_paid', 'See the payment in Earnings']
    ],
    admin: [
      ['a_auth', 'Sign in as the admin'],
      ['a_verify', 'Check a new technician\'s ID and approve them']
    ]
  };
  var ROLE = { customer: 'Customer', provider: 'Technician', admin: 'Admin' };
  var AUTH = { signin: 1, signup: 1 };

  function clock(d) { return ((d.getHours() % 12) || 12) + ':' + SH.pad(d.getMinutes()); }

  /* ---- notifications screen, shared by every app ---- */
  function alertsScreen() {
    var U = SH.U(), list = U.alerts.items;
    var h = '<div class="body">' + (list.length ? list.map(function (n) {
      return '<button class="alert' + (n.read ? '' : ' unread') + '" data-act="openAlert" data-arg="' + esc(n.booking || '') + '">' + SH.icon('bell', 18) +
        '<span><b>' + esc(n.text) + '</b><small>' + esc(SH.ago(n.createdAt)) + '</small></span></button>';
    }).join('') : '<div class="centerbody"><div class="bigicon">' + SH.icon('bell', 40) + '</div><h2>No notifications</h2><p class="lede">Updates about your jobs appear here.</p></div>') + '</div>';
    return SH.scr('alerts', SH.hdr('Notifications', 'closeAlerts') + h);
  }
  ['customer', 'provider', 'admin'].forEach(function (r) { SH.screens[r].alerts = alertsScreen; });

  /* ---- the phone's current screen ---- */
  function screenHtml() {
    var S = SH.S, v = S.view, U = SH.U(), table = SH.screens[v], name = U.screen;
    if (!U.me && !AUTH[name]) { name = 'signin'; U.screen = name; }
    if (U.me && AUTH[name]) { name = 'home'; U.screen = name; }
    if (v === 'provider' && U.tech && !U.tech.verified) name = 'pending';
    if (v === 'provider' && name === 'pending' && U.tech && U.tech.verified) { name = 'home'; U.screen = name; }
    var fn = table[name];
    if (!fn) { name = U.me ? 'home' : 'signin'; U.screen = name; fn = table[name]; }
    try {
      return fn();
    } catch (err) {
      if (window.console) console.error(err);
      return '<section class="scr"><div class="body centerbody"><h2>Something went wrong</h2>' +
        '<p class="lede">This screen hit an unexpected state.</p>' + SH.btn('Back to home', 'goHome') + '</div></section>';
    }
  }

  function pageHtml() {
    var S = SH.S, v = S.view, c = COPY[v], list = CHECK[v], U = SH.U(), acct = SH.acct(v);
    var n = list.filter(function (k) { return S.progress[k[0]]; }).length;

    var top = '<header class="topbar"><div class="brand"><span class="logo" aria-hidden="true">سهّلها</span>' +
      '<div class="brandtx"><b>Sahelha</b><small>Home services, made simple</small></div></div>' +
      '<div class="toggle" role="group" aria-label="Which app to show">' +
      SH.ROLES.map(function (r) {
        var unread = SH.U(r).alerts.unread;
        return '<button class="seg" data-act="setView" data-arg="' + r + '" aria-pressed="' + (v === r) + '">' + ROLE[r] + (unread && r !== v ? ' •' : '') + '</button>';
      }).join('') + '</div>' +
      '<button class="restart" data-act="signOutAll">Sign out all</button></header>';

    var intro = '<section class="intro"><span class="tagchip">Sahelha · live demo</span>' +
      '<h1>' + esc(c.h1) + '</h1><p class="lead">' + esc(c.lead) + '</p><p class="more">' + esc(c.more) + '</p>' +
      '<p class="fine">Every screen reads and writes the Sahelha API and its database. Demo accounts use the password ' + SH.DEMO_PASSWORD + '.</p></section>';

    var check = '<section class="check" aria-labelledby="ckh"><div class="check-h"><h2 id="ckh">Demo checklist</h2><span class="count" aria-live="polite">' + n + ' of ' + list.length + '</span></div>' +
      '<p class="sub">Ticks itself as you use the phone.</p><ol>' +
      list.map(function (k) {
        var on = !!S.progress[k[0]];
        return '<li class="ck' + (on ? ' done' : '') + '"><span class="tick">' + (on ? SH.icon('check', 14) : '') + '</span><span>' + esc(k[1]) + (on ? '<span class="sr"> (done)</span>' : '') + '</span></li>';
      }).join('') + '</ol>' + (n === list.length ? '<p class="alldone">' + esc(c.done) + '</p>' : '') + '</section>';

    var who = acct ? 'Signed in as <b>' + esc(acct.name) + '</b> · ' + ROLE[v] : 'Not signed in · <b>' + ROLE[v] + ' view</b>';
    var bell = acct ? '<button class="sb-bell" data-act="openAlerts" aria-label="Notifications, ' + U.alerts.unread + ' unread">' + SH.icon('bell', 16) +
      (U.alerts.unread ? '<span class="badge">' + U.alerts.unread + '</span>' : '') + '</button>' : '<span class="sb-role">' + ROLE[v] + ' app</span>';
    var err = S.apiErr ? '<p class="err" role="alert">' + esc(S.apiErr) + '</p>' : '';
    var phone = v === 'admin'
      // the admin works in a desktop browser, so show a browser window instead of a phone
      ? '<section class="webcol" aria-label="Admin website preview"><div class="who"><span>' + who + '</span></div>' + err +
        '<div class="browser"><div class="bbar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="url">' + SH.icon('shield', 13) + ' admin.sahelha.app</span>' + (acct ? bell : '') + '</div>' +
        '<div class="app web' + (U.me && ['home', 'jobs', 'account'].indexOf(U.screen) >= 0 ? '' : ' narrow') + '">' + screenHtml() + '</div></div></section>'
      : '<section class="phonecol" aria-label="Phone preview"><div class="who"><span>' + who + '</span></div>' + err +
        '<div class="phone"><div class="phone-in"><div class="sb"><span class="sb-time">' + clock(new Date()) + '</span>' + bell + '</div>' +
        '<div class="app">' + screenHtml() + '</div></div></div></section>';

    return '<div class="page">' + top + '<main class="stage' + (v === 'admin' ? ' web' : '') + '">' + intro + check + phone + '</main>' +
      '<footer class="pagefoot">Sahelha graduation project, ESLSCA University. Technicians, prices and scores are seeded demo data.</footer></div>';
  }

  /* ---- render with DOM diffing so typing, focus and scroll survive ---- */
  var lastSig = null, lastChat = null;
  SH.render = function () {
    var root = document.getElementById('root');
    var next = document.createElement('div');
    next.innerHTML = pageHtml();
    morphdom(root, next, { childrenOnly: true });

    var U = SH.U(), sig = SH.S.view + '|' + U.screen + '|' + (U.me ? U.me.id : '') + '|' + (U.jobId || '');
    var changed = sig !== lastSig;
    lastSig = sig;
    if (changed) {
      var b = root.querySelector('.app .body');
      if (b) b.scrollTop = 0;
    }
    var cb = root.querySelector('.chatbody');
    if (cb) {
      var count = cb.getAttribute('data-chat');
      if (changed || count !== lastChat) cb.scrollTop = cb.scrollHeight;
      lastChat = count;
    } else {
      lastChat = null;
    }
  };

  SH.tickClock = function () {
    var el = document.querySelector('.sb-time');
    if (el) el.textContent = clock(new Date());
  };

  /* ---- page-level actions ---- */
  var A = SH.act;
  A.setView = function (role) { if (SH.ROLES.indexOf(role) >= 0) { SH.S.view = role; return SH.sync(role); } };
  A.signOutAll = function () { SH.ROLES.forEach(SH.signOutRole); SH.S.progress = {}; };
  A.goHome = function () { var U = SH.U(); U.jobId = null; U.tab = 'home'; SH.go('home'); };

  A.openAlerts = function () {
    var U = SH.U();
    U.back = U.screen; SH.go('alerts');
    if (!U.alerts.unread) return;
    return SH.api('POST', '/notifications/read', {}).then(function () { return SH.sync(); });
  };
  A.closeAlerts = function () { var U = SH.U(); SH.go(U.back && U.back !== 'alerts' ? U.back : 'home'); };
  A.openAlert = function (bookingId) {
    var v = SH.S.view;
    if (!bookingId || v === 'admin') return A.closeAlerts();
    return (v === 'customer' ? A.openJob : A.openPJob)(bookingId);
  };
})((window.SH = window.SH || {}));
