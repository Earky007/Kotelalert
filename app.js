var $ = function (id) { return document.getElementById(id); };
var pass = localStorage.getItem('ka.pass') || '', key, filled = false;
var fields = { alarm: 'Alarmy regulátoru', high: 'Vysoká teplota od (°C)', critical: 'Kritická teplota od (°C)', low: 'Nízká teplota do (°C)',
  fuel: 'Palivo pod (%)', offline: 'Nedostupný po (min)', repeat: 'Opakovat kritické po (min)', quiet: 'V noci jen kritické',
  supervision: 'Přechod do udržování', source: 'Změna paliva (pelety / dřevo)', start: 'Roztápění a provoz', stop: 'Zastavení a dohořívání' };
var names = { state: 'Stav kotle', source: 'Topí na', water: 'Teplá voda (°C)', flue: 'Spaliny (°C)', outside: 'Venku (°C)', fuel: 'Palivo (%)', fan: 'Ventilátor', pump: 'Čerpadlo' };

async function api(body) {
  var r = await fetch('/api/status', { method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: { 'x-password': pass, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 401 ? 'Špatné heslo.' : 'Chyba serveru ' + r.status + '. Zkontrolujte nastavení Vercelu.');
  return r.json();
}
function list(id, items, empty) {
  $(id).textContent = '';
  (items.length ? items : [empty]).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; $(id).appendChild(li); });
}
function render(d) {
  $('login').hidden = true; $('app').hidden = false; key = d.key;
  var v = d.values; var old = !d.seen || Date.now() - d.seen > d.settings.offline * 60000;
  $('state').textContent = !d.seen ? 'Čekám na první data z domova' : old ? 'Kotel není dostupný' : 'Kotel online';
  $('head').className = old || d.alarms.length ? 'bad' : '';
  $('temp').textContent = v.temp == null ? '--' : v.temp;
  $('updated').textContent = d.seen ? 'Data z ' + new Date(d.seen).toLocaleString('cs-CZ') : '';
  $('values').textContent = '';
  Object.keys(names).forEach(function (k) {
    if (v[k] == null) return;
    var row = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = names[k]; b.textContent = typeof v[k] === 'boolean' ? (v[k] ? 'běží' : 'stojí') : v[k];
    row.append(a, b); $('values').appendChild(row);
  });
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
if (pass) refresh();
setInterval(function () { if (pass) refresh(); }, 30000);
