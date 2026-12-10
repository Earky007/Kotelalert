const { load, save, DEF, samples, PROFILES } = require('../lib/store');
const { send } = require('../lib/alerts');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const pass = process.env.APP_PASSWORD;
  if (!pass || req.headers['x-password'] !== pass) return res.status(401).json({ error: 'heslo' });
  const { cfg, run } = await load();
  const id = String(req.headers['x-device'] || '');
  if (!/^[a-z0-9-]{8,40}$/.test(id)) return res.status(400).json({ error: 'zařízení' });
  const b = (req.method === 'POST' && req.body) || {};
  const isNew = !cfg.devices[id];
  if (isNew) cfg.devices[id] = { settings: {} };
  const dev = cfg.devices[id];
  dev.used = Date.now();
  if (b.settings) for (const k in DEF) {
    const x = b.settings[k];
    if (typeof x === typeof DEF[k]) dev.settings[k] = x;
  }
  // pořadí dlaždic má každý profil vlastní
  if (Array.isArray(b.order)) dev.order = b.order.filter(k => typeof k === 'string' && /^[A-Za-z]{1,20}$/.test(k)).slice(0, 40);
  let changed = false;
  if (b.subscribe && String(b.subscribe.endpoint).startsWith('https://')) {
    const ep = b.subscribe.endpoint;
    // oznámení na tomto telefonu patří právě zvolenému profilu: ostatním profilům se z něj odebere
    for (const k in cfg.devices) if (k !== id && cfg.devices[k].sub && cfg.devices[k].sub.endpoint === ep) {
      if (k.startsWith('profil-')) delete cfg.devices[k].sub;
      else { if (!Object.keys(dev.settings).length) dev.settings = Object.assign({}, cfg.devices[k].settings); delete cfg.devices[k]; }  // zařízení z doby před profily
      changed = true;
    }
    if (!dev.sub || dev.sub.endpoint !== ep || JSON.stringify(dev.sub.keys) !== JSON.stringify(b.subscribe.keys)) { dev.sub = b.subscribe; changed = true; }
  }
  // nejvýš 15 zařízení, nejdřív mizí nepoužívaná bez upozornění
  const ids = Object.keys(cfg.devices).filter(k => k !== id)
    .sort((x, y) => (!!cfg.devices[x].sub - !!cfg.devices[y].sub) || (cfg.devices[x].used || 0) - (cfg.devices[y].used || 0));
  while (Object.keys(cfg.devices).length > 15) delete cfg.devices[ids.shift()];
  if (isNew || b.settings || changed || b.order) await save('cfg', cfg);
  if (b.test) {
    if (!dev.sub) return res.status(409).json({ error: 'bez upozornění' });
    await send(dev.sub, 'Test Kotelalert' + (PROFILES[id] ? ' · ' + PROFILES[id] : ''), 'Upozornění fungují.');
  }
  const mine = (run.dev || {})[id];
  let historySamples = null;
  let sampleError = false;
  if ((req.query || {}).samples !== '0') {
    try {
      historySamples = await samples();
    } catch (e) {
      // Historie grafu nesmí shodit celý web. Aktuální hodnoty se zobrazí i
      // když je Redis seznam vzorků dočasně nedostupný nebo poškozený.
      console.error('Načtení vzorků selhalo:', e);
      historySamples = [];
      sampleError = true;
    }
  }
  res.status(200).json({ values: run.values, seen: run.seen, alarms: run.alarms || [], history: mine ? mine.history : [],
    samples: historySamples,
    sampleError,
    settings: Object.assign({}, cfg.settings, dev.settings), order: dev.order || cfg.order || [], notify: !!dev.sub, key: process.env.VAPID_PUBLIC });
};
