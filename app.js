const $ = id => document.getElementById(id);
async function refresh(){
  try {
    const res = await fetch('/api/status', {cache:'no-store'});
    if(!res.ok) throw new Error('HTTP '+res.status);
    const d = await res.json();
    $('connection').textContent = d.online ? 'ONLINE' : 'OFFLINE';
    $('connection').className = 'pill '+(d.online?'ok':'muted');
    $('status').textContent = d.demo ? 'Demo režim' : (d.online?'Kotel online':'Kotel offline');
    $('boilerTemp').textContent = d.boilerTemp ?? '--';
    $('waterTemp').textContent = (d.waterTemp ?? '--')+' °C';
    $('flueTemp').textContent = (d.flueTemp ?? '--')+' °C';
    $('burner').textContent = d.burner ? 'Zapnutý' : 'Vypnutý';
    $('pump').textContent = d.pump ? 'Zapnuté' : 'Vypnuté';
    $('fuel').textContent = d.fuel == null ? '--' : d.fuel+' %';
    $('alarmCount').textContent = (d.alarms||[]).length;
    $('alarms').textContent = (d.alarms||[]).join(' · ') || 'Žádný hlášený alarm';
    $('alarmState').textContent = (d.alarms||[]).length ? 'Alarm' : 'Bez alarmu';
    $('updated').textContent = 'Poslední aktualizace: '+new Date(d.updatedAt).toLocaleString('cs-CZ');
  } catch(e) {
    $('connection').textContent='SERVER NEDOSTUPNÝ';
    $('connection').className='pill muted';
    $('status').textContent='Nelze načíst stav';
    $('updated').textContent=e.message;
  }
}
$('save').addEventListener('click',()=>{
  localStorage.setItem('kotelalert.highLimit',$('highLimit').value);
  localStorage.setItem('kotelalert.offlineMins',$('offlineMins').value);
  $('saved').textContent='Nastavení uloženo v tomto prohlížeči.';
});
$('highLimit').value=localStorage.getItem('kotelalert.highLimit')||85;
$('offlineMins').value=localStorage.getItem('kotelalert.offlineMins')||2;
refresh(); setInterval(refresh,15000);
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));