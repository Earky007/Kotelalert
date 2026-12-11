var $ = function (id) { return document.getElementById(id); };
// profily: každý má na serveru vlastní nastavení, upozornění a pořadí, v prohlížeči vlastní výběr dlaždic a vzhled
var PROFILES = [['jirka', 'Jirka'], ['renata', 'Renáta'], ['jirka-jr', 'Jirka jr.'], ['tablet', 'Tablet']];
var profile = localStorage.getItem('ka.profile');
if (!PROFILES.some(function (p) { return p[0] === profile; })) profile = null;
var device = profile && 'profil-' + profile, P = 'ka.' + profile + '.';
// dosavadní nastavení z tohoto zařízení převezme první zvolený profil
if (profile && !localStorage.getItem('ka.migrated')) {
  ['hidden', 'graphs', 'order', 'theme', 'eco', 'schema'].forEach(function (k) {
    var v = localStorage.getItem('ka.' + k);
    if (v != null && localStorage.getItem(P + k) == null) localStorage.setItem(P + k, v);
  });
  localStorage.setItem('ka.migrated', '1');
}
var pass = localStorage.getItem('ka.pass') || '', key, filled = false;
var lastPopupState = null, lastPopupDoor = null, alertAudio = null;
var fields = { alarm: 'Alarmy regulátoru', high: 'Vysoká teplota od (°C)', critical: 'Kritická teplota od (°C)', low: 'Nízká teplota do (°C)',
  fuel: 'Palivo pod (%)', offline: 'Nedostupný po (min)', repeat: 'Opakovat kritické po (min)', quiet: 'V noci jen kritické',
  supervision: 'Přechod do udržování', door: 'Dvířka otevřená déle než 2 min', source: 'Změna paliva (pelety / dřevo)', start: 'Roztápění a provoz', stop: 'Zastavení a dohořívání', stalozar: 'Stáložár (začátek a konec)' };
var tiles = [['powerKW', '⚡', 'Výkon', ' kW'], ['fuelFlow', '🍂', 'Spotřeba', ' kg/h'], ['fanPower', '💨', 'Výkon ventilátoru', ' %'], ['flame', '🔆', 'Plamen', ' %'], ['setTemp', '🎯', 'Nastavená teplota', ' °C'], ['returnTemp', '↩️', 'Zpátečka', ' °C'], ['state', '📟', 'Stav kotle'], ['source', '🪵', 'Topí na'], ['water', '🚿', 'Teplota vody', ' °C'], ['flue', '♨️', 'Spaliny', ' °C'],
  ['temp', '🔥', 'Kotel', ' °C'], ['outside', '🌤️', 'Venku', ' °C'], ['feederTemp', '🌡️', 'Podavač', ' °C'], ['power', '⚡', 'Výkon', ' %'], ['fuel', '⛽', 'Palivo', ' %'],
  ['fan', '🌀', 'Ventilátor'], ['feeder', '⚙️', 'Šnek'], ['lighter', '🔥', 'Zapalovač'], ['pump', '💧', 'Čerpadlo topení'], ['pumpWater', '🚰', 'Čerpadlo vody'], ['exhaust', '🌀', 'Výkon odtahu', ' %'], ['exhaustOn', '🌀', 'Odtahový ventilátor'], ['pumpCirc', '🔁', 'Cirkulační čerpadlo'], ['waterSet', '🎯', 'Nastavená teplota vody', ' °C']];

