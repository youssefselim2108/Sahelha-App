/* Fixed lists and date helpers. All people, jobs, prices and scores come from the backend. */
(function (SH) {
  var D = (SH.data = {});
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ---------- dates ---------- */
  SH.fmtDate = function (d) { d = new Date(d); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
  SH.fmtDay = function (d) { d = new Date(d); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  SH.fmtTime = function (d) {
    d = new Date(d);
    var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2), ap = h >= 12 ? 'PM' : 'AM';
    return (h % 12 || 12) + ':' + m + ' ' + ap;
  };
  SH.addDays = function (d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; };
  SH.ago = function (d) {
    var s = Math.max(0, (Date.now() - new Date(d)) / 1000);
    return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : SH.fmtDate(d);
  };

  /* A slot as the screens show it: "Tomorrow, 10:00 AM" + "Thu 11 Dec" */
  D.slotInfo = function (at) {
    at = new Date(at);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var day = Math.round((new Date(at).setHours(0, 0, 0, 0) - today) / 864e5);
    var word = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : DAYS[at.getDay()];
    return { label: word + ', ' + SH.fmtTime(at), sub: SH.fmtDay(at), at: at };
  };

  /* Six appointment slots over three days, always in the future, starting on the first day the technician can come */
  D.slotsFor = function (now, firstDay) {
    var out = [];
    for (var d = firstDay || 0; d < (firstDay || 0) + 3 && out.length < 6; d++) {
      [10, 14, 18].forEach(function (h) {
        var at = SH.addDays(now, d); at.setHours(h, 0, 0, 0);
        if (at - now > 2 * 3600e3 && out.length < 6) out.push(D.slotInfo(at));
      });
    }
    return out;
  };

  /* ---------- lists ---------- */
  D.AVATARS = ['#35746E', '#7B3FE4', '#B5481F', '#2F5FA8', '#8C3F6E', '#4A7A2F'];
  D.color = function (name) {
    var h = 0; String(name || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return D.AVATARS[h % D.AVATARS.length];
  };
  D.TRADES = [
    { id: 'ac', label: 'Air conditioning', short: 'AC', icon: 'snow' },
    { id: 'plumbing', label: 'Plumbing', short: 'Plumbing', icon: 'drop' },
    { id: 'electrical', label: 'Electrical', short: 'Electrical', icon: 'bolt' },
    { id: 'appliances', label: 'Appliances', short: 'Appliances', icon: 'washer' },
    { id: 'carpentry', label: 'Carpentry', short: 'Carpentry', icon: 'hammer' },
    { id: 'painting', label: 'Painting', short: 'Painting', icon: 'roller' }
  ]; // the six categories of SRS FR-REQ-01
  D.tradeLabel = function (id) {
    for (var i = 0; i < D.TRADES.length; i++) if (D.TRADES[i].id === id) return D.TRADES[i].label;
    return id;
  };

  // shortcut: fixed area centres stand in for Google Maps geocoding (FR-LOC); swap when Maps is added.
  D.AREA_POINTS = {
    'Maadi': { lat: 29.9602, lng: 31.2569 }, 'Nasr City': { lat: 30.0566, lng: 31.3301 }, 'New Cairo': { lat: 30.0074, lng: 31.4913 },
    'Sheikh Zayed': { lat: 30.0394, lng: 30.9447 }, 'Heliopolis': { lat: 30.0911, lng: 31.3227 }, 'Dokki': { lat: 30.0385, lng: 31.2123 }
  };
  D.AREAS = Object.keys(D.AREA_POINTS);

  D.BUDGETS = [0, 150, 200, 300, 400]; // EGP for the diagnostic fee; 0 = no limit
  D.availability = function (days) { return days === 0 ? 'Available today' : days === 1 ? 'Available tomorrow' : 'Available in ' + days + ' days'; };

  /* Quick descriptions per category, to save typing */
  D.PROBLEMS = {
    ac: ["My AC is running but isn't cooling.", 'Water is leaking from my AC indoor unit.', 'My AC is making a loud rattling noise.'],
    plumbing: ['The kitchen sink is leaking under the cabinet.', 'The toilet keeps running after flushing.', 'Low water pressure in the shower.'],
    electrical: ['A power outlet in the bedroom stopped working.', 'The breaker trips when I use the oven.', 'I need a new ceiling light installed.'],
    appliances: ['My washing machine does not drain.', 'The fridge is not cold enough.', 'The oven does not heat up.'],
    carpentry: ['A kitchen cabinet door is broken.', 'The bedroom door does not close properly.', 'I need shelves fixed to the wall.'],
    painting: ['I want the living room repainted.', 'There is peeling paint on the bathroom ceiling.', 'Two bedrooms need a fresh coat.']
  };

  /* Server statuses → the words and timeline the apps use (FR-TRK) */
  D.STATUS = {
    Confirmed: 'requested', Assigned: 'accepted', OnTheWay: 'enroute', Arrived: 'arrived',
    ServiceStarted: 'started', Completed: 'completed', Declined: 'declined', Cancelled: 'cancelled'
  };
})((window.SH = window.SH || {}));
