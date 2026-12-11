const { load, save, addSample } = require('../lib/store');
const { evaluate } = require('../lib/alerts');

// POST = data od domácího programu, GET ?key= = kontrola výpadku (cron)
module.exports = async (req, res) => {
  const token = process.env.AGENT_TOKEN;
  if (!token || (req.headers['x-token'] || req.query.key) !== token) return res.status(401).json({ error: 'token' });
  const { cfg, run } = await load();
  let newAlarm;
  if (req.method === 'POST' && req.body && req.body.ok) {
    run.values = req.body.values || {};
    const v = run.values;
    // lambda chodí v desetinách procenta, 255 = nenastaveno
    if (typeof v.lambda === 'number') v.lambda /= 10;
    if (v.lambdaSet === 255) delete v.lambdaSet; else if (typeof v.lambdaSet === 'number') v.lambdaSet /= 10;
    // kyslík z regParamsData je už v %, bez dělení
    if (typeof v.oxygen === 'number') { v.lambda = v.oxygen; delete v.oxygen; }
    // na dřevo hlásí regulátor 0 kW, ale výkon v % posílá
    if (v.powerKW === 0 && v.power > 0) delete v.powerKW;
    run.seen = Date.now();
    const alarms = req.body.alarms || [];
    const latest = alarms[0] ? alarms[0].fromDate + ' ' + alarms[0].code : '';
    // při prvním spojení se staré alarmy neposílají
    if (latest && run.lastAlarm !== undefined && latest !== run.lastAlarm) newAlarm = 'Kód ' + alarms[0].code + ', od ' + alarms[0].fromDate;
    run.lastAlarm = latest;
    run.alarms = alarms.filter(a => !a.toDate);
  }
  await evaluate(cfg, run, newAlarm);
  if (req.method === 'POST' && req.body && req.body.ok) {
    // r: 0 nejede, 1 pelety, 2 dřevo, 3 udržování, 4 stáložár
    const m = run.values.mode, wood = String(run.values.source).startsWith('dřevo');
    const r = run.values.stalozar === 1 && m !== 8 && m !== 15 ? 4 : m === 17 ? 2 : [4, 18, 20].includes(m) ? 3 : [2, 3, 12].includes(m) ? (wood ? 2 : 1) : m === 23 ? (wood ? 2 : 1) : 0;
    // čerpadla: změna stavu topení nebo vody (zapnuto/vypnuto)
    const pp = (run.values.pump ? 1 : 0) + (run.values.pumpWater ? 2 : 0);
    const pumpChanged = run.pp !== undefined && pp !== run.pp;
    run.pp = pp;
    // vzorek každých 5 minut a navíc při každé změně chodu nebo čerpadel
    // Nejdřív uložíme aktuální stav. Když by selhalo historické ukládání,
    // web pořád uvidí aktuální hodnoty a další odeslání se pokusí vzorek uložit znovu.
    const needSample = r !== run.r || pumpChanged || run.seen - (run.sampled || 0) >= 295000;
    if (typeof m === 'number') run.r = r;
    await save('run', run);

    if (needSample) {
      const sample = { t: run.seen };
      for (const k in run.values) {
        if (['number', 'boolean'].includes(typeof run.values[k]) && k !== 'mode') sample[k] = Number(run.values[k]);
      }
      if (typeof m === 'number') sample.r = r;
      try {
        await addSample(sample);
        run.sampled = run.seen;
        await save('run', run);
      } catch (e) {
        console.error('Uložení vzorku selhalo:', e);
        // run.sampled zůstane starý, takže další kolo zkusí vzorek uložit znovu.
      }
    }
  } else {
    await save('run', run);
  }
  res.status(200).json({ ok: true });
};
