const push = require('web-push');
const { load, save, PROFILES } = require('./store');

const MODES = ['Vypnuto', 'Stop', 'Roztápění', 'Provoz', 'Udržování', 'Pozastaveno', 'Čištění', 'Dohořívání', 'Alarm',
  'Ruční režim', 'Odzátkování', 'Jiný', 'Stabilizace', 'Profuk', 'Kontrola plamene', 'Ztráta plamene', 'Prevence',
  'Provoz na roštu', 'Udržování na roštu', 'Kalibrace', 'Údržba', 'Dohoření', 'Kominík', 'Topení', 'Stav dvířek nezjištěn', 'Chlazení', 'Bezpečný režim'];

// stav kotle a palivo se odvozují z režimu (17, 18 = rošt)
function derive(run) {
  const m = run.values.mode;
  if (typeof m !== 'number' && run.values.door !== 1) return;
  const x = run.values;
  // Dvířka mají přednost před běžným režimem. Nikdy je nepřepisuj názvem jiného režimu.
  // Stáložár: regulátor hlásí Pozastaveno (5) + hlášení 84. Kotel přitom topí na dřevo, hořák stojí.
  const stalo = x.stalozar === 1 && m !== 8 && m !== 15;
  if (x.door === 1) {
    x.state = 'Otevřená dvířka';
  } else if (stalo) {
    x.state = 'Stáložár';
  } else if (x.door === 0) {
    // Výslovně zavřená dvířka mají přednost i před režimem 24.
    x.state = m === 24 ? 'Dvířka zavřená' : (MODES[m] || 'Režim ' + m);
  } else {
    // Režim 24 sám o sobě nepotvrzuje otevřená dvířka.
    x.state = m === 24 ? 'Stav dvířek nezjištěn' : (MODES[m] || 'Režim ' + m);
  }
  if (typeof m !== 'number') return;
  const active = (m >= 2 && m <= 4) || m === 12;
  // pelety: běží šnek, zapalovač nebo foukací ventilátor; dřevo: běží jen odtahový ventilátor
  const pellets = x.feeder || x.lighter || x.fan || x.fuelFlow > 0;
  const source = m === 17 || m === 18 ? 'dřevo (rošt)' : stalo ? 'dřevo' : !active ? run.source
    : pellets ? 'pelety' : x.exhaustOn ? 'dřevo' : run.source;
  if (source) run.values.source = run.source = source;
}
function modeChange(s, run, st, log) {
  const m = run.values.mode, source = run.source, name = run.values.state;
  if (typeof m !== 'number') return;
  const sz = run.values.stalozar === 1 && m !== 8 && m !== 15;
  if (st.stalozar !== undefined && sz !== st.stalozar && run.values.door !== 1 && s.stalozar)
    log(sz ? 'Stáložár' : 'Konec stáložáru', sz ? 'Kotel topí na dřevo, hořák je vypnutý.' : 'Nový stav kotle: ' + name, false);
  st.stalozar = sz;
  if (st.mode !== undefined && m !== st.mode && run.values.door !== 1) {
    if (s.source && st.source && source !== st.source) log('Změna paliva', 'Kotel nyní topí: ' + source, false);
    if (s.supervision && (m === 4 || m === 18 || m === 20)) log('Stav kotle', name, false);
    if (s.start && (m === 2 || m === 3 || m === 17)) log('Stav kotle', name, false);
    if (s.stop && (m === 0 || m === 1 || (m === 5 && !sz) || m === 7)) log('Stav kotle', name, false);
    if (s.alarm && (m === 8 || m === 15)) log('Porucha kotle', name, true);
  }
  st.mode = m;
  st.source = source;
}

// vrátí true, pokud odběr už neexistuje
async function send(sub, title, body) {
  if (!sub || !process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return false;
  push.setVapidDetails('https://github.com/Earky007/Kotelalert', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  try { await push.sendNotification(sub, JSON.stringify({ title, body }), { TTL: 3600, urgency: 'high' }); }
  catch (e) { console.error(e.message); return e.statusCode === 404 || e.statusCode === 410; }
  return false;
}

function check(s, run, st, newAlarm) {
  const v = run.values, now = Date.now(), out = [];
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Prague' }).format(now));
  const night = s.quiet && (hour >= 22 || hour < 6);
  const log = (title, body, critical) => {
    st.history = [{ t: now, title, body }].concat(st.history).slice(0, 30);
    if (critical || !night) out.push([title, body]);
  };
  const rule = (id, on, title, body, critical) => {
    const a = st.active[id];
    if (on && !a) { st.active[id] = { title, sent: now }; log(title, body, critical); }
    else if (on && critical && s.repeat > 0 && now - a.sent >= s.repeat * 60000) { a.sent = now; out.push([title, body]); }
    else if (!on && a) { delete st.active[id]; log('Zase v pořádku', a.title, false); }
  };
  if (newAlarm && s.alarm) {
    // Kód 0 se na některých regulátorech objeví po návratu napájení.
    // Pro uživatele je užitečnější zobrazit přímo výpadek elektřiny.
    if (/^Kód\s*0(?:,|\s)/.test(newAlarm)) log('Výpadek elektřiny', 'Regulátor hlásí výpadek napájení: ' + newAlarm, true);
    else log('Alarm regulátoru', newAlarm, true);
  }
  const offline = run.seen > 0 && now - run.seen > s.offline * 60000;
  rule('offline', s.offline > 0 && offline, 'Kotel není dostupný', 'Nepřicházejí data z ecoNET300.', true);
  if (!offline) {
    modeChange(s, run, st, log);
    const t = v.temp, known = typeof t === 'number';
    if (known) {
      rule('critical', s.critical > 0 && t >= s.critical, 'Kritická teplota kotle', t + ' °C', true);
      rule('high', s.high > 0 && t >= s.high && !(s.critical > 0 && t >= s.critical), 'Vysoká teplota kotle', t + ' °C', false);
      rule('low', s.low > 0 && t <= s.low, 'Nízká teplota kotle', t + ' °C', false);
    }
    // dvířka: otevřená déle než 2 min, pak upozornění každých 30 s (kritické, platí i v noci)
    if (s.door && (v.door === 1 || v.door === 0)) {
      if (v.door === 1) {
        if (!st.doorSince) st.doorSince = now;
        const open = now - st.doorSince;
        if (open >= 120000 && (!st.doorSent || now - st.doorSent >= 30000)) {
          const first = !st.doorSent;
          st.doorSent = now;
          const body = 'Dvířka kotle jsou otevřená už ' + Math.floor(open / 60000) + ' min.';
          if (first) log('Otevřená dvířka', body, true); else out.push(['Otevřená dvířka', body]);
        }
      } else if (st.doorSince) {
        if (st.doorSent) log('Zase v pořádku', 'Dvířka kotle jsou zavřená.', false);
        delete st.doorSince; delete st.doorSent;
      }
    }
    // na dřevo a ve stáložáru se pelety nespotřebovávají, upozornění na palivo se tehdy neposílá (aktivní se ukončí)
    if (typeof v.fuel === 'number') {
      const wood = String(v.source).startsWith('dřevo') || v.stalozar === 1;
      rule('fuel', !wood && s.fuel > 0 && v.fuel <= s.fuel, 'Dochází palivo', v.fuel + ' %', false);
    }
  }
  return out;
}
// každé zařízení má vlastní limity, stav upozornění i historii
async function evaluate(cfg, run, newAlarm) {
  derive(run);
  const old = run.dev || {}, dead = [];
  run.dev = {};
  await Promise.all(Object.entries(cfg.devices).map(async ([id, d]) => {
    const st = run.dev[id] = old[id] || { active: {}, history: [] };
    const s = Object.assign({}, cfg.settings, d.settings);
    for (const [title, text] of check(s, run, st, newAlarm))
      if (await send(d.sub, PROFILES[id] ? title + ' · ' + PROFILES[id] : title, text)) { dead.push(id); break; }
  }));
  if (dead.length) {
    const fresh = (await load()).cfg;
    dead.forEach(id => { if (fresh.devices[id]) delete fresh.devices[id].sub; });
    await save('cfg', fresh);
  }
}
module.exports = { send, evaluate };
