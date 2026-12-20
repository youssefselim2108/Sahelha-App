/* Customer app: home, request with AI category, ranked technicians, profile, booking, tracking,
   reschedule, chat, quotation approval, cash payment, receipt, review and history. All data from the API. */
(function (SH) {
  var D = SH.data, J = SH.jobs, esc = SH.esc, A = SH.act, SC = SH.screens.customer;

  function U() { return SH.U('customer'); }
  function me() { return SH.acct('customer'); }
  function job() { return J.current('customer'); }
  function api(m, p, b) { return SH.api(m, p, b, 'customer'); }

  function tabs(active) {
    return SH.tabbar([
      { id: 'home', label: 'Home', icon: 'home', act: 'cTab', arg: 'home' },
      { id: 'bookings', label: 'Bookings', icon: 'calendar', act: 'cTab', arg: 'bookings' },
      { id: 'history', label: 'History', icon: 'history', act: 'cTab', arg: 'history' },
      { id: 'account', label: 'Account', icon: 'user', act: 'cTab', arg: 'account' }
    ], active);
  }

  function shortStatus(j) {
    var f = j.tech.first;
    return ({
      requested: 'Waiting for ' + f + ' to accept', accepted: f + ' accepted your job', enroute: f + ' is on the way',
      arrived: f + ' has arrived', started: 'Service in progress', completed: 'Job completed. Review and pay',
      paid: 'Completed and paid', declined: f + " can't take this job", cancelled: 'Cancelled'
    })[j.status] || '';
  }

  /* ---------------------------------------------------------------- home */
  SC.home = function () {
    var a = me(), j = job();
    var h = '<div class="body">' + SH.flashHtml() +
      '<div class="greet"><div><p class="eyebrow">Welcome back</p><h2>Hi, ' + esc(SH.first(a.name)) + '</h2></div>' +
      '<span class="areapill">' + SH.icon('pin', 16) + esc(a.area || 'Maadi') + '</span></div>';
    if (j) {
      h += '<button class="jobcard" data-act="openJob" data-arg="' + j.id + '"><span class="jc-ic">' + SH.icon('calendar', 24) + '</span>' +
        '<span class="jc-tx"><small>Active booking</small><b>' + esc(shortStatus(j)) + '</b><em>' + esc(j.tech.name) + ' · ' + esc(j.slot.label) + '</em></span>' +
        SH.icon('chevron', 20) + '</button>';
    }
    h += '<button class="ask" data-act="startCat" data-arg="ac"><span class="ask-ic">' + SH.icon('sparkle', 24) + '</span>' +
      '<span class="ask-tx"><b>What needs fixing?</b><small>Describe the problem and we suggest the service</small></span>' + SH.icon('chevron', 20) + '</button>' +
      '<h3 class="sec">Services</h3><div class="cats">' + D.TRADES.map(function (t) {
        return '<button class="cat" data-act="startCat" data-arg="' + t.id + '"><span class="cat-ic">' + SH.icon(t.icon, 24) + '</span><span>' + esc(t.short) + '</span></button>';
      }).join('') + '</div>' +
      '<ul class="trust"><li>' + SH.icon('shield', 20) + '<span>Every technician is ID-checked</span></li>' +
      '<li>' + SH.icon('receipt', 20) + '<span>You approve every price before work</span></li>' +
      '<li>' + SH.icon('card', 20) + '<span>You pay in cash only after the job is done</span></li></ul></div>';
    return SH.scr('home', h + tabs('home'));
  };

  /* ------------------------------------------------------------- request */
  // Urgency and budget: asked on the request, and adjustable on the results to see the ranking change
  function needs() {
    var r = U().req;
    return '<div class="field"><span class="lbl">When do you need it?</span><div class="chips">' +
      SH.chip('Any day this week', 'setUrgency', 'standard', r.urgency === 'standard') + SH.chip('Today, it is urgent', 'setUrgency', 'urgent', r.urgency === 'urgent') + '</div></div>' +
      '<div class="field"><span class="lbl">Budget for the diagnostic visit (EGP)</span><div class="chips">' + D.BUDGETS.map(function (b) {
        return SH.chip(b ? String(b) : 'No limit', 'setBudget', b, r.budget === b);
      }).join('') + '</div></div>';
  }
  SC.request = function () {
    var r = U().req;
    var h = '<div class="body">' +
      '<div class="field"><span class="lbl">Service</span><div class="chips">' + D.TRADES.map(function (t) {
        return SH.chip(t.short, 'setCat', t.id, r.cat === t.id);
      }).join('') + '</div></div>' +
      '<div class="field"><label for="descr">What is wrong?</label>' +
      '<textarea id="descr" dir="auto" class="input area" rows="4" maxlength="1000" data-in="req.descr" data-live="1" placeholder="Describe the problem in your own words, in Arabic or English">' + esc(r.descr) + '</textarea></div>' +
      '<div class="chips">' + (D.PROBLEMS[r.cat] || []).map(function (p, i) { return SH.chip(p.replace(/\.$/, ''), 'setProb', i, r.descr === p); }).join('') + '</div>';
    if (r.ai && r.ai.category) {
      var same = r.ai.category === r.cat;
      h += '<div class="ai"><div class="ai-h">' + SH.icon('sparkle', 20) + '<b>AI suggestion</b></div>' +
        '<p class="plain">This sounds like <b>' + esc(D.tradeLabel(r.ai.category)) + '</b>.</p>' +
        (same ? SH.note('ok', 'Category set. You can still change it above.', 'check') : SH.btn('Use ' + D.tradeLabel(r.ai.category), 'setCat', { kind: 'soft', sm: true, arg: r.ai.category })) + '</div>';
    } else if (r.ai) {
      h += r.ai.options && r.ai.options.length
        ? '<div class="ai"><div class="ai-h">' + SH.icon('sparkle', 20) + '<b>Which one is it?</b></div><p class="plain">The description could fit more than one service. Choose one, or add a few more words.</p>' +
          '<div class="chips">' + r.ai.options.map(function (c) { return SH.chip(D.tradeLabel(c), 'setCat', c, r.cat === c); }).join('') + '</div></div>'
        : SH.note('info', (r.ai.available ? 'The AI could not tell the service from this description.' : 'AI suggestions are not available right now.') + ' Choose the service above yourself.', 'sparkle');
    } else {
      h += SH.btn('Suggest the service from my description', 'runAI', { kind: 'soft', icon: 'sparkle' });
    }
    h += needs() + (r.err ? '<p class="err" role="alert">' + esc(r.err) + '</p>' : '') + '</div>';
    return SH.scr('request', SH.hdr('New request', 'cTab', 'home') + h + SH.foot(SH.btn('Find technicians', 'findTechs')));
  };

  /* --------------------------------------------------------------- match */
  var SORTS = [['best', 'Top 3'], ['nearest', 'Closest'], ['rating', 'Top rated'], ['cheapest', 'Lowest price']];
  SC.match = function () {
    var r = U().req, rows = r.cands || [];
    var best = r.sort === 'best';
    var h = '<div class="body"><p class="lede">' + (best && rows.length > 1 ? 'Top ' : '') + rows.length + ' verified ' + esc(D.tradeLabel(r.cat).toLowerCase()) + ' technician' + (rows.length === 1 ? '' : 's') + ' near ' + esc(me().area || 'Maadi') + '</p>' +
      '<div class="chips grid4">' + SORTS.map(function (s) { return SH.chip(s[1], 'setSort', s[0], r.sort === s[0]); }).join('') + '</div>' +
      (best ? '<div class="how"><button class="tunebtn" data-act="tune" aria-expanded="' + !!r.tune + '">' + (r.urgency === 'urgent' ? 'Urgent, today' : 'Any day this week') + ' · ' + (r.budget ? 'up to ' + esc(SH.egp(r.budget)) : 'no budget limit') + '<span>' + (r.tune ? 'Close' : 'Change') + '</span></button>' + (r.tune ? needs() : '') + '</div>' : '') +
      (best && r.method === 'fixed' ? SH.note('info', 'Smart matching is not available right now. This is the standard ranking.', 'sparkle') : '');
    if (!rows.length) {
      h += '<div class="card emptycard"><div class="bigicon sm">' + SH.icon('search', 30) + '</div><b>No technician found</b><p>' + esc(r.msg || 'Try another service or area.') + '</p></div>';
    }
    h += '<div class="tlist">' + rows.map(function (c, i) {
      var t = SH.techCard(c), top = i === 0 && best;
      return '<article class="tcard' + (top ? ' top' : '') + '">' +
        '<div class="tc-top">' + SH.avatar(t) + '<div class="tc-id"><h3>' + esc(c.name) + ' <span class="vb" title="Verified">' + SH.icon('shield', 16) + '</span></h3>' +
        '<p>' + (c.avgRating == null ? '<span class="tag new">New</span> ' : SH.icon('star', 14, 'staric') + ' <b>' + c.avgRating.toFixed(1) + '</b> (' + c.completedJobs + ' jobs) · ') + c.distanceKm.toFixed(1) + ' km away</p></div>' +
        '<div class="mpct"><strong>' + c.matchScore + '</strong>/100 match</div></div>' +
        '<div class="tc-meta">' + (top ? '<span class="tag best">Best match</span>' : '') +
        (c.reliability == null ? '<span class="tag new">New</span>' : '<span class="tag">Reliability ' + c.reliability + '</span>') +
        '<span class="tag">Diagnostic ' + esc(SH.egp(c.diagnosticFee)) + '</span><span class="tag">' + D.availability(c.availableInDays) + '</span></div>' +
        '<p class="plain">' + esc((c.skills || []).join(', ')) + '</p>' +
        (c.reasons ? '<ul class="plainlist why">' + c.reasons.map(function (x) { return '<li>' + SH.icon('check', 16) + esc(x) + '</li>'; }).join('') +
          c.warnings.map(function (x) { return '<li class="warn">' + SH.icon('bell', 16) + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        SH.btn('View profile', 'viewTech', { kind: 'soft', sm: true, arg: c.id }) + '</article>';
    }).join('') + '</div>' + (best && rows.length ? '<p class="hint">The match score compares technicians for this request. It is not a promise about the repair.</p>' : '') + '</div>';
    return SH.scr('match', SH.hdr('Technicians nearby', 'cGo', 'request') + h + '</div>');
  };

  /* ------------------------------------------------------------- profile */
  var WEIGHTS = [['On-time arrival', 30], ['Few cancellations', 20], ['Customer rating', 20], ['Jobs completed', 15], ['Repeat customers', 15]]; // SRS FR-REL-02
  SC.profile = function () {
    var p = U().tech;
    if (!p) return SH.scr('profile', SH.hdr('Technician profile', 'cGo', 'match') + '<div class="body"><p class="lede">Loading…</p></div>');
    var t = SH.techCard(p), rel = p.reliability, circ = 213.6, inp = p.reliabilityInputs;
    var dash = rel == null ? '0 ' + circ : (rel / 100 * circ).toFixed(1) + ' ' + circ;
    var h = '<div class="body">' +
      '<div class="pf-top">' + SH.avatar(t, 'lg') + '<div><h2>' + esc(p.name) + '</h2><p>' + esc(p.trades.map(D.tradeLabel).join(', ')) + ' · ' + p.years + ' years</p>' +
      '<span class="vbadge">' + SH.icon('shield', 16) + 'Verified identity</span></div></div>' +
      '<div class="relcard"><div class="ring"><svg viewBox="0 0 80 80" width="86" height="86" aria-hidden="true"><circle cx="40" cy="40" r="34" fill="none" stroke="#E1E7EE" stroke-width="7"/>' +
      '<circle cx="40" cy="40" r="34" fill="none" stroke="#35746E" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + dash + '" transform="rotate(-90 40 40)"/></svg>' +
      '<div class="rnum">' + (rel == null ? '<b>New</b>' : '<b>' + rel + '</b><small>/100</small>') + '</div></div>' +
      '<div class="rtx"><h3>Reliability score</h3><p>' + (rel == null ? 'Shown after 5 completed jobs. New technicians get a fair starting position in matching.' : 'Built from real jobs: punctual, well rated, rarely cancels, and customers come back.') + '</p></div></div>' +
      '<div class="stats"><div><b>' + p.completedJobs + '</b><small>Jobs</small></div><div><b>' + (p.avgRating == null ? '–' : p.avgRating.toFixed(1)) + '</b><small>Rating</small></div>' +
      '<div><b>' + (p.completedJobs ? Math.round(inp.onTime) + '%' : '–') + '</b><small>On time</small></div><div><b>' + (p.completedJobs < 5 ? '–' : Math.round(inp.repeatCustomers) + '%') + '</b><small>Repeat</small></div></div>' +
      '<h3 class="sec">Diagnostic fee</h3><p class="plain">' + esc(SH.egp(p.diagnosticFee)) + ' for the visit and diagnosis. Repairs are quoted separately and need your approval.</p>' +
      (p.skills.length ? '<h3 class="sec">Skills</h3><div class="chips">' + p.skills.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      '<h3 class="sec">Availability</h3><p class="plain">' + D.availability(p.availableInDays) + '</p>' +
      (p.areas.length ? '<h3 class="sec">Areas</h3><div class="chips">' + p.areas.map(function (a) { return '<span class="tag">' + esc(a) + '</span>'; }).join('') + '</div>' : '') +
      '<h3 class="sec">Recent reviews</h3>' + SH.reviewList(p.reviews) +
      '<details class="how"><summary>How the score is calculated</summary><ul class="plainlist">' + WEIGHTS.map(function (w) { return '<li><span>' + w[0] + '</span><b>' + w[1] + '%</b></li>'; }).join('') + '</ul></details>' +
      '</div>';
    return SH.scr('profile', SH.hdr('Technician profile', 'cGo', 'match') + h + SH.foot(SH.btn('Book ' + t.first, 'cGo', { arg: 'book' })));
  };

  /* ---------------------------------------------------------------- book */
  function slotPicker(sel, act, firstDay) {
    return '<div class="slots" role="radiogroup" aria-label="Appointment time">' + D.slotsFor(new Date(), firstDay).map(function (s, i) {
      var on = sel === i;
      return '<button class="slot' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="' + act + '" data-arg="' + i + '"><b>' + esc(s.label) + '</b><small>' + esc(s.sub) + '</small></button>';
    }).join('') + '</div>';
  }
  SC.book = function () {
    var r = U().req, p = U().tech, t = SH.techCard(p);
    var h = '<div class="body">' +
      '<div class="card techrow">' + SH.avatar(t) + '<div><b>' + esc(p.name) + '</b><small>' + esc(D.tradeLabel(r.cat)) + ' · ' + esc(me().area || 'Maadi') + '</small></div></div>' +
      (r.requestId ? '<h3 class="sec">Time</h3><p class="plain">Same request as before: <b>' + esc(D.slotInfo(r.at).label) + '</b> (' + esc(D.slotInfo(r.at).sub) + ').</p>'
        : '<h3 class="sec">Choose a time</h3>' + slotPicker(r.slot, 'setSlot', p.availableInDays)) +
      '<h3 class="sec">No surprise charges</h3><ul class="plainlist ticks">' +
      '<li>' + SH.icon('check', 16) + 'The diagnostic fee is ' + esc(SH.egp(p.diagnosticFee)) + ', shown before you book.</li>' +
      '<li>' + SH.icon('check', 16) + 'Any repair needs your approval in a quotation first.</li>' +
      '<li>' + SH.icon('check', 16) + 'You pay in cash after you check the finished work.</li>' +
      '<li>' + SH.icon('check', 16) + 'Completed repairs come with a 30-day warranty.</li></ul></div>';
    return SH.scr('book', SH.hdr('Book appointment', 'cGo', 'profile') + h + SH.foot(SH.btn('Confirm booking', 'confirmBooking')));
  };

  /* --------------------------------------------------------------- track */
  function mapSvg(j) {
    var s = J.step(j), pos = s <= 1 ? [36, 84] : s === 2 ? [120, 65] : [280, 46];
    return '<svg class="map" viewBox="0 0 320 120" role="img" aria-label="Route from the technician to your home">' +
      '<rect width="320" height="120" rx="14" fill="#DBE5E1"/>' +
      '<path d="M0 30H320M0 90H320M70 0V120M200 0V120" stroke="#CAD7D2" stroke-width="1"/><rect x="8" y="38" width="54" height="44" rx="6" fill="#E7EEEB"/><rect x="208" y="62" width="58" height="48" rx="6" fill="#E7EEEB"/><rect x="80" y="8" width="112" height="14" rx="5" fill="#E7EEEB"/>' +
      '<polyline points="36,84 120,84 120,46 280,46" fill="none" stroke="#8FB6B1" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g transform="translate(280 46)"><circle r="15" fill="#35746E"/><path d="M-7 2l7-6 7 6v7h-14z" fill="#fff"/></g>' +
      '<g class="tdot" style="transform:translate(' + pos[0] + 'px,' + pos[1] + 'px)"><circle r="10" fill="#fff" stroke="#35746E" stroke-width="2.5"/><circle r="4" fill="#35746E"/></g></svg>';
  }

  SC.track = function () {
    var u = U(), j = job();
    if (!j) return SC.bookings();
    var t = j.tech, q = j.quote, title, sub;
    switch (j.status) {
      case 'requested': title = 'Waiting for ' + t.first + ' to accept'; sub = 'Booked for ' + j.slot.label + ' (' + j.slot.sub + '). ' + t.first + ' has been notified.'; break;
      case 'accepted': title = t.first + ' accepted your job'; sub = 'Expected ' + j.slot.label + '. You can chat about access or parking.'; break;
      case 'enroute': title = t.first + ' is on the way'; sub = 'Expected ' + j.slot.label + '.'; break;
      case 'arrived': title = t.first + ' has arrived'; sub = !q ? 'Diagnosing the problem. A quotation comes next for you to approve.' : q.status === 'pending' ? 'Waiting for your decision on quotation v' + q.ver + '.' : q.status === 'approved' ? 'Quotation approved. Work starts now.' : 'You rejected v' + q.ver + '. Waiting for a revised quotation.'; break;
      case 'started': title = 'Service in progress'; sub = 'Quotation v' + q.ver + ' (' + SH.egp(q.total) + ') is approved.'; break;
      case 'completed': title = 'Job completed'; sub = 'Check the work, then pay ' + SH.egp(j.total) + ' in cash.'; break;
      case 'paid': title = 'Completed and paid'; sub = 'Your receipt and warranty are saved in History.'; break;
      case 'cancelled': title = 'Booking cancelled'; sub = 'You were not charged.'; break;
      default: title = t.first + " can't take this job"; sub = 'You were not charged. Choose another technician for the same request.';
    }
    var h = '<div class="body">' + SH.flashHtml();
    if (J.isLive(j)) h += mapSvg(j);
    h += '<div class="statushead"><h2>' + esc(title) + '</h2><p>' + esc(sub) + '</p></div>';
    if (q && q.status === 'pending') {
      h += '<div class="banner"><div><b>' + (q.ver > 1 ? 'Revised quotation' : 'Quotation') + ' (v' + q.ver + ') needs your approval</b><small>Total ' + esc(SH.egp(q.total)) + '. Nothing is charged until you approve.</small></div>' +
        SH.btn('Review quotation', 'cGo', { sm: true, arg: 'quote' }) + '</div>';
    }
    h += '<div class="card techrow">' + SH.avatar(t) + '<div><b>' + esc(t.name) + '</b><small>' + esc(j.title) + ' · ' + (t.rating == null ? 'New technician' : '★ ' + t.rating.toFixed(1) + ' · Reliability ' + (t.rel == null ? 'New' : t.rel)) + '</small></div>' +
      (J.chatOpen(j) ? '<button class="iconbtn solid" data-act="cGo" data-arg="chat" aria-label="Chat">' + SH.icon('chat', 22) + '</button>' : '') + '</div>';
    if (j.status !== 'declined' && j.status !== 'cancelled') h += SH.timeline(j);
    h += SH.photoHtml(j, 'before') + SH.photoHtml(j, 'after');

    if (j.status === 'completed') h += SH.btn('Review the work and pay', 'cGo', { arg: 'work' });
    if (j.status === 'paid') {
      if (!j.review) h += SH.btn('Rate ' + t.first, 'goRate');
      h += SH.btn('View receipt', 'cGo', { kind: 'ghost', arg: 'invoice' });
    }
    if (j.status === 'declined') h += SH.btn('Choose another technician', 'chooseAnother');
    if (J.canMove(j)) h += SH.btn('Change the time', 'goResched', { kind: 'ghost', sm: true });
    if (J.canCancel(j)) {
      h += u.cc
        ? '<div class="card confirm"><b>Cancel this booking?</b><p>' + esc(t.first) + ' will be told right away.</p><div class="row2">' + SH.btn('Keep booking', 'cCancel', { kind: 'ghost', sm: true }) + SH.btn('Yes, cancel', 'cCancelYes', { kind: 'danger', sm: true }) + '</div></div>'
        : SH.btn('Cancel booking', 'cCancel', { kind: 'danger-text' });
    }
    return SH.scr('track', SH.hdr('Your booking', 'cTab', 'bookings') + h + '</div>' + tabs('bookings'));
  };

  SC.resched = function () {
    var j = job(), u = U();
    if (!j || !J.canMove(j)) return SC.track();
    var h = '<div class="body"><p class="lede">Now booked for <b>' + esc(j.slot.label) + '</b> (' + esc(j.slot.sub) + '). Pick a new time. ' + esc(j.tech.first) + ' is told right away.</p>' +
      slotPicker(u.newSlot, 'setNewSlot', j.raw.technician.availableInDays) + '</div>';
    return SH.scr('resched', SH.hdr('Change the time', 'cGo', 'track') + h + SH.foot(SH.btn('Save new time', 'saveResched', { disabled: u.newSlot == null })));
  };

  SC.bookings = function () {
    var list = J.list('customer');
    var h = '<div class="body">' + SH.flashHtml();
    if (!list.length) {
      h += '<div class="centerbody"><div class="bigicon">' + SH.icon('calendar', 40) + '</div><h2>No bookings yet</h2>' +
        '<p class="lede">When you book a technician, you can follow every step of the visit here.</p>' + SH.btn('Book a service', 'startCat', { arg: 'ac' }) + '</div>';
    } else {
      h += '<ul class="hlist">' + list.map(function (j) {
        return '<li><button class="hitem as-btn" data-act="openJob" data-arg="' + j.id + '"><div class="hrow"><b>' + esc(j.title) + '</b><span class="pillst ' + SH.pill(j.status) + '">' + esc(SH.statusWord(j.status)) + '</span></div>' +
          '<p>' + esc(j.tech.name) + ' · ' + esc(j.slot.label) + '</p></button></li>';
      }).join('') + '</ul>';
    }
    return SH.scr('bookings', SH.hdr('Bookings') + h + '</div>' + tabs('bookings'));
  };

  /* ---------------------------------------------------------------- chat */
  SH.chatScreen = function (role) {
    var cust = role === 'customer', u = SH.U(role), j = J.current(role);
    var back = cust ? ['cGo', 'track'] : ['pGo', 'job'];
    if (!j) return SH.scr('chat', SH.hdr('Chat', back[0], back[1]) + '<div class="body"><p class="lede">No active booking.</p></div>');
    var other = cust ? j.tech.first : SH.first(j.customerName), mine = SH.acct(role).id, open = J.chatOpen(j);
    var quick = cust ? ["I'm home now", 'Please call me when you arrive', 'Can you bring the parts?'] : ['On my way', 'I will arrive in 10 minutes', 'Please share the building entrance'];
    var h = '<div class="body chatbody" data-chat="' + u.msgs.length + '">' +
      '<p class="chatnote">' + SH.icon('shield', 14) + 'Chat for this booking only. Phone numbers stay private.</p>' +
      (u.msgs.length ? '' : '<p class="hint">No messages yet.</p>') +
      u.msgs.map(function (m) { return '<div class="bub ' + (m.from === mine ? 'me' : 'them') + '">' + esc(m.text) + '<small>' + esc(SH.fmtTime(m.createdAt)) + '</small></div>'; }).join('') + '</div>';
    var foot = open ? '<div class="quick">' + quick.map(function (q) { return '<button class="chip" data-act="quick" data-arg="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<div class="sendrow"><input class="input" id="chatIn" maxlength="500" data-in="chatText" data-enter="sendChat" autocomplete="off" placeholder="Message ' + esc(other) + '" value="' + esc(u.chatText) + '">' +
      '<button class="btn btn-primary btn-sm" data-act="sendChat"><span>Send</span></button></div>' : '<p class="hint">Chat closed: the job is no longer active.</p>';
    return SH.scr('chat', SH.hdr('Chat with ' + other, back[0], back[1]) + h + SH.foot(foot));
  };
  SC.chat = function () { return SH.chatScreen('customer'); };

  /* --------------------------------------------------------------- quote */
  var QSTATE = { pending: ['Awaiting your approval', 'amber'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'] };
  SC.quote = function () {
    var j = job(), q = j && j.quote;
    if (!q) return SC.track();
    var st = QSTATE[q.status];
    var h = '<div class="body"><div class="qhead"><span class="pillst ' + st[1] + '">' + st[0] + '</span><p>From ' + esc(j.tech.name) + '</p></div>' +
      SH.quoteCard(q) +
      (q.status === 'pending' ? SH.note('info', 'Work cannot start until you approve. If you reject, ' + esc(j.tech.first) + ' can send a revised quotation.', 'shield') : '') +
      (q.status === 'rejected' ? SH.note('warn', 'You rejected this quotation. Waiting for a revised one.', 'bell') : '') +
      (q.status === 'approved' ? SH.note('ok', 'You approved this quotation.', 'check') : '') + '</div>';
    var foot = q.status === 'pending' ? SH.foot('<div class="row2">' + SH.btn('Reject', 'rejectQuote', { kind: 'ghost' }) + SH.btn('Approve quotation', 'approveQuote') + '</div>') : '';
    return SH.scr('quote', SH.hdr('Quotation v' + q.ver, 'cGo', 'track') + h + foot);
  };

  /* ---------------------------------------------------------- work + pay */
  SC.work = function () {
    var j = job();
    if (!j || !j.quote) return SC.track();
    var h = '<div class="body"><div class="pair">' + SH.photoHtml(j, 'before', true) + SH.photoHtml(j, 'after', true) + '</div>' +
      SH.note('ok', 'Matches approved quotation v' + j.quote.ver + '. No extra charges.', 'check') + SH.quoteCard(j.quote, 'Final cost') +
      '<p class="plain">If something does not look right, chat with ' + esc(j.tech.first) + ' before you pay.</p></div>';
    return SH.scr('work', SH.hdr('Review the work', 'cGo', 'track') + h + SH.foot(SH.btn('Approve and pay in cash', 'cGo', { arg: 'pay' })));
  };

  SC.pay = function () {
    var j = job();
    if (!j || j.status !== 'completed') return SC.track();
    var h = '<div class="body"><div class="paytotal"><small>Pay ' + esc(j.tech.first) + ' in cash</small><b>' + esc(SH.egp(j.total)) + '</b></div>' +
      SH.note('info', 'Sahelha does not take online payments yet. Hand the cash to the technician, then confirm here to get your receipt and warranty.', 'card') + '</div>';
    return SH.scr('pay', SH.hdr('Payment', 'cGo', 'work') + h + SH.foot(SH.btn('I paid ' + SH.egp(j.total) + ' in cash', 'doPay')));
  };

  SC.invoice = function () {
    var j = job();
    if (!j || !j.paid) return SC.track();
    var h = '<div class="body"><div class="okhead"><span class="okic">' + SH.icon('check', 30) + '</span><h2>Payment received</h2><p>' + esc(SH.egp(j.total)) + ' paid in cash</p></div>' +
      '<div class="card qcard"><div class="qline"><span>Invoice</span><b>' + esc(j.invoiceNo) + '</b></div><div class="qline"><span>Date</span><b>' + esc(SH.fmtDate(j.paidAt)) + '</b></div>' +
      '<div class="qline"><span>Technician</span><b>' + esc(j.tech.name) + '</b></div><div class="qline"><span>Service</span><b>' + esc(j.title) + '</b></div></div>' +
      SH.quoteCard(j.quote) +
      SH.note('ok', '<b>30-day warranty</b> until ' + esc(SH.fmtDate(j.warrantyUntil)) + '. Saved in your service history.', 'shield') + '</div>';
    var foot = SH.foot((j.review ? '' : SH.btn('Rate ' + j.tech.first, 'goRate')) + SH.btn('Back to home', 'cTab', { kind: 'ghost', arg: 'home' }));
    return SH.scr('invoice', SH.hdr('Receipt', 'cGo', 'track') + h + foot);
  };

  var TAGS = ['On time', 'Clean work', 'Fair price', 'Polite', 'Explained clearly'];
  SC.rate = function () {
    var j = job(), r = U().rate;
    if (!j || !r) return SC.track();
    var t = j.tech;
    var h = '<div class="body centerish"><div class="rateav">' + SH.avatar(t, 'lg') + '</div><h2>Rate your service</h2><p class="lede">How was your visit with ' + esc(t.name) + '?</p>' +
      '<div class="stars" role="group" aria-label="Star rating">' + [1, 2, 3, 4, 5].map(function (n) {
        return '<button class="starbtn" data-act="setStar" data-arg="' + n + '" aria-label="' + n + (n === 1 ? ' star' : ' stars') + '" aria-pressed="' + (r.stars >= n) + '">' + SH.starSvg(r.stars >= n, 38) + '</button>';
      }).join('') + '</div>' +
      '<div class="chips center">' + TAGS.map(function (g) { return SH.chip(g, 'toggleTag', g, r.tags.indexOf(g) >= 0); }).join('') + '</div>' +
      '<div class="field left"><label for="comment">Add a comment (optional)</label><textarea id="comment" class="input area" rows="3" maxlength="500" data-in="rate.comment" placeholder="Anything other customers should know?">' + esc(r.comment) + '</textarea></div>' +
      (U().err ? '<p class="err" role="alert">' + esc(U().err) + '</p>' : '') + '</div>';
    return SH.scr('rate', SH.hdr('Rate your service', 'cGo', 'track') + h + SH.foot(SH.btn('Submit review', 'submitReview') + SH.btn('Skip for now', 'cTab', { kind: 'ghost', sm: true, arg: 'history' })));
  };

  /* ------------------------------------------------------------- history */
  SC.history = function () {
    var list = U().history;
    var h = '<div class="body">' + SH.flashHtml();
    if (!list) h += '<p class="lede">Loading…</p>';
    else if (!list.length) {
      h += '<div class="centerbody"><div class="bigicon">' + SH.icon('history', 40) + '</div><h2>No history yet</h2><p class="lede">After your first completed job, the receipt, photos and warranty are kept here.</p></div>';
    } else {
      h += '<ul class="hlist">' + list.map(function (b) {
        var j = J.view(b), active = j.warrantyUntil && new Date(j.warrantyUntil) > new Date();
        return '<li><button class="hitem as-btn" data-act="openJob" data-arg="' + j.id + '"><div class="hrow"><b>' + esc(j.title) + '</b><span>' + esc(SH.egp(j.total)) + '</span></div>' +
          '<p>' + esc(SH.fmtDate(j.completedAt)) + ' · ' + esc(j.tech.name) + '</p><div class="tags">' +
          (j.photo.before || j.photo.after ? '<span class="tag">Before and after photos</span>' : '') +
          '<span class="tag' + (active ? ' okt' : '') + '">' + (active ? 'Warranty until ' + esc(SH.fmtDate(j.warrantyUntil)) : 'Warranty ended') + '</span>' +
          (j.paid ? '' : '<span class="tag">Not paid yet</span>') +
          (j.review ? '<span class="tag">You rated ' + j.review.stars + '/5</span>' : '') + '</div></button></li>';
      }).join('') + '</ul>';
    }
    return SH.scr('history', SH.hdr('Service history') + h + '</div>' + tabs('history'));
  };

  SC.account = function () {
    var a = me();
    var h = '<div class="body"><div class="acc-top"><span class="avatar lg" style="background:#35746E">' + esc(SH.initials(a.name)) + '</span><div><h2>' + esc(a.name) + '</h2><p>' + esc(SH.fmtPhone(a.phone)) + '</p></div></div>' +
      '<ul class="rows"><li><span>Area</span><b>' + esc(a.area || 'Maadi') + '</b></li><li><span>Account type</span><b>Customer</b></li></ul>' +
      SH.btn('Sign out', 'signOut', { kind: 'ghost', icon: 'logout' }) + '</div>';
    return SH.scr('account', SH.hdr('Account') + h + tabs('account'));
  };

  /* ------------------------------------------------------------- actions */
  A.cGo = function (screen) { SH.go(screen); if (screen === 'chat') return SH.sync('customer'); };
  A.cTab = function (tab) {
    var u = U(); u.tab = tab;
    if (tab === 'bookings') { u.jobId = null; SH.go('bookings'); }
    else SH.go(tab);
    if (tab === 'history') { u.history = null; return SH.sync('customer'); }
  };
  A.openJob = function (id) { J.open(id, 'customer'); U().tab = 'bookings'; SH.go('track'); return SH.sync('customer'); };

  function newReq(cat) {
    return { cat: cat, descr: '', ai: null, cands: null, sort: 'best', urgency: 'standard', budget: 0, slot: 0, techId: null, err: '' };
  }
  A.startCat = function (cat) { U().req = newReq(cat); SH.go('request'); };
  A.setCat = function (cat) { var r = U().req; r.cat = cat; r.err = ''; };
  A.setProb = function (i) { var r = U().req; r.descr = D.PROBLEMS[r.cat][Number(i)]; r.ai = null; r.err = ''; };
  SH.inHooks['req.descr'] = function () { var r = U().req; r.err = ''; r.ai = null; };

  // FR-AI: ask the classifier; a null answer (service down or unsure) leaves the choice to the customer
  A.runAI = function () {
    var r = U().req;
    if (!r.descr.trim()) { r.err = 'Describe the problem first, or tap one of the suggestions.'; return; }
    return api('POST', '/requests/classify', { text: r.descr }).then(function (ai) {
      r.ai = ai;
      if (ai.category) r.cat = ai.category;
      SH.mark('c_request'); SH.mark('c_ai');
    });
  };

  function loadMatches() {
    var r = U().req, at = D.AREA_POINTS[me().area] || D.AREA_POINTS.Maadi;
    // technicians who already declined this request are not offered again
    var declined = (U().bookings || []).filter(function (b) { return r.requestId && b.request._id === r.requestId && b.status === 'Declined'; })
      .map(function (b) { return b.technician._id; });
    var ask = r.sort === 'best'
      ? api('POST', '/matches/recommend', { category: r.cat, lat: at.lat, lng: at.lng, text: r.descr.trim(), urgency: r.urgency, budget: r.budget || undefined, exclude: declined })
      : api('GET', '/matches?category=' + encodeURIComponent(r.cat) + '&lat=' + at.lat + '&lng=' + at.lng + '&sort=' + r.sort + '&urgency=' + r.urgency);
    return ask.then(function (m) {
      r.cands = m.candidates.filter(function (c) { return declined.indexOf(c.id) < 0; });
      r.method = m.method; r.context = m.context;
      r.msg = r.cands.length ? m.message : declined.length ? 'Nobody else is free for this request. Try another time or service.' : m.message;
    });
  }
  function retune() { if (U().screen === 'match') return loadMatches(); }
  A.setUrgency = function (v) { U().req.urgency = v; return retune(); };
  A.setBudget = function (v) { U().req.budget = Number(v); return retune(); };
  A.tune = function () { var r = U().req; r.tune = !r.tune; };
  A.findTechs = function () {
    var r = U().req;
    if (r.descr.trim().length < 5) { r.err = 'Describe the problem in a few words first.'; return; }
    SH.mark('c_request');
    return loadMatches().then(function () { SH.go('match'); });
  };
  A.setSort = function (k) { U().req.sort = k; SH.mark('c_compare'); return loadMatches(); };
  A.viewTech = function (id) {
    var u = U(), r = u.req, i = (r.cands || []).map(function (c) { return c.id; }).indexOf(id);
    r.shown = r.sort === 'best' && i >= 0 ? { position: i + 1, score: r.cands[i].matchScore, context: r.context, method: r.method } : undefined;
    r.slot = 0; r.techId = id; u.tech = null; SH.mark('c_compare'); SH.go('profile');
    return api('GET', '/technicians/' + id).then(function (p) { u.tech = p; });
  };
  A.setSlot = function (i) { U().req.slot = Number(i); };

  // FR-REQ + FR-BOK: save the request with the chosen time, then book the technician for it
  A.confirmBooking = function () {
    var u = U(), r = u.req, at = D.AREA_POINTS[me().area] || D.AREA_POINTS.Maadi;
    var slot = D.slotsFor(new Date(), u.tech.availableInDays)[r.slot];
    var body = { category: r.cat, description: r.descr.trim(), lat: at.lat, lng: at.lng, slot: slot.at.toISOString(), urgency: r.urgency, budget: r.budget || undefined,
      ai: r.ai && r.ai.category ? { category: r.ai.category } : undefined };
    // after a decline the same request goes to the next technician; otherwise save a new one first
    var saved = r.requestId ? Promise.resolve({ _id: r.requestId, slot: r.at }) : api('POST', '/requests', body);
    return saved.then(function (req) {
      r.requestId = req._id; r.at = req.slot;
      return api('POST', '/bookings', { requestId: req._id, technicianId: r.techId, recommendation: r.shown });
    }).then(function (b) {
      SH.mark('c_book');
      u.jobId = b._id; u.tab = 'bookings';
      SH.go('track');
      return SH.sync('customer');
    });
  };

  A.chooseAnother = function () {
    var u = U(), j = job();
    if (!j) { SH.go('home'); return; }
    // rebuild the request from the declined booking, so this works after a reload too
    var b = j.raw.request;
    u.req = { cat: b.category, descr: b.description, ai: null, cands: null, sort: 'best', urgency: b.urgency, budget: b.budget || 0, slot: 0, techId: null, err: '', requestId: b._id, at: b.slot };
    u.jobId = null;
    return loadMatches().then(function () { SH.go('match'); });
  };

  A.goResched = function () { U().newSlot = null; SH.go('resched'); };
  A.setNewSlot = function (i) { U().newSlot = Number(i); };
  A.saveResched = function () {
    var u = U(), j = job(), s = D.slotsFor(new Date(), j && j.raw.technician.availableInDays)[u.newSlot];
    if (!j || !s) return;
    return J.reschedule(j, s.at).then(function () { SH.go('track'); SH.flash('ok', 'Moved to ' + s.label + '. ' + j.tech.first + ' has been told.'); });
  };

  A.cCancel = function () { var u = U(); u.cc = !u.cc; };
  A.cCancelYes = function () {
    var j = job();
    if (!j) return;
    return J.move(j, 'Cancelled', 'customer').then(function () { U().tab = 'home'; U().jobId = null; SH.go('home'); SH.flash('info', 'Booking cancelled. You were not charged.'); });
  };

  /* chat (shared by both roles) */
  function send(text) {
    var role = SH.S.view, j = J.current(role);
    text = String(text || '').trim();
    if (!j || !text) return;
    SH.U(role).chatText = '';
    return J.say(j, text, role);
  }
  A.quick = function (text) { return send(text); };
  A.sendChat = function () { return send(SH.U().chatText); };

  A.approveQuote = function () {
    var j = job();
    if (!j) return;
    return J.decide(j, true).then(function () { SH.mark('c_quote'); SH.go('track'); SH.flash('ok', 'Quotation approved. ' + j.tech.first + ' can start the work.'); });
  };
  A.rejectQuote = function () {
    var j = job();
    if (!j) return;
    return J.decide(j, false).then(function () { SH.go('track'); SH.flash('info', 'Quotation rejected. ' + j.tech.first + ' can send a revised one.'); });
  };

  A.doPay = function () {
    var j = job();
    if (!j) return;
    return J.pay(j).then(function () { SH.mark('c_pay'); SH.go('invoice'); });
  };
  A.goRate = function () { U().rate = { stars: 0, tags: [], comment: '' }; SH.go('rate'); };
  A.setStar = function (n) { U().rate.stars = Number(n); U().err = ''; };
  A.toggleTag = function (g) {
    var tags = U().rate.tags, i = tags.indexOf(g);
    if (i >= 0) tags.splice(i, 1); else tags.push(g);
  };
  A.submitReview = function () {
    var u = U(), r = u.rate, j = job();
    if (!j) return;
    if (!r.stars) { u.err = 'Choose a star rating first.'; return; }
    return J.review(j, { stars: r.stars, tags: r.tags.slice(), comment: r.comment }).then(function () {
      SH.mark('c_rate'); u.tab = 'history'; u.history = null; SH.go('history'); SH.flash('ok', 'Review sent. Thank you!');
      return SH.sync('customer');
    });
  };
})((window.SH = window.SH || {}));
