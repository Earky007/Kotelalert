"""Čte ecoNET300 v domácí síti a posílá data na Vercel. Jen standardní knihovna.
python home_agent.py --test  vypíše hodnoty a nic neodešle."""
import base64, json, sys, time, urllib.request
from pathlib import Path

CFG = json.loads((Path(__file__).parent / "config.json").read_text(encoding="utf-8-sig"))
AUTH = "Basic " + base64.b64encode(f'{CFG["econet_user"]}:{CFG["econet_password"]}'.encode()).decode()
KEYS = {"temp": "tempCO", "water": "tempCWU", "flue": "tempFlueGas", "outside": "tempExternalSensor",
        "fuel": "fuelLevel", "fan": "fanWorks", "pump": "pumpCOWorks", "mode": "mode",
        "feederTemp": "tempFeeder", "power": "boilerPower", "pumpWater": "pumpCWUWorks",
        "feeder": "feederWorks", "lighter": "lighterWorks",
        "powerKW": "boilerPowerKW",
        # odhadnuté názvy pro ecoMAX960D, ověř přes --test; změna jde i v config.json v "keys"
        "fuelFlow": "fuelStream", "fanPower": "fanPower", "flame": "flame",
        "setTemp": "tempCOSet",
        "lambda": "lambdaLevel", "lambdaSet": "lambdaSet", "exhaust": "fanPowerExhaust", "returnTemp": "tempBack",
        "exhaustOn": "fan2ExhaustWorks", "pumpCirc": "pumpCirculationWorks", "waterSet": "tempCWUSet"}
KEYS.update(CFG.get("keys", {}))
# čísla položek v /econet/regParamsData (ověřeno podle výpisu z kotle a ecoNET24); hodnoty jsou už v %, kW, kg/h
IDS = {"fanPower": "1795", "exhaust": "69", "flame": "37", "powerKW": "1793", "fuelFlow": "73", "oxygen": "146"}
# záloha, když tyto hodnoty chybí v regParams
IDS_FALLBACK = {"feederTemp": "1026", "temp": "1024", "flue": "1030", "outside": "1027", "water": "1025", "returnTemp": "47"}
IDS.update(CFG.get("ids", {}))
# Stáložár: hlášení č. 84 "Stáložár - vypnuto mechanismem detekce paliva" (true = kotel je ve stavu Stáložár)
STALOZAR_ID = str(CFG.get("stalozar_id", "84"))

def call(url, headers, body=None):
    req = urllib.request.Request(url, data=body, headers=headers)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)

def econet(path):
    return call(CFG["econet_url"].rstrip("/") + "/econet/" + path, {"Authorization": AUTH})

def read():
    curr = econet("regParams")["curr"]
    values = {}
    for name, key in KEYS.items():
        v = curr.get(key)
        if isinstance(v, float):
            v = round(v, 1)
        if v is not None and v != 999:  # 999 = nepřipojené čidlo
            values[name] = v
    try:
        data = econet("regParamsData")["data"]
        for name, i in IDS.items():
            v = data.get(i)
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                values[name] = round(v, 1) if isinstance(v, float) else v
        for name, i in IDS_FALLBACK.items():
            v = data.get(i)
            if name not in values and isinstance(v, (int, float)) and not isinstance(v, bool):
                values[name] = round(v, 1)
        # Dvířka: podle porovnání reálných dat kotle.
        # OTEVŘENO  = 178 == 1 AND 181 == 0
        # ZAVŘENO   = 178 == 4 AND 181 == 8
        # Nepoužíváme jednotlivé hodnoty samostatně, protože by mohly způsobit falešné otevření.
        door_178 = data.get("178")
        door_181 = data.get("181")
        if door_178 == 1 and door_181 == 0:
            values["door"] = 1
        elif door_178 == 4 and door_181 == 8:
            values["door"] = 0
        # Stáložár: regulátor hlásí režim 5 (Pozastaveno) a zároveň zapne hlášení 84.
        # Posílá se 1/0, jen když položka v regParamsData existuje.
        if STALOZAR_ID in data:
            values["stalozar"] = 1 if data[STALOZAR_ID] else 0
    except Exception as e:
        print("regParamsData:", e)
    # ze sysParams se posílají jen alarmy, jinak obsahuje hesla
    alarms = econet("sysParams").get("alarms") or []
    return curr, {"ok": True, "values": values, "alarms": alarms[:10]}

if "--test" in sys.argv:
    curr, data = read()
    print(json.dumps(curr, indent=1, ensure_ascii=False))
    print("\nOdesílalo by se:", json.dumps(data, ensure_ascii=False))
    sys.exit()

while True:
    try:
        try:
            data = read()[1]
        except Exception as e:
            print("ecoNET:", e)
            data = {"ok": False}
        call(CFG["server"].rstrip("/") + "/api/ingest",
             {"x-token": CFG["token"], "Content-Type": "application/json"}, json.dumps(data).encode())
        print(time.strftime("%H:%M:%S"), "odesláno" if data["ok"] else "kotel nedostupný")
    except Exception as e:
        print("Server:", e)
    time.sleep(CFG.get("interval", 30))