async function api(body) {
  // v úsporném režimu se data pro grafy stahují jen jednou za 5 minut
  var skip = !body && eco && last && Date.now() - samplesAt < 295000;
  var r = await fetch('/api/status' + (skip ? '?samples=0' : ''), { method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: { 'x-password': pass, 'x-device': device, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 401 ? 'Špatné heslo.' : r.status === 409 ? 'Nejdřív zapněte upozornění na tomto zařízení.' : 'Chyba serveru ' + r.status + '. Zkontrolujte nastavení Vercelu.');
  return r.json();
}
function list(id, items, empty) {
  $(id).textContent = '';
  (items.length ? items : [empty]).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; $(id).appendChild(li); });
}
function stored(k) { try { return JSON.parse(localStorage.getItem(P + k)) || []; } catch (e) { return []; } }
var hidden = stored('hidden'), graphs = stored('graphs'), order = stored('order'), hours = 24, last, dragging = false, orderAt = 0, orderSynced = false;
// pořadí dlaždic a grafů, každý telefon má vlastní; neuvedené dlaždice jdou na konec v původním pořadí
function ordered() {
  return tiles.slice().sort(function (a, b) {
    var i = order.indexOf(a[0]), j = order.indexOf(b[0]);
    return (i < 0 ? 999 : i) - (j < 0 ? 999 : j) || tiles.indexOf(a) - tiles.indexOf(b);
  });
}
function place(row, k, icon, a, b) {
  row.append(icon, a, b);
  $('values').appendChild(row);
}
function toggle(list, k, key) {
  var i = list.indexOf(k);
  if (i < 0) list.push(k); else list.splice(i, 1);
  localStorage.setItem(P + key, JSON.stringify(list));
  render(last);
}
function picker() {
  if ($('pick').children.length) return;
  ordered().forEach(function (t) {
    var r = document.createElement('div'), h = document.createElement('span'), l = document.createElement('label'), i = document.createElement('input');
    r.className = 'prow'; r.dataset.k = t[0];
    h.className = 'grip'; h.textContent = '⠿'; h.title = 'Přetáhněte pro změnu pořadí';
    i.type = 'checkbox'; i.checked = hidden.indexOf(t[0]) < 0;
    i.onchange = function () { toggle(hidden, t[0], 'hidden'); };
    l.append(i, ' ' + t[1] + ' ' + t[2]); r.append(h, l); $('pick').appendChild(r);
    // přetahování úchytem, funguje myší i prstem; události se poslouchají na celém dokumentu,
    // protože přesunutí prvku v DOM by zachycení ukazatele na úchytu zrušilo
    h.onpointerdown = function (e) {
      e.preventDefault(); r.classList.add('drag'); dragging = true;
      var move = function (ev) {
        if (ev.clientY < 70) window.scrollBy(0, -12); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 12);
        var el = document.elementFromPoint(ev.clientX, ev.clientY), over = el && el.closest && el.closest('.prow');
        if (!over || over === r || over.parentNode !== $('pick')) return;
        var box = over.getBoundingClientRect();
        $('pick').insertBefore(r, ev.clientX < box.left + box.width / 2 ? over : over.nextSibling);
      };
      var done = function () {
        document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', done); document.removeEventListener('pointercancel', done);
        r.classList.remove('drag');
        order = Array.from($('pick').children).map(function (x) { return x.dataset.k; });
        localStorage.setItem(P + 'order', JSON.stringify(order));
        dragging = false; orderAt = Date.now();
        if (last) render(last);
        refresh({ order: order });
      };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', done); document.addEventListener('pointercancel', done);
    };
  });
}
// zobrazené období: buď posledních N hodin, nebo vlastní od–do
var custom = null, step = 0, DAY = 86400000, STEPS = [0, 5, 15, 30, 60];
function period() {
  Array.from($('ranges').children).forEach(function (r) { r.className = !custom && Number(r.dataset.h) === hours ? 'active' : ''; });
  var now = Date.now(), p = custom || { from: now - hours * 3600000, to: now };
  var f = function (t) { return new Date(t).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  $('od').value = Math.round((p.from - now + DAY) / 300000);
  $('do').value = Math.round((p.to - now + DAY) / 300000);
  $('odText').textContent = f(p.from);
  $('doText').textContent = f(p.to);
  return { from: p.from, to: p.to, span: p.to - p.from, label: f(p.from) + ' – ' + f(p.to) };
}
function redraw() {
  if (last) { charts(); runChart(); }
}
var scrolls = {};
function charts() {
  $('charts').textContent = '';
  if (document.body.classList.contains('simple-mode')) return;
  var w = period(), from = w.from;
  ordered().forEach(function (t) {
    var k = t[0];
    if (graphs.indexOf(k) < 0 || (hidden.indexOf(k) >= 0 && !($('econetOn').checked && CARDS.some(function (c) { return c.slice(1).some(function (r) { return r[1] === k; }); })))) return;
    
    var data = last.samples.filter(function (s) { return s.t >= from && s.t <= w.to && s[k] != null; });
    var box = document.createElement('figure'), head = document.createElement('figcaption');
    box.dataset.k = k; $('charts').appendChild(box); box.appendChild(head);
    head.textContent = t[2] + ': zatím nejsou data';
    if (!data.length) return;
    var v = data.map(function (s) { return s[k]; }), min = Math.min.apply(null, v), max = Math.max.apply(null, v), unit = t[3] || '';
    var onOff = ['fan', 'feeder', 'lighter', 'pump', 'pumpWater', 'exhaustOn', 'pumpCirc'].indexOf(k) >= 0;
    head.textContent = t[2] + (onOff ? ': běží ' + Math.round(100 * v.reduce(function (a, b) { return a + b; }) / v.length) + ' % vzorků'
      : ': min ' + min + unit + ', max ' + max + unit + ', teď ' + v[v.length - 1] + unit) + ' (' + w.label + ')';
    // osa Y vlevo, čas dole; u zapnuto/vypnuto je rozsah 0 až 1
    var marks = onOff ? [0, 1] : scale(min, max, 4), lo = marks[0], hi = marks[marks.length - 1];
    // při zvoleném kroku je graf širší, přes celý řádek a posouvá se do stran
    if (step) box.style.gridColumn = '1 / -1';
    var W = Math.max(box.clientWidth - 20, 260, step ? w.span / step * 64 : 0), H = 170, L = onOff ? 40 : 12 + 6.5 * Math.max.apply(null, marks.map(function (n) { return (n + unit).length; })), R = W - L, B = H - 22, g = '', path = '', prev = 0;
    var X = function (time) { return L + (time - from) / w.span * (R - L); };
    var Y = function (val) { return B - (val - lo) / (hi - lo) * (B - 10); };
    var gl = '', gr = '';
    marks.forEach(function (val) {
      var lab = onOff ? (val ? 'běží' : 'stojí') : val + unit;
      g += '<line x1="' + L + '" x2="' + R + '" y1="' + Y(val) + '" y2="' + Y(val) + '"/>';
      // popisky osy jsou ve zvláštních pruzích, které zůstávají na místě při posouvání grafu
      gl += '<text text-anchor="end" x="' + (L - 4) + '" y="' + (Y(val) + 4) + '">' + lab + '</text>';
      gr += '<text x="4" y="' + (Y(val) + 4) + '">' + lab + '</text>';
    });
    var every = step || w.span / 4;
    for (var time = step ? Math.ceil(from / step) * step : from; time <= w.to; time += every) {
      var x = X(time);
      g += '<line x1="' + x + '" x2="' + x + '" y1="10" y2="' + B + '"/><text text-anchor="middle" x="' + x + '" y="' + (H - 6) + '">' +
        new Date(time).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) + '</text>';
    }
    data.forEach(function (s) {
      path += (s.t - prev > 720000 ? 'M' : 'L') + X(s.t).toFixed(1) + ' ' + Y(s[k]).toFixed(1) + 'h.1';
      prev = s.t;
    });
    var pin = 'position:absolute;top:0;pointer-events:none;background:var(--card);width:' + L + 'px;height:' + H + 'px;';
    box.insertAdjacentHTML('beforeend', '<div class="axbox" style="position:relative"><div class="scroll"><svg style="width:' + W + 'px" viewBox="0 0 ' + W + ' ' + H + '">' + g + '<path d="' + path + '"/></svg></div>' +
      '<svg style="' + pin + 'left:0" viewBox="0 0 ' + L + ' ' + H + '">' + gl + '</svg>' +
      '<svg style="' + pin + 'right:0" viewBox="0 0 ' + L + ' ' + H + '">' + gr + '</svg></div>');
    var sc = box.querySelector('.scroll');
    sc.style.padding = '0';
    sc.firstChild.style.padding = '0';
    sc.scrollLeft = scrolls[k] == null ? sc.scrollWidth : scrolls[k];
    sc.onscroll = function () { scrolls[k] = sc.scrollLeft < sc.scrollWidth - sc.clientWidth - 5 ? sc.scrollLeft : null; };
  });
}
var RUN = [['Nejede', '⏸️', '#8a979d'], ['Jede na pelety', '🌰', '#d9831f'], ['Jede na dřevo', '🌲', '#2f8f4e'], ['Udržování', '♨️', '#4a78c2'], ['Stáložár', '🪵', '#8b5a2b']];
function clock(t) { return new Date(t).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }); }
function runChart() {
  $('run').textContent = '';
  if (document.body.classList.contains('simple-mode')) return;
  var old = $('run').querySelector('.scroll');
  var pos = old && old.scrollLeft < old.scrollWidth - old.clientWidth - 5 ? old.scrollLeft : null;
  $('run').textContent = '';
  if (graphs.indexOf('run') < 0) return;
  var w = period(), span = w.span, from = w.from, bar = '', total = RUN.map(function () { return 0; }), sum = 0, parts = [];
  last.samples.forEach(function (s, i) {
    if (s.r == null) return;
    var next = last.samples[i + 1], end = Math.min(next ? next.t : Date.now(), s.t + 360000, w.to), start = Math.max(s.t, from);
    if (end <= start) return;
    total[s.r] += end - start;
    sum += end - start;
    var p = parts[parts.length - 1];
    if (p && p.r === s.r && start - p.end < 60000) p.end = end; else parts.push({ r: s.r, start: start, end: end });
    bar += '<i title="' + RUN[s.r][0] + '" style="left:' + (start - from) / span * 100 + '%;width:' + (end - start) / span * 100 + '%;background:' + RUN[s.r][2] + '"></i>';
  });
  // značky na celé čtvrthodiny, 64 px na 15 minut
  var every = step || 900000, width = Math.max(span / every * 64, 300), ticks = '';
  for (var t = Math.ceil(from / every) * every; t <= from + span; t += every)
    ticks += '<span style="left:' + (t - from) / span * 100 + '%">' + clock(t) + '</span>';
  // značka v místě každé změny stavu; blízké se skládají pod sebe
  var changes = '', rows = [-99, -99, -99];
  parts.forEach(function (p, i) {
    if (!i || parts[i - 1].r === p.r) return;
    var x = (p.start - from) / span * width, row = 0;
    while (row < 2 && x - rows[row] < 44) row++;
    rows[row] = x;
    changes += '<span style="left:' + (p.start - from) / span * 100 + '%;top:' + row * 1.4 + 'rem;background:' + RUN[p.r][2] + '">' + clock(p.start) + '</span>';
  });
  var html = '<figure class="runcard"><figcaption>Chod kotle ' + w.label + ' (posouvejte do stran)</figcaption><div class="scroll"><div style="width:' + width +
    'px"><div class="bar">' + bar + '</div><div class="changes">' + changes + '</div><div class="ticks">' + ticks + '</div></div></div>';
  if (!sum) {
    html += '<p>' + (last.values.mode == null ? 'Kotel zatím neposlal provozní režim. Na domácím Androidu stáhněte novou verzi (git pull) a spusťte program znovu.'
      : 'V tomto období zatím nejsou data. První se objeví do několika minut.') + '</p>';
  } else {
    html += '<div class="stats">' + RUN.map(function (r, i) {
      var min = Math.round(total[i] / 60000);
      return '<div style="border-color:' + r[2] + '"><span>' + r[1] + ' ' + r[0] + '</span><b>' + Math.floor(min / 60) + ' h ' + min % 60 + ' min</b><small>' +
        Math.round(100 * total[i] / sum) + ' %</small></div>';
    }).join('') + '</div>';
  }
  html += '<ul class="parts">' + parts.slice().reverse().map(function (p) {
    return '<li><span>' + RUN[p.r][1] + ' ' + RUN[p.r][0] + '</span><b>' + clock(p.start) + ' – ' + clock(p.end) + '</b><small>' +
      Math.max(1, Math.round((p.end - p.start) / 60000)) + ' min</small></li>';
  }).join('') + '</ul>';
  $('run').innerHTML = html + '</figure>';
  var box = $('run').querySelector('.scroll');
  box.scrollLeft = pos === null ? box.scrollWidth : pos;
}
function tabletPopupAllowed() {
  // Časové omezení je záměrně pouze pro profil Tablet.
  if (profile !== 'tablet') return true;
  var h = new Date().getHours();
  return h >= 6 && h < 20;
}
function playAlertSound() {
  try {
    if (!alertAudio) { alertAudio = new Audio('/door-alert.wav'); alertAudio.volume = 0.8; }
    alertAudio.currentTime = 0;
    var p = alertAudio.play();
    if (p && p.catch) p.catch(function () {});
  } catch (e) {}
}
function showPopup(title, body, sound) {
  if (!tabletPopupAllowed()) return;
  var container = $('alertPopup');
  if (!container) return;

  // Každé nové upozornění je vlastní popup. Starší popup zůstává na obrazovce.
  var card = document.createElement('div');
  card.className = 'alert-popup-card';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-modal', 'false');

  var close = document.createElement('button');
  close.className = 'alert-popup-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Zavřít upozornění');
  close.textContent = '✕';

  var titleEl = document.createElement('div');
  titleEl.className = 'alert-popup-title';
  titleEl.textContent = title;

  var bodyEl = document.createElement('div');
  bodyEl.className = 'alert-popup-body';
  bodyEl.textContent = body;

  var small = document.createElement('small');
  small.textContent = 'Upozornění se samo zavře za 60 sekund.';

  card.append(close, titleEl, bodyEl, small);
  container.appendChild(card);
  container.hidden = false;
  container.setAttribute('aria-hidden', 'false');

  var timer = setTimeout(function () { removePopup(); }, 60000);
  function removePopup() {
    clearTimeout(timer);
    if (card.parentNode) card.parentNode.removeChild(card);
    if (!container.children.length) {
      container.hidden = true;
      container.setAttribute('aria-hidden', 'true');
    }
  }
  close.addEventListener('click', removePopup);

  if (sound !== false) playAlertSound();
}

function maybePopup(d) {
  var v = d.values || {};
  var state = v.state || '';
  // Otevření/zavření lze potvrdit pouze skutečnou hodnotou čidla.
  // Režim 24 ani text stavu nesmí při chybějícím čidle vyvolat falešný poplach.
  var doorOpen = typeof v.door === 'number' ? v.door === 1 : null;
  var doorState = doorOpen === true ? 'Otevřená dvířka' : 'Dvířka zavřená';
  if (lastPopupState !== null && state && state !== lastPopupState && state !== 'Otevřená dvířka' && lastPopupState !== 'Otevřená dvířka') {
    showPopup('Změna stavu kotle', 'Kotel je nyní: ' + state, true);
  }
  if (doorOpen !== null && lastPopupDoor !== null && doorOpen !== lastPopupDoor) {
    showPopup(doorState, doorOpen ? 'Dvířka kotle byla otevřena.' : 'Dvířka kotle jsou zase zavřená.', true);
  }
  lastPopupState = state;
  if (doorOpen !== null) lastPopupDoor = doorOpen;
}
function render(d) {
  if (d.samples) samplesAt = Date.now(); else if (last && last.samples) d.samples = last.samples; else d.samples = [];
  maybePopup(d);
  last = d;
  var who = (PROFILES.filter(function (p) { return p[0] === profile; })[0] || [])[1];
  $('notifyState').textContent = d.notify ? 'Oznámení pro profil ' + who + ' jsou zapnutá (na zařízení, kde je naposledy zapnul tento profil).' : 'Oznámení pro profil ' + who + ' zatím nejsou zapnutá.';
  if (Array.isArray(d.order) && !dragging) {
    if (!orderSynced && !d.order.length && order.length) { orderSynced = true; refresh({ order: order }); }  // pořadí z tohoto telefonu se poprvé nahraje na server
    else if (Date.now() - orderAt > 15000 && JSON.stringify(d.order) !== JSON.stringify(order)) {
      orderSynced = true; order = d.order; localStorage.setItem(P + 'order', JSON.stringify(order)); $('pick').textContent = '';
    } else orderSynced = true;
  }
  picker();
  $('live').textContent = '🔄 Obnoveno ' + new Date().toLocaleTimeString('cs-CZ');
  if (d.sampleError) say('Aktuální data jsou dostupná, ale historie grafů se právě nepodařila načíst.'); 
  $('login').hidden = true; $('app').hidden = false; key = d.key;
  var v = d.values; var old = !d.seen || Date.now() - d.seen > (d.settings.offline || 3) * 60000;
  $('state').textContent = !d.seen ? 'Čekám na první data z domova' : old ? 'Kotel není dostupný' : 'Kotel online';
  $('head').className = old || d.alarms.length ? 'bad' : '';
  $('temp').textContent = v.temp == null ? '--' : v.temp;
  $('updated').textContent = d.seen ? 'Data z ' + new Date(d.seen).toLocaleString('cs-CZ') : '';
  var show = function (x, unit) { return x == null ? '---' : x + unit; };
  $('sFlue').textContent = show(v.flue, ' °C');
  $('sTemp').textContent = show(v.temp, ' °C');
  $('sOut').textContent = show(v.outside, ' °C');
  $('sMode').textContent = v.state || '';
  $('sKW').textContent = (v.powerKW != null ? v.powerKW + ' kW' : show(v.power, ' %'));
  $('sPump').setAttribute('class', v.pump ? 'body run' : 'body');
  econet(v);
  $('values').textContent = '';
  // dlaždice chodu kotle: aktuální stav z posledního vzorku
  var s = d.samples[d.samples.length - 1];
  var r = !old && s && s.r != null ? RUN[s.r] : null;
  var open = graphs.indexOf('run') >= 0;
  $('now').textContent = (r ? r[1] + ' ' + r[0] : '❔ Chod kotle není známý');
  $('now').className = open ? 'chosen' : '';
  $('now').setAttribute('aria-pressed', open);
  ordered().forEach(function (t) {
    var x = v[t[0]];
    if (hidden.indexOf(t[0]) >= 0 || (t[0] === 'power' && v.powerKW != null)) return;
    if ($('econetOn').checked && (t[0] === 'power' || CARDS.some(function (c) { return c.slice(1).some(function (r) { return r[1] === t[0]; }); }))) return;
    var row = document.createElement('div'), icon = document.createElement('span'), a = document.createElement('dt'), b = document.createElement('dd');
    row.dataset.k = t[0];
    if (x == null) return; // co regulátor neposílá, to se nezobrazuje
    icon.textContent = t[0] === 'source' ? (x.indexOf('dřevo') === 0 ? '🌲' : '🌰') : t[1];
    a.textContent = t[2];
    b.textContent = typeof x === 'boolean' ? (x ? 'běží' : 'stojí') : x + (t[3] || '');
    if (x === true) row.className = 'on';
    if (t[0] !== 'state' && t[0] !== 'source') {
      row.tabIndex = 0; row.setAttribute('role', 'button'); a.textContent += ' 📈';
      row.onclick = function () { toggle(graphs, t[0], 'graphs'); };
      row.onkeydown = function (e) { if (e.key === 'Enter') row.onclick(); };
      if (graphs.indexOf(t[0]) >= 0) row.className += ' chosen';
    }
    place(row, t[0], icon, a, b);
  });
  charts();
  runChart();
  list('alarms', d.alarms.map(function (a) { return 'Kód ' + a.code + ' od ' + a.fromDate; }), 'Žádný aktivní alarm');
  list('history', d.history.map(function (h) { return new Date(h.t).toLocaleString('cs-CZ') + ': ' + h.title + ', ' + h.body; }), 'Zatím nic');
  if (!filled) { filled = true; form(d.settings); }
}
function form(s) {
  Object.keys(fields).forEach(function (k) {
    var l = document.createElement('label'), i = document.createElement('input');
    l.textContent = fields[k]; i.name = k;
    if (typeof s[k] === 'boolean') { i.type = 'checkbox'; i.checked = s[k]; } else { i.type = 'number'; i.min = 0; i.value = s[k]; }
    l.appendChild(i); $('settings').appendChild(l);
  });
  var b = document.createElement('button'), hint = document.createElement('p');
  b.textContent = 'Uložit nastavení'; hint.textContent = 'Hodnota 0 upozornění vypne.';
  $('settings').append(hint, b);
}
function say(t) { $('msg').textContent = t; }
function refresh(body, ok) { return api(body).then(function (d) { render(d); say(ok || ''); }).catch(function (e) { say(e.message); }); }

