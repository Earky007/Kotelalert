const push = require('web-push');
const { save } = require('./store');

const MODES = ['Vypnuto', 'Stop', 'Roztápění', 'Provoz', 'Udržování', 'Pozastaveno', 'Čištění', 'Dohořívání', 'Alarm',
  'Ruční režim', 'Odzátkování', 'Jiný', 'Stabilizace', 'Profuk', 'Kontrola plamene', 'Ztráta plamene', 'Prevence',
  'Provoz na roštu', 'Udržování na roštu', 'Kalibrace', 'Údržba', 'Dohoření', 'Kominík', 'Topení', 'Otevřená dvířka', 'Chlazení', 'Bezpečný režim'];

// stav kotle a změny režimu; palivo se odvozuje z režimu (17, 18 = rošt)
function modeChange(s, run, log) {
  const m = run.values.mode;
  if (typeof m !== 'number') return;
  const name = MODES[m] || 'Režim ' + m;
  const source = m === 17 || m === 18 ? 'dřevo (rošt)' : m >= 2 && m <= 4 ? 'pelety' : run.source;
  run.values.state = name;
  if (source) run.values.source = source;
  if (run.mode !== undefined && m !== run.mode) {
    if (s.source && run.source && source !== run.source) log('Změna paliva', 'Kotel nyní topí: ' + source, false);
    if (s.supervision && (m === 4 || m === 18 || m === 20)) log('Stav kotle', name, false);
    if (s.start && (m === 2 || m === 3 || m === 17)) log('Stav kotle', name, false);
    if (s.stop && (m === 0 || m === 1 || m === 5 || m === 7)) log('Stav kotle', name, false);
    if (s.alarm && (m === 8 || m === 15)) log('Porucha kotle', name, true);
  }
  run.mode = m;
  run.source = source;
}

async function send(cfg, title, body) {
  if (!cfg.subs.length || !process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return;
  push.setVapidDetails('https://github.com/Earky007/Kotelalert', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  const dead = [];
  await Promise.all(cfg.subs.map(s => push.sendNotification(s, JSON.stringify({ title, body }), { TTL: 3600, urgency: 'high' })
    .catch(e => { if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint); else console.error(e.message); })));
  if (dead.length) { cfg.subs = cfg.subs.filter(s => !dead.includes(s.endpoint)); await save('cfg', cfg); }
}

async function evaluate(cfg, run) {
  const s = cfg.settings, v = run.values, now = Date.now(), out = [];
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Prague' }).format(now));
  const night = s.quiet && (hour >= 22 || hour < 6);
  const log = (title, body, critical) => {
    run.history = [{ t: now, title, body }].concat(run.history).slice(0, 50);
    if (critical || !night) out.push([title, body]);
  };
  const rule = (id, on, title, body, critical) => {
    const a = run.active[id];
    if (on && !a) { run.active[id] = { title, sent: now }; log(title, body, critical); }
    else if (on && critical && s.repeat > 0 && now - a.sent >= s.repeat * 60000) { a.sent = now; out.push([title, body]); }
    else if (!on && a) { delete run.active[id]; log('Zase v pořádku', a.title, false); }
  };
  const offline = run.seen > 0 && now - run.seen > s.offline * 60000;
  rule('offline', s.offline > 0 && offline, 'Kotel není dostupný', 'Nepřicházejí data z ecoNET300.', true);
  if (!offline) {
    modeChange(s, run, log);
    const t = v.temp, known = typeof t === 'number';
    if (known) {
      rule('critical', s.critical > 0 && t >= s.critical, 'Kritická teplota kotle', t + ' °C', true);
      rule('high', s.high > 0 && t >= s.high && !(s.critical > 0 && t >= s.critical), 'Vysoká teplota kotle', t + ' °C', false);
      rule('low', s.low > 0 && t <= s.low, 'Nízká teplota kotle', t + ' °C', false);
    }
    if (typeof v.fuel === 'number') rule('fuel', s.fuel > 0 && v.fuel <= s.fuel, 'Dochází palivo', v.fuel + ' %', false);
  }
  for (const [title, body] of out) await send(cfg, title, body);
}
module.exports = { send, evaluate };
