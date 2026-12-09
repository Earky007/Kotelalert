# Kotelalert

Webový základ připravený pro nasazení na Vercel. Rozhraní je responzivní a používá čisté HTML/CSS/JavaScript, takže nevyžaduje build.

## Důležité
Aktuální `/api/status` vrací **demo data**. Projekt zatím nečte ecoNET300 a neodesílá skutečné push notifikace. Vercel Functions nejsou vhodné pro nepřetržité čtení lokálního zařízení v domácí síti. Pro skutečný provoz bude potřeba domácí agent, který naváže odchozí zabezpečené spojení na server/API. ecoNET300 nevystavujte přímo na internet.

## Nasazení
1. Rozbal ZIP.
2. Otevřete složku a spusťte `scripts\\setup_repo.bat` (nebo použijte `scripts\\git_push.bat`, pokud už je repozitář naklonovaný).
3. Na GitHubu vytvořte prázdný repozitář `Earky007/Kotelalert`, pokud ještě neexistuje.
4. Ve Vercelu zvolte **Add New → Project → Import Git Repository**, vyberte `Earky007/Kotelalert`.
5. Framework Preset: **Other**, Build Command nechte prázdný, Output Directory nastavte `.` (nebo prázdné dle nabídky), Deploy.
6. Další změny odešlete přes `scripts\\git_push.bat`; Vercel je automaticky nasadí po pushi do propojené větve.

Alternativně spusťte `scripts\\vercel_deploy.bat` po instalaci Node.js a Vercel CLI (`npm i -g vercel`) a přihlášení (`vercel login`).

## BAT soubory
- `setup_repo.bat` – inicializuje Git, nastaví origin a stáhne vzdálenou větev; při konfliktu nepřepisuje lokální práci.
- `git_push.bat` – `git add`, commit a push.
- `git_pull.bat` – stáhne změny přes `git pull --rebase`.
- `vercel_deploy.bat` – ruční produkční deploy přes Vercel CLI.

Nikdy nevkládejte hesla, API tokeny ani přihlašovací údaje ecoNET do GitHubu.