$('login').onsubmit = function (e) { e.preventDefault(); pass = $('pass').value; localStorage.setItem('ka.pass', pass); refresh(); };
$('settings').onsubmit = function (e) {
  e.preventDefault(); var s = {};
  Array.from($('settings').querySelectorAll('input')).forEach(function (i) { s[i.name] = i.type === 'checkbox' ? i.checked : Number(i.value); });
  refresh({ settings: s }, 'Nastavení uloženo.');
};
$('now').onclick = function () { toggle(graphs, 'run', 'graphs'); };
['od', 'do'].forEach(function (id) {
  $(id).oninput = function () {
    var base = Date.now() - DAY, a = Number($('od').value), b = Number($('do').value);
    // mezi začátkem a koncem nejméně 15 minut
    if (b - a < 3) { if (id === 'od') a = Math.min(a, 285); b = Math.max(b, a + 3); if (b > 288) b = 288; if (b - a < 3) a = b - 3; }
    custom = { from: base + a * 300000, to: base + b * 300000 };
    redraw();
  };
});
$('step').oninput = function () { var m = STEPS[Number($('step').value)]; step = m * 60000; $('stepText').textContent = m ? m + ' min' : 'automaticky'; redraw(); };
$('ranges').onclick = function (e) { if (e.target.dataset.h) { hours = Number(e.target.dataset.h); custom = null; redraw(); } };
$('test').onclick = function () { refresh({ test: true }, 'Test odeslán.'); };
$('notify').onclick = async function () {
  try {
    if (await Notification.requestPermission() !== 'granted') throw new Error('Oznámení nejsou povolená.');
    var reg = await navigator.serviceWorker.ready;
    var raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
    var sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, function (c) { return c.charCodeAt(0); }) });
    refresh({ subscribe: sub.toJSON() }, 'Upozornění zapnuta.');
  } catch (e) { say('Nepodařilo se zapnout: ' + e.message); }
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
var themes = ['auto', 'light', 'dark'], theme = localStorage.getItem(P + 'theme') || 'auto';
function applyTheme() {
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', theme);
  $('theme').textContent = { auto: '🌓 Podle systému', light: '☀️ Světlý', dark: '🌙 Tmavý' }[theme];
}
$('theme').onclick = function () { theme = themes[(themes.indexOf(theme) + 1) % 3]; localStorage.setItem(P + 'theme', theme); applyTheme(); };
applyTheme();

// automatická aktualizace: každých 15 s, a hned po návratu na stránku
var eco = localStorage.getItem(P + 'eco') === '1', samplesAt = 0, autoAt = 0;
$('eco').checked = eco;
$('eco').onchange = function () { eco = $('eco').checked; localStorage.setItem(P + 'eco', eco ? '1' : '0'); auto(); };
function auto() { if (profile && pass && !document.hidden) { autoAt = Date.now(); refresh(); } }
auto();
setInterval(function () { if (!eco || Date.now() - autoAt >= 59000) auto(); }, 15000);
document.addEventListener('visibilitychange', auto);
window.addEventListener('online', auto);
window.addEventListener('resize', function () { if (last) { charts(); runChart(); } });

var prompt_;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt_ = e; $('install').hidden = false; });
$('install').onclick = function () { if (prompt_) prompt_.prompt(); prompt_ = null; $('install').hidden = true; };
window.addEventListener('appinstalled', function () { $('install').hidden = true; });

// už přihlášený telefon se po aktualizaci spáruje se svým nastavením sám
if (profile && pass && 'serviceWorker' in navigator && window.PushManager) navigator.serviceWorker.ready
  .then(function (reg) { return reg.pushManager.getSubscription(); })
  .then(function (sub) { if (sub) refresh({ subscribe: sub.toJSON() }); });

