const U = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const T = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
async function redis(...cmd) {
  const r = await fetch(U, { method: 'POST', headers: { Authorization: 'Bearer ' + T }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('Redis ' + r.status);
  return (await r.json()).result;
}
const DEF = { alarm: true, high: 85, critical: 95, low: 0, fuel: 20, offline: 3, repeat: 15, quiet: true,
  supervision: true, door: true, source: true, start: false, stop: false, stalozar: true };
exports.load = async () => {
  const [c, r] = await redis('MGET', 'ka:cfg', 'ka:run');
  const cfg = Object.assign({ settings: {}, devices: {} }, JSON.parse(c || '{}'));
  // dříve přihlášené telefony převede na samostatná zařízení
  (cfg.subs || []).forEach((sub, i) => { cfg.devices['puvodni-' + i] = { sub, settings: {}, used: 0 }; });
  delete cfg.subs;
  cfg.settings = Object.assign({}, DEF, cfg.settings);
  return { cfg, run: Object.assign({ values: {}, seen: 0, active: {}, history: [] }, JSON.parse(r || '{}')) };
};
exports.save = (key, val) => redis('SET', 'ka:' + key, JSON.stringify(val));
exports.DEF = DEF;
// profily, podle jejich označení se v oznámení ukáže, komu patří
exports.PROFILES = { 'profil-jirka': 'Jirka', 'profil-renata': 'Renáta', 'profil-jirka-jr': 'Jirka jr.', 'profil-tablet': 'Tablet' };
// vzorky pro grafy: jeden za 5 minut, posledních 24 hodin
exports.addSample = async s => { await redis('RPUSH', 'ka:samples', JSON.stringify(s)); await redis('LTRIM', 'ka:samples', -600, -1); };
exports.samples = async () => (await redis('LRANGE', 'ka:samples', 0, -1) || []).map(x => JSON.parse(x));
