const { load, save, DEF, samples } = require('../lib/store');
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
  if (b.subscribe && String(b.subscribe.endpoint).startsWith('https://')) {
    // stejný telefon pod starým označením: převezme se jeho nastavení
    for (const k in cfg.devices) if (k !== id && cfg.devices[k].sub && cfg.devices[k].sub.endpoint === b.subscribe.endpoint) delete cfg.devices[k];
    dev.sub = b.subscribe;
  }
  // nejvýš 15 zařízení, nejdřív mizí nepoužívaná bez upozornění
  const ids = Object.keys(cfg.devices).filter(k => k !== id)
    .sort((x, y) => (!!cfg.devices[x].sub - !!cfg.devices[y].sub) || (cfg.devices[x].used || 0) - (cfg.devices[y].used || 0));
  while (Object.keys(cfg.devices).length > 15) delete cfg.devices[ids.shift()];
  if (isNew || b.settings || b.subscribe) await save('cfg', cfg);
  if (b.test) {
    if (!dev.sub) return res.status(409).json({ error: 'bez upozornění' });
    await send(dev.sub, 'Test Kotelalert', 'Upozornění fungují.');
  }
  const mine = (run.dev || {})[id];
  res.status(200).json({ values: run.values, seen: run.seen, alarms: run.alarms || [], history: mine ? mine.history : [],
    samples: (req.query || {}).samples === '0' ? null : await samples(),
    settings: Object.assign({}, cfg.settings, dev.settings), key: process.env.VAPID_PUBLIC });
};
