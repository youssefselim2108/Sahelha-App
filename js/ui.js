/* Small HTML helpers shared by every screen. All dynamic text goes through SH.esc(). */
(function (SH) {
  SH.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var esc = SH.esc;

  SH.egp = function (n) { return Number(n).toLocaleString('en-US') + ' EGP'; };
  SH.initials = function (name) {
    var s = String(name || '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
    return s || '?';
  };
  SH.first = function (name) { return String(name || '').trim().split(/\s+/)[0] || ''; };
  SH.shortName = function (name) {
    var p = String(name || '').trim().split(/\s+/);
    return p.length > 1 ? p[0] + ' ' + p[1].charAt(0) + '.' : p[0] || '';
  };

  function arg(a) { return a != null ? ' data-arg="' + esc(a) + '"' : ''; }
  SH.arg = arg;

  /* Button: kind = primary | ghost | soft | danger | amber */
  SH.btn = function (label, act, o) {
    o = o || {};
    var cls = 'btn btn-' + (o.kind || 'primary') + (o.sm ? ' btn-sm' : '') + (o.narrow ? ' narrow' : '');
    return '<button class="' + cls + '" data-act="' + act + '"' + arg(o.arg) + (o.disabled ? ' disabled' : '') + '>' +
      (o.icon ? SH.icon(o.icon, 20) : '') + '<span>' + esc(label) + '</span></button>';
  };

  SH.chip = function (label, act, a, on) {
    return '<button class="chip' + (on ? ' on' : '') + '" data-act="' + act + '"' + arg(a) + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>';
  };

  SH.hdr = function (title, back, backArg) {
    return '<header class="hdr' + (back ? '' : ' root') + '">' +
      (back ? '<button class="iconbtn" data-act="' + back + '"' + arg(backArg) + ' aria-label="Back">' + SH.icon('back', 24) + '</button>' : '') +
      '<h1>' + esc(title) + '</h1></header>';
  };
  SH.foot = function (inner) { return '<footer class="foot">' + inner + '</footer>'; };
  SH.scr = function (key, inner) { return '<section class="scr" data-screen="' + key + '">' + inner + '</section>'; };

  SH.tabbar = function (items, active) {
    return '<nav class="tabs" aria-label="Main">' + items.map(function (t) {
      var on = t.id === active;
      return '<button class="tab' + (on ? ' on' : '') + '" data-act="' + t.act + '"' + arg(t.arg) + (on ? ' aria-current="page"' : '') + '>' +
        SH.icon(t.icon, 24) + '<span>' + esc(t.label) + '</span></button>';
    }).join('') + '</nav>';
  };

  SH.note = function (kind, html, icon) {
    return '<div class="note ' + kind + '">' + (icon ? SH.icon(icon, 18) : '') + '<div>' + html + '</div></div>';
  };

  SH.avatar = function (t, size) {
    return '<span class="avatar ' + (size || '') + '" style="background:' + esc(t.av) + '">' + esc(t.initials) + '</span>';
  };

  SH.input = function (id, label, path, value, o) {
    o = o || {};
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
      '<input id="' + id + '" class="input" type="' + (o.type || 'text') + '"' + (o.mode ? ' inputmode="' + o.mode + '"' : '') +
      (o.max ? ' maxlength="' + o.max + '"' : '') + ' autocomplete="off" data-in="' + path + '"' + (o.enter ? ' data-enter="' + o.enter + '"' : '') +
      (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + ' value="' + esc(value) + '"></div>';
  };

  /* ---------- pieces shared by the customer and technician apps ---------- */
  SH.flashHtml = function () {
    var f = SH.U().flash;
    return f ? SH.note(f.kind === 'ok' ? 'ok' : 'info', esc(f.text), f.kind === 'ok' ? 'check' : 'bell') : '';
  };
  SH.techCard = function (p) {
    return { name: p.name, first: SH.first(p.name), initials: SH.initials(p.name), av: SH.data.color(p.name) };
  };
  var WORD = { requested: ['New request', 'amber'], accepted: ['Accepted', 'ok'], enroute: ['On the way', 'ok'], arrived: ['Arrived', 'ok'],
    started: ['In progress', 'ok'], completed: ['Waiting for payment', 'amber'], paid: ['Paid', 'ok'], declined: ['Declined', 'bad'], cancelled: ['Cancelled', 'bad'] };
  SH.statusWord = function (s) { return (WORD[s] || [s])[0]; };
  SH.pill = function (s) { return (WORD[s] || ['', 'ok'])[1]; };

  SH.timeline = function (j) {
    var step = SH.jobs.step(j);
    return '<ol class="timeline">' + SH.jobs.STEPS.map(function (s, i) {
      var cls = i < step || (i === step && (j.status === 'paid' || j.status === 'completed')) ? 'done' : i === step ? 'cur' : '';
      return '<li class="' + cls + '"><span class="dot">' + (cls === 'done' ? SH.icon('check', 14) : '') + '</span><span>' + esc(s) + '</span></li>';
    }).join('') + '</ol>';
  };

  SH.quoteCard = function (q, totalLabel) {
    return '<div class="card qcard">' + q.items.map(function (i) {
      return '<div class="qline"><span>' + esc(i.label) + '</span><b>' + esc(SH.egp(i.amount)) + '</b></div>';
    }).join('') + '<div class="qline total"><span>' + esc(totalLabel || 'Total') + '</span><b>' + esc(SH.egp(q.total)) + '</b></div></div>';
  };

  /* A job photo from the server; `always` shows a placeholder when there is none */
  SH.photoHtml = function (j, kind, always) {
    var cap = kind === 'before' ? 'Before the work' : 'After the work';
    if (!j.photo[kind]) return always ? '<figure class="photo empty"><div class="nophoto">No photo</div><figcaption>' + cap + '</figcaption></figure>' : '';
    var src = j.photos[kind];
    return '<figure class="photo">' + (src ? '<img src="' + esc(src) + '" alt="' + esc(cap + ', ' + j.title) + '">' : '<div class="nophoto">Loading photo…</div>') +
      '<figcaption>' + cap + '</figcaption></figure>';
  };

  SH.reviewList = function (list) {
    if (!list || !list.length) return '<p class="plain">No reviews yet.</p>';
    return '<ul class="hlist">' + list.map(function (r) {
      return '<li class="hitem"><div class="hrow"><b>' + new Array(r.stars + 1).join('★') + '<span class="dim">' + new Array(6 - r.stars).join('★') + '</span></b><span>' + esc(r.by) + '</span></div>' +
        (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') +
        (r.tags && r.tags.length ? '<div class="tags">' + r.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  };

  /* ---------- illustrations (sample photos for the demo) ---------- */
  SH.art = {
    before: function () {
      return '<svg class="art" viewBox="0 0 160 110" role="img" aria-label="Illustration: AC unit with a fault">' +
        '<rect width="160" height="110" fill="#E4ECE9"/><rect y="86" width="160" height="24" fill="#D3DEDA"/>' +
        '<rect x="20" y="20" width="120" height="38" rx="8" fill="#FFFFFF" stroke="#8FA39D" stroke-width="1.5"/>' +
        '<rect x="30" y="44" width="100" height="6" rx="3" fill="#C9D6D2"/><circle cx="124" cy="31" r="3" fill="#F2B24A"/>' +
        '<circle cx="132" cy="92" r="11" fill="#F2B24A"/><path d="M132 86v7" stroke="#2B1A00" stroke-width="2.6" stroke-linecap="round"/><circle cx="132" cy="97.5" r="1.5" fill="#2B1A00"/></svg>';
    },
    after: function () {
      return '<svg class="art" viewBox="0 0 160 110" role="img" aria-label="Illustration: the same AC unit, dry and repaired">' +
        '<rect width="160" height="110" fill="#E4ECE9"/><rect y="86" width="160" height="24" fill="#D3DEDA"/>' +
        '<rect x="20" y="20" width="120" height="38" rx="8" fill="#FFFFFF" stroke="#8FA39D" stroke-width="1.5"/>' +
        '<rect x="30" y="44" width="100" height="6" rx="3" fill="#C9D6D2"/><circle cx="124" cy="31" r="3" fill="#2E9E6B"/>' +
        '<circle cx="132" cy="92" r="11" fill="#2E9E6B"/><path d="M126.5 92l4 4 7-7.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    },
    id: function (side) {
      return '<svg class="art" viewBox="0 0 160 110" role="img" aria-label="Sample national ID, ' + side + '">' +
        '<rect width="160" height="110" fill="#EEF1F4"/><rect x="14" y="14" width="132" height="82" rx="8" fill="#FFFFFF" stroke="#8FA39D" stroke-width="1.5"/>' +
        (side === 'front' ? '<rect x="24" y="26" width="34" height="42" rx="4" fill="#C9D6D2"/><circle cx="41" cy="42" r="8" fill="#8FA39D"/>' +
          '<rect x="66" y="30" width="66" height="6" rx="3" fill="#C9D6D2"/><rect x="66" y="44" width="50" height="6" rx="3" fill="#C9D6D2"/><rect x="66" y="58" width="58" height="6" rx="3" fill="#C9D6D2"/>'
          : '<rect x="24" y="30" width="108" height="6" rx="3" fill="#C9D6D2"/><rect x="24" y="44" width="90" height="6" rx="3" fill="#C9D6D2"/><rect x="24" y="66" width="108" height="16" rx="2" fill="#8FA39D"/>') +
        '<text x="80" y="104" font-size="8" text-anchor="middle" fill="#5B6B66" font-family="Arial">SAMPLE · ' + side.toUpperCase() + '</text></svg>';
    },
    unit: function (size) {
      size = size || 44;
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="9" width="32" height="14" rx="4" fill="#fff" stroke="#35746E" stroke-width="1.6"/><path d="M9 18h22" stroke="#35746E" stroke-width="1.6" stroke-linecap="round"/><path d="M12 28v4M20 28v6M28 28v4" stroke="#35746E" stroke-width="1.6" stroke-linecap="round"/></svg>';
    }
  };
})((window.SH = window.SH || {}));
