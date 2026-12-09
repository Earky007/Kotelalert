const { load, save, addSample } = require('../lib/store');
const { send, evaluate } = require('../lib/alerts');

// POST = data od domácího programu, GET ?key= = kontrola výpadku (cron)
module.exports = async (req, res) => {
  const token = process.env.AGENT_TOKEN;
  if (!token || (req.headers['x-token'] || req.query.key) !== token) return res.status(401).json({ error: 'token' });
  const { cfg, run } = await load();
  if (req.method === 'POST' && req.body && req.body.ok) {
    run.values = req.body.values || {};
    run.seen = Date.now();
    const alarms = req.body.alarms || [];
    const latest = alarms[0] ? alarms[0].fromDate + ' ' + alarms[0].code : '';
    // při prvním spojení se staré alarmy neposílají
    if (cfg.settings.alarm && latest && run.lastAlarm !== undefined && latest !== run.lastAlarm) {
      const body = 'Kód ' + alarms[0].code + ', od ' + alarms[0].fromDate;
      run.history.unshift({ t: Date.now(), title: 'Alarm regulátoru', body });
      await send(cfg, 'Alarm regulátoru', body);
    }
    run.lastAlarm = latest;
    if (run.seen - (run.sampled || 0) >= 295000) {
      const s = { t: run.seen };
      for (const k in run.values) if (['number', 'boolean'].includes(typeof run.values[k]) && k !== 'mode') s[k] = Number(run.values[k]);
      await addSample(s);
      run.sampled = run.seen;
    }
    run.alarms = alarms.filter(a => !a.toDate);
  }
  await evaluate(cfg, run);
  await save('run', run);
  res.status(200).json({ ok: true });
};
