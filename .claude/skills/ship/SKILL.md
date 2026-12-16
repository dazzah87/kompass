---
name: ship
description: Eine fertige Änderung über Zweig und Pull Request nach main bringen – prüfen, pushen, PR öffnen, alle neun GitHub-Prüfungen abwarten, per Squash übernehmen, Zweig löschen. Pflicht bei gewollt geänderter Optik; auch für Dependabot-PRs. Nicht für Commits, die ohne PR direkt auf main dürfen.
---

# /ship – Änderung über einen PR übernehmen

Ziel: `main` bleibt grün. Eine Änderung ist erst fertig, wenn sie über einen grünen PR in `main` steckt.

## Ablauf
1. **Lokal prüfen:** `npm run check > /tmp/check.log; status=$?` – nur bei Fehler `tail -40 /tmp/check.log` lesen. Bei UI zusätzlich `npm run e2e`. Nie mit Pipe in `git commit` (Pipe verschluckt den Fehlercode).
2. **Zweig:** `claude/<thema>` (oder den Zweig, den die Sitzung vorgibt). Commit als `dazzah87 <dazzah87@users.noreply.github.com>`, Präfix `feat:`/`fix:`/`refactor:`/`test:`/`docs:`/`build:`. Nie `data/`, `.env`, `e2e/.auth`, `CLAUDE-SECURITY-*/` committen.
3. **Push und PR:** `git push -u origin <zweig>`, dann PR über `gh api repos/dazzah87/kompass/pulls -f head=<zweig> -f base=main -f title=… -f body=…`. PR-Text kurz auf Deutsch: was geändert, wie geprüft, was nicht prüfbar ist.
4. **Prüfungen abwarten:** Es sind neun – `check (22)`, `check (26)`, `e2e (1)`–`(4)`, `e2e (Safari 1)`/`(2)`, `docker`. Die e2e-Teile laufen nur im PR und auf `main`. Stand lesen mit
   `gh api "repos/dazzah87/kompass/commits/<sha>/check-runs?per_page=100" --jq '.check_runs[] | [.name,.status,.conclusion] | @tsv'`.
   Nicht in einer Schleife warten – PR-Ereignisse abonnieren oder später nachsehen.
5. **Rot?** Ursache im Log suchen (`gh api repos/dazzah87/kompass/actions/jobs/<job_id>/logs`), beheben, neuer Commit, wieder ab Schritt 4. Nie Tests abschwächen, überspringen oder Schwellen senken. Wackliger Test ⇒ Ursache beheben, nicht neu starten lassen, bis er zufällig grün ist.
6. **Alle grün ⇒ übernehmen** (ohne Rückfrage, Wunsch des Nutzers):
   `gh api -X PUT repos/dazzah87/kompass/pulls/<nr>/merge -f merge_method=squash`.
   GitHub führt selbst mit dem neuesten `main` zusammen – kein Neu-Angleichen nötig.
7. **Aufräumen:** nichts zu tun – GitHub löscht den Zweig nach dem Übernehmen selbst (Einstellung „Automatically delete head branches“).
8. **Bericht:** was geändert · *geprüft* (wie) · *nicht prüfbar* · *offen* · bei Server-/UI-Code den Update-Befehl `kompass-update` (auf dem Server).

## Dependabot-PRs
- Minor/Patch und alle Prüfungen grün ⇒ ohne Rückfrage übernehmen (Schritt 6–7).
- Major ⇒ erst Änderungshinweise und betroffenen Code lesen, dann übernehmen oder mit Begründung schließen. Details: `docs/TESTING.md`.

## Stolperstellen
- Kein Bildvergleich nötig (freiwillig, nicht Teil der Prüfungen); Screenshots iPad/iPhone ansehen reicht.
- `gh pr …` und GraphQL gehen in Cloud-Sitzungen nicht – nur `gh api` (REST).
- Ein schon übernommener Zweig wird nicht weiterbenutzt: neuer Zweig vom aktuellen `main`.