// schéma jde skrýt, telefon si to pamatuje
$('schema').open = localStorage.getItem(P + 'schema') !== '0';
$('schema').addEventListener('toggle', function () { localStorage.setItem(P + 'schema', $('schema').open ? '1' : '0'); });

// ruční obnovení: stáhne ze serveru hodnoty i data pro grafy
$('reload').onclick = function () {
  var b = $('reload');
  b.disabled = true; b.textContent = '⏳ Načítám…';
  samplesAt = 0; autoAt = Date.now();
  refresh().then(function () { b.disabled = false; b.textContent = '🔄 Aktualizovat'; });
};


$('resetOrder').onclick = function () { order = []; localStorage.removeItem(P + 'order'); orderAt = Date.now(); $('pick').textContent = ''; if (last) render(last); refresh({ order: [] }); };

// výběr a přepnutí profilu
function chooseProfile(id) { localStorage.setItem('ka.profile', id); location.reload(); }
PROFILES.forEach(function (p) {
  var b = document.createElement('button'); b.type = 'button'; b.textContent = p[1]; b.onclick = function () { chooseProfile(p[0]); };
  $('profileButtons').appendChild(b);
  var o = document.createElement('option'); o.value = p[0]; o.textContent = '👤 ' + p[1]; $('profile').appendChild(o);
});
$('profile').value = profile || '';
$('profile').style.display = profile ? '' : 'none';
$('profile').onchange = function () { chooseProfile($('profile').value); };
if (!profile) { $('login').hidden = true; $('profiles').hidden = false; }

// přehled jako v ecoNET: každá karta je [název, [ikona, klíč, jednotka, popisek, desetinná místa], ...]
var CARDS = [['Režim kotle', ['', 'state', '']], ['Výkon kotle', ['⚡', 'powerKW', 'kW', '', 1]], ['Hladina paliva', ['⛽', 'fuel', '%', 'Palivo']],
  ['Spotřeba paliva', ['⚙️', 'fuelFlow', 'kg/h', 'Podavač', 1]], ['Plamen', ['🔥', 'flame', '%', 'Plamen']],
  ['Teplota spalin', ['🌡️', 'flue', '°C', 'Aktuální', 1]], ['Lambda, hladina kyslíku', ['', 'lambdaSet', '%', 'Nastaveno', 1], ['', 'lambda', '%', 'Aktuální', 1]],
  ['Teplota kotle', ['🌡️', 'setTemp', '°C', 'Nastavená'], ['🌡️', 'temp', '°C', 'Aktuální', 1]], ['Teplota podavače', ['🌡️', 'feederTemp', '°C', 'Aktuální', 1]],
  ['Odtahový ventilátor', ['🌀', 'exhaustOn', '', 'Ventilátor']]];
function econet(v) {
  // při topení dřevem kotel kW neposílá, ale výkon v % ano
  CARDS[1] = ['Výkon kotle', v.powerKW == null && v.power != null ? ['⚡', 'power', '%', 'Výkon'] : ['⚡', 'powerKW', 'kW', '', 1]];
  CARDS[CARDS.length - 1] = ['Odtahový ventilátor', v.exhaust != null ? ['🌀', 'exhaust', '%', 'Ventilátor'] : ['🌀', 'exhaustOn', '', 'Ventilátor']];
  var on = localStorage.getItem(P + 'econet') === '1', box = $('econet');
  $('econetOn').checked = on; box.hidden = !on; box.textContent = '';
  if (!on) return;
  var el = function (tag, cls, text) { var e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  // Při topení dřevem skryjeme pouze údaje určené pro peletový podavač.
  // Režim určujeme z aktuálního stavu i zdroje paliva, protože některé
  // regulátory posílají jen jednu z těchto hodnot.
  var woodText = [v.state, v.source].filter(function (x) { return x != null; }).join(' ').toLocaleLowerCase('cs-CZ');
  var woodMode = /dřevo|drevo|wood/.test(woodText);
  var woodOnlyHidden = ['Hladina paliva', 'Spotřeba paliva', 'Teplota podavače'];
  CARDS.forEach(function (c) {
    if (woodMode && woodOnlyHidden.indexOf(c[0]) >= 0) return;
    if (c.slice(1).every(function (r) { return v[r[1]] == null; })) return;
    var card = el('div', 'ec', '');
    c.slice(1).forEach(function (r) {
      var x = v[r[1]], line = el('div', 'ev', ''), num = el('div', r[1] === 'state' ? 'es' : 'en', x == null ? '---' : typeof x === 'boolean' ? (x ? 'běží' : 'stojí') : r[4] && typeof x === 'number' ? x.toFixed(r[4]) : x);
      if (x != null && r[2]) num.append(el('sup', '', r[2]));
      if (r[3]) num.append(el('small', '', r[3]));
      if (r[0]) line.append(el('span', '', r[0]));
      line.append(num); card.append(line);
      if (r[1] !== 'state' && !document.body.classList.contains('simple-mode')) card.append(spark(r[1], r[2]));
      if (x != null && r[1] !== 'state' && tiles.some(function (t) { return t[0] === r[1]; })) {
        line.tabIndex = 0; line.setAttribute('role', 'button'); line.style.cursor = 'pointer';
        if (graphs.indexOf(r[1]) >= 0) line.style.outline = '2px solid var(--hot)';
        line.onclick = function () {
          toggle(graphs, r[1], 'graphs');
          var big = $('charts').querySelector('[data-k="' + r[1] + '"]');
          if (big) big.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        line.onkeydown = function (e) { if (e.key === 'Enter') line.onclick(); };
      }
    });
    card.append(el('p', '', c[0])); $('econet').append(card);
  });
}
$('econetOn').onchange = function () { localStorage.setItem(P + 'econet', this.checked ? '1' : '0'); if (last) render(last); };
// malý graf přímo v kartě za zvolené období
function spark(k, unit) {
  var w = period(), data = last.samples.filter(function (s) { return s.t >= w.from && s.t <= w.to && s[k] != null; });
  var box = document.createElement('div'); box.className = 'spark';
  if (!data.length) { box.textContent = 'graf: zatím nejsou data'; return box; }
  var v = data.map(function (s) { return s[k]; }), min = Math.min.apply(null, v), max = Math.max.apply(null, v), prev = 0, path = '';
  var marks = scale(min, max, 2), lo = marks[0], hi = marks[marks.length - 1];
  var Y = function (n) { return 36 - (n - lo) / (hi - lo) * 32; };
  data.forEach(function (s) {
    var x = (s.t - w.from) / w.span * 100, y = Y(s[k]);
    path += (s.t - prev > 720000 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(1) + 'h.1';
    prev = s.t;
  });
  box.innerHTML = '<div class="plot"><svg viewBox="0 0 100 40" preserveAspectRatio="none">' +
    marks.map(function (n) { return '<line x1="0" x2="100" y1="' + Y(n) + '" y2="' + Y(n) + '" vector-effect="non-scaling-stroke"/>'; }).join('') +
    '<path vector-effect="non-scaling-stroke" d="' + path + '"/></svg>' +
    marks.map(function (n) { return '<span style="top:' + Y(n) * 2.5 + '%">' + n + ' ' + unit + '</span>'; }).join('') + '</div>';
  var range = document.createElement('small'); range.textContent = 'min ' + min + ' ' + unit + ', max ' + max + ' ' + unit; box.append(range);
  return box;
}

// přepínač velikosti: větší původní formát (výchozí) nebo kompaktní, pamatuje se na zařízení
function size(big) {
  $('compact').disabled = big;
  document.body.classList.toggle('simple-mode', !big);
  $('size').textContent = big ? 'Zjednodušit zobrazení' : 'Plné zobrazení';
  $('size').onclick = function () { localStorage.setItem('ka.big', big ? '0' : '1'); size(!big); if (last) render(last); };
}
size(localStorage.getItem('ka.big') !== '0');

// Celkové měřítko uživatelského rozhraní; ukládá se pouze v tomto prohlížeči.
function applyUiScale(value) {
  var n = Math.max(80, Math.min(120, Number(value) || 100));
  // Měřítko přes kořenovou velikost písma: zvětšuje i ikony (emoji),
  // protože jejich velikosti jsou definované v rem.
  document.documentElement.style.fontSize = n + '%';
  $('uiScale').value = String(n);
  $('uiScaleValue').textContent = n + ' %';
}
var savedUiScale = Number(localStorage.getItem('ka.uiScale')) || 100;
applyUiScale(savedUiScale);
$('uiScale').oninput = function () {
  applyUiScale(this.value);
  localStorage.setItem('ka.uiScale', this.value);
};
// kulaté hodnoty pro vodorovné čáry grafu, zhruba "count" dílků
function scale(min, max, count) {
  if (min === max) { max = min + 1; if (min > 0) min -= 1; }
  var raw = (max - min) / count, p = Math.pow(10, Math.floor(Math.log10(raw)));
  var d = p * [1, 2, 5, 10].find(function (m) { return m * p >= raw; });
  var out = [], last = Math.ceil(max / d - 1e-9);
  for (var i = Math.floor(min / d + 1e-9); i <= last; i++) out.push(Math.round(i * d * 1000) / 1000);
  return out;
}
