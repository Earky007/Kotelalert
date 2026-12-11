# Kotelalert

Vzdálený přehled kotle s ecoNET300: domácí program → Vercel → telefon (web push).

## První spuštění (Windows)
1. Nainstalujte Git (git-scm.com).
2. Spusťte `scripts\setup_repo.bat`.
3. Spusťte `scripts\git_push.bat` (při prvním pushi se přihlaste k GitHubu).

## Skripty
- `git_push.bat` – commit, stažení změn a odeslání
- `git_pull.bat` – stažení změn
- `git_status.bat` – stav a poslední commity
- `vercel_deploy.bat` – ruční nasazení (nutné `npm i -g vercel` a `vercel login`)

## Vercel
1. vercel.com → přihlásit přes GitHub.
2. Add New → Project → import `Earky007/Kotelalert`.
3. Framework Preset: Other, Build Command prázdný → Deploy.

Každý další push do `main` se nasadí sám.

Do repozitáře nikdy nedávejte hesla ani tokeny.

## Reálná data
1. Vercel → Storage → přidat Upstash Redis a připojit k projektu.
2. Spustit `npx web-push generate-vapid-keys`.
3. Vercel → Settings → Environment Variables: `APP_PASSWORD` (dlouhé heslo do webu), `AGENT_TOKEN` (jiný dlouhý náhodný řetězec), `VAPID_PUBLIC`, `VAPID_PRIVATE`.
4. `scripts\git_push.bat` (nebo Redeploy ve Vercelu).
5. Na počítači doma (Python 3) spustit `scripts\start_agent.bat` a vyplnit `config.json`. Test bez odesílání: `scripts\start_agent.bat --test`.
6. V telefonu otevřít web, přihlásit se, zapnout upozornění a poslat test.

## Výpadek domácího internetu nebo počítače
Na cron-job.org nastavit každých 5 minut `https://VAS-PROJEKT.vercel.app/api/ingest?key=AGENT_TOKEN`. Bez toho se o takovém výpadku nedozvíte.

## Oprava registrace dat na webu
- Aktuální hodnoty se uloží do `ka:run` i v případě, že se nepodaří načíst/uložit historii grafu.
- Chyba historie grafu už neshodí celý `/api/status`; web může dál zobrazovat aktuální data.
- Pokud ukládání vzorku selže, další odeslání Androidu se o jeho uložení pokusí znovu.
- Původní ukládání vzorků po 5 minutách a při změně chodu kotle nebo čerpadel zůstává.

## Úprava podle dat z regulátoru
- Po nasazení je nutné na domácím Androidu udělat `git pull` a program spustit znovu.
- Zobrazí se jen hodnoty, které regulátor posílá. Nově: odtahový ventilátor, cirkulační čerpadlo, nastavená teplota vody.
- Lambda se dělí deseti, hodnota 255 u nastavené lambdy se považuje za nenastavenou.
- Dřevo se pozná podle toho, že běží jen odtahový ventilátor. Při topení dřevem se nehlásí docházející palivo.

## Stáložár
- Regulátor při topení dřevem hlásí režim 5 (Pozastaveno) a zároveň zapne hlášení č. 84 „Stáložár - vypnuto mechanismem detekce paliva“.
- Agent čte položku 84 z `regParamsData` (číslo jde změnit v `config.json` klíčem `stalozar_id`) a posílá ji jako `stalozar` (1/0).
- Aplikace pak ukáže stav „Stáložár“, zdroj „dřevo“, v grafu chodu kotle samostatný pruh 🪵 a nehlásí docházející palivo.
- Nové nastavení upozornění „Stáložár (začátek a konec)“ je ve výchozím stavu zapnuté.
- Po nasazení je nutné na domácím Androidu udělat `git pull` a agenta spustit znovu.
