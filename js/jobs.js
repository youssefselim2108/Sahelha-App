/* Bookings as the screens use them. J.view() turns a server booking into a flat object;
   every change goes through the API, so the customer and technician phones always agree. */
(function (SH) {
  var D = SH.data;
  var J = (SH.jobs = {});

  var STEP = { requested: 0, accepted: 1, enroute: 2, arrived: 3, started: 4, completed: 5, paid: 5 };
  J.STEPS = ['Booking confirmed', 'Technician assigned', 'On the way', 'Arrived', 'Service started', 'Completed'];
  J.step = function (j) { return STEP[j.status] || 0; };
  var LIVE = ['requested', 'accepted', 'enroute', 'arrived', 'started'];
  J.isLive = function (j) { return LIVE.indexOf(j.status) >= 0; };
  J.canCancel = function (j) { return ['requested', 'accepted', 'enroute', 'arrived'].indexOf(j.status) >= 0; };
  J.canMove = function (j) { return j.status === 'requested' || j.status === 'accepted'; };
  J.chatOpen = function (j) { return ['accepted', 'enroute', 'arrived', 'started'].indexOf(j.status) >= 0; };

  J.view = function (b) {
    if (!b) return null;
    var t = b.technician, q = b.quote || {}, paid = !!(b.paid && b.paid.at);
    var status = D.STATUS[b.status] || 'requested';
    if (status === 'completed' && paid) status = 'paid';
    return {
      id: b._id, raw: b, status: status,
      customerName: b.customer.name, area: b.customer.area || '',
      tech: { id: t._id, name: t.name, first: SH.first(t.name), initials: SH.initials(t.name), av: D.color(t.name),
        rating: t.avgRating, rel: t.reliability, diag: t.diagnosticFee, years: t.years },
      descr: b.request.description, category: b.request.category, title: D.tradeLabel(b.request.category),
      slot: D.slotInfo(b.request.slot),
      quote: q.items && q.items.length ? { items: q.items, total: q.total, ver: q.version || 1,
        status: q.approved ? 'approved' : q.rejected ? 'rejected' : 'pending' } : null,
      photo: b.hasPhoto || { before: false, after: false }, photos: SH.S.photos[b._id] || {},
      paid: paid, invoiceNo: paid ? b.paid.invoiceNo : '', paidAt: paid ? b.paid.at : null,
      total: q.total || 0, review: b.review, warrantyUntil: b.warrantyUntil, completedAt: b.completedAt
    };
  };

  /* The booking open on this phone, or the newest one still in progress */
  J.current = function (role) {
    var U = SH.U(role), list = U.bookings || [];
    var b = (U.jobId && SH.find(list, function (x) { return x._id === U.jobId; })) ||
      SH.find(list, function (x) { var v = J.view(x); return J.isLive(v) || v.status === 'completed'; });
    return J.view(b);
  };
  J.open = function (id, role) { SH.U(role).jobId = id; SH.U(role).msgs = []; };
  J.list = function (role) { return (SH.U(role).bookings || []).map(J.view); };

  /* ---- API calls; each one refreshes the phone that made it ---- */
  function call(method, path, body, role) {
    return SH.api(method, path, body, role).then(function (r) { return SH.sync(role).then(function () { return r; }); });
  }
  J.move = function (j, to, role) { return call('PATCH', '/bookings/' + j.id + '/status', { to: to }, role); };
  J.reschedule = function (j, at) { return call('PATCH', '/bookings/' + j.id + '/slot', { slot: at.toISOString() }, 'customer'); };
  J.sendQuote = function (j, items) { return call('POST', '/bookings/' + j.id + '/quote', { items: items }, 'provider'); };
  J.decide = function (j, approve) { return call('POST', '/bookings/' + j.id + '/quote/' + (approve ? 'approve' : 'reject'), {}, 'customer'); };
  J.photo = function (j, kind, image) { return call('POST', '/bookings/' + j.id + '/photos', { kind: kind, image: image }, 'provider'); };
  J.pay = function (j) { return call('POST', '/bookings/' + j.id + '/pay', {}, 'customer'); };
  J.review = function (j, body) { return call('POST', '/bookings/' + j.id + '/review', body, 'customer'); };
  J.say = function (j, text, role) {
    return SH.api('POST', '/bookings/' + j.id + '/messages', { text: text }, role).then(function () {
      return SH.api('GET', '/bookings/' + j.id + '/messages', undefined, role);
    }).then(function (m) { SH.U(role).msgs = m; });
  };

  /* Quotation lines: the technician's diagnostic fee plus parts, labour and extra work */
  J.items = function (diag, q) {
    return [['Diagnostic fee', diag], ['Parts', q.parts], ['Labor', q.labor], ['Extra work', q.extra]]
      .filter(function (x, i) { return i === 0 || x[1] > 0; })
      .map(function (x) { return { label: x[0], amount: Number(x[1]) }; });
  };
  J.amount = function (quote, label) {
    var it = quote && SH.find(quote.items, function (i) { return i.label === label; });
    return it ? it.amount : 0;
  };
})((window.SH = window.SH || {}));
