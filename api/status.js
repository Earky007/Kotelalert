const { load, save, DEF, samples } = require('../lib/store');
const { send } = require('../lib/alerts');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const pass = process.env.APP_PASSWORD;
  if (!pass || req.headers['x-password'] !== pass) return res.status(401).json({ error: 'heslo' });
  const { cfg, run } = await load();
  if (req.method === 'POST') {
    const b = req.body || {};
    if (b.settings) for (const k in DEF) {
      const x = b.settings[k];
      if (typeof x === typeof DEF[k]) cfg.settings[k] = x;
    }
    if (b.subscribe && String(b.subscribe.endpoint).startsWith('https://'))
      cfg.subs = cfg.subs.filter(s => s.endpoint !== b.subscribe.endpoint).concat(b.subscribe).slice(-10);
    if (b.settings || b.subscribe) await save('cfg', cfg);
    if (b.test) await send(cfg, 'Test Kotelalert', 'Upozornění fungují.');
  }
  res.status(200).json({ values: run.values, seen: run.seen, alarms: run.alarms || [], history: run.history, samples: (req.query || {}).samples === '0' ? null : await samples(),
    settings: cfg.settings, key: process.env.VAPID_PUBLIC });
};
