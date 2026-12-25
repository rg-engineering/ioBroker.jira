# Jira-Adapter: Bestandsaufnahme und notwendige Vorbereitung

**Stand:** 25.12.2026  
**Ziel:** Vor der Implementierung klären, was im Adapter bereits vorhanden ist und welche Grundlagen für das Erstellen von Tickets in einem festgelegten Jira-Projekt sowie das Abrufen einer Ticketliste fehlen.

## Kurzfazit

Der Adapter enthält jetzt die Grundlagen aus Phase 1: Jira-Cloud-Konfiguration, geschützte Token-Einstellung und validierte `createIssue`-/`listIssues`-Messagebox-Verträge. Er führt weiterhin keine Jira-HTTP-Aufrufe aus; gültige Befehle erhalten ausdrücklich `NOT_IMPLEMENTED`, bis die weiteren Phasen freigegeben und umgesetzt sind.

## Bestand im Adapter

- [`src/main.ts`](../src/main.ts) validiert jetzt die Adapterkonfiguration und verarbeitet Messagebox-Befehle; der generierte Demo-State, Beispielwerte und Beispiel-User-/Passwortprüfungen sind entfernt.
- [`admin/jsonConfig.json`](../admin/jsonConfig.json), [`io-package.json`](../io-package.json) und [`src/lib/adapter-config.d.ts`](../src/lib/adapter-config.d.ts) enthalten synchron die Jira-Site-URL, Atlassian-E-Mail, API-Token, Projekt, Issue-Typ, zusätzliche Pflichtfelder und Seitengröße.
- `io-package.json` aktiviert die Messagebox. `createIssue` und `listIssues` prüfen die JSON-Nutzlasten und antworten mit einem konkreten strukturierten Fehler; gültige Aufrufe erhalten aktuell `NOT_IMPLEMENTED` und lösen keine HTTP-Anfrage aus.
- Das API-Token ist als Admin-Passwortfeld sowie in `protectedNative` und `encryptedNative` konfiguriert. Die praktische Prüfung der Maskierung und verschlüsselten Speicherung bleibt vor einer Release-Abnahme erforderlich.
- [`src/main.test.ts`](../src/main.test.ts) prüft jetzt den Befehlsvertrag und die Konfigurationsvalidierung.
- [`package.json`](../package.json) setzt Node.js >= 22 voraus. Als Laufzeitabhängigkeit ist weiterhin nur `@iobroker/adapter-core` eingetragen; Jira-HTTP-Logik und HTTP-Client gehören nicht zu Phase 1.
- Die JSON-Admin-Konfiguration ist die einzige vorgesehene Konfigurationsoberfläche; der ungenutzte generierte HTML-Demo-Tab wurde entfernt.

## Vergleich mit vorhandenen Adaptern

Der Vergleich konzentriert sich auf die Jira-relevanten Muster in `ioBroker.pvoutputorg` und `ioBroker.web_watch`:

| Thema | Jira Phase-1-Stand | Vergleich / Schlussfolgerung |
|---|---|---|
| Externe API | Noch keine Jira-Aufrufe | `pvoutputorg/src/lib/pvoutputorg.ts` kapselt API-Aufrufe in einem separaten Modul und nutzt Axios. Das spricht für eine Trennung von Adapter-Lifecycle und Jira-Transport, nicht dafür, den älteren Code unverändert zu kopieren. |
| API-Konfiguration | Jira-Cloud-Felder typisiert und im Admin konfigurierbar | `pvoutputorg` und `web_watch/src/lib/types.ts` zeigen getrennte Konfigurationstypen. Jira synchronisiert jetzt Admin-Formular, `native`-Defaults und `AdapterConfig`. |
| Zustände / Befehle | Messagebox aktiv; JSON-Verträge für `createIssue` und `listIssues` validiert | Ein Callback-Befehl ist für dynamische Nutzlasten besser geeignet als ein beschreibbarer State. Die tatsächlichen Jira-Funktionen bleiben bis zu späteren Phasen nicht implementiert. |
| Fehlerbehandlung | Ungültige/Unbekannte Befehle und nicht implementierte Funktionen liefern strukturierte Fehler | HTTP-Status- und Jira-Fehlerbehandlung sind erst beim späteren HTTP-Client relevant. Zugangsdaten dürfen zu keinem Zeitpunkt geloggt werden. |
| Tests | Vertrags- und Konfigurationsvalidierung getestet | Spätere Tests sollen den Transport und die Jira-Antworten ohne Live-System abdecken. Ein echtes Jira-System darf keine Voraussetzung für Standardtests sein. |

Die vorhandenen REST-Beispiele sind somit Referenzen für Modultrennung und Config-Typisierung, nicht eine fertige Jira-Client-Abstraktion. `pvoutputorg` bringt Axios mit; der Jira-Adapter benötigt aktuell keine weitere Laufzeitabhängigkeit. Wegen Node.js >= 22 kann zunächst der eingebaute `fetch`-Client verwendet werden, sofern die gewählte Jira-Installation damit im Zielbetrieb kompatibel ist.

## Bestätigte Entscheidungen für die erste Umsetzung

1. **Zielplattform:** Jira Cloud REST API v3; Server/Data-Center-API v12.0.0/v2 ist nicht Teil des Vorhabens.
2. **Zugangsdaten pro Instanz:** Jeder Nutzer trägt die URL seiner Jira-Site, seine Atlassian-Account-E-Mail und sein eigenes API-Token in der jeweiligen ioBroker-Adapterinstanz ein. Der Adapter verwendet Basic Auth mit E-Mail und Token; das Kontopasswort wird nicht verwendet. Für diesen Weg sind weder OAuth-Cloud-ID noch API-Gateway erforderlich.
3. **Token-Schutz:** Das Token wird wie ein Passwort behandelt: Passwortfeld in der Admin-Konfiguration, geschützt bei der Anzeige und verschlüsselt in der nativen Adapterkonfiguration gespeichert. Dafür sind `protectedNative` und `encryptedNative` in `io-package.json` passend zu verwenden (Muster siehe `ioBroker.daswetter`). Das Token darf nie in Logs, Antworten oder Fehlermeldungen auftauchen.
4. **Projekt und Pflichtfelder:** Zielprojekt und Issue-Typ werden zunächst im Adapter-Admin festgelegt. Weitere im Jira-Projekt erforderliche Felder gibt der Nutzer ebenfalls dort vor; zusätzliche Jira-Felder werden nicht für jeden Aufruf vorausgesetzt. Eine spätere komfortablere Auswahl ist nicht Teil dieses ersten Schritts.
5. **Beschreibung:** Der `createIssue`-Aufrufer übergibt eine Klartextbeschreibung als JSON; der Adapter wandelt sie für Jira Cloud REST API v3 in ADF um.
6. **Aufrufe und Antworten:** `createIssue` und `listIssues` werden über die Messagebox mit JSON-Nutzlast aufgerufen. Das JSON-Format soll spätere additive Erweiterungen ermöglichen. Jeder Aufruf liefert entweder das dokumentierte Erfolgsergebnis oder eine konkrete, strukturierte Fehlermeldung.
7. **Issue-Liste:** Jira Cloud REST API v3 `/rest/api/3/search/jql` mit `nextPageToken` wird für das seitenweise Abrufen verwendet.

## Phase-1-Ergebnis und verbleibende Prüfungen

- Die Jira-Cloud-Konfiguration und die Callback-Verträge sind implementiert. Erfolgsantworten sind für spätere Phasen als `{ "ok": true, "result": ... }` vorgesehen; Fehler haben die Form `{ "ok": false, "error": { "code": "...", "message": "..." } }`.
- `createIssue` prüft derzeit Summary und optionale Beschreibung; `listIssues` prüft das optionale Seitenlimit (1–100) und den opaken Seitentoken. Zusätzliche JSON-Eigenschaften bleiben für spätere Erweiterungen zulässig.
- Gültige Befehle antworten mit `NOT_IMPLEMENTED`; es werden weder Jira-HTTP-Aufrufe noch Ticketänderungen ausgeführt. Unbekannte Befehle und ungültige Nutzlasten liefern konkrete Fehler.
- Weitere Pflichtfelder werden als JSON-Objekt konfiguriert und beim Start auf gültiges Objekt-JSON geprüft. Ihre Übertragung an Jira gehört zu einer späteren freigegebenen Implementierungsphase.
- Das Tokenfeld ist als Passwortfeld sowie in `protectedNative`/`encryptedNative` gekennzeichnet und wird nicht geloggt. Maskierung und verschlüsselte Speicherung sind im ioBroker-Config-Lifecycle noch praktisch zu verifizieren.
- Atlassians Hinweis zu Apps, die API-Tokens einsammeln, betrifft die Zulässigkeit einer öffentlichen Veröffentlichung und bleibt eine separate Release-Prüfung; er ändert nicht die beschlossene instanzbezogene Konfiguration.

Phase 2 und alle folgenden Phasen sind ausdrücklich nicht freigegeben. Insbesondere werden aktuell keine API-Authentifizierung, ADF-Konvertierung, Erstellung oder Suche implementiert.

## Externe Referenzen

- [Jira Cloud REST API v3 – Introduction](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/): aktuelle Cloud-API, API-Pfade und Berechtigungen.
- [Jira Cloud REST API v3 – Issues](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/): `POST /rest/api/3/issue`; Create-Metadaten bestimmen zulässige Felder. `description` und mehrzeilige Textfelder verwenden ADF.
- [Jira Cloud REST API v3 – Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/): für neue Implementierungen den erweiterten Endpunkt `/rest/api/3/search/jql` verwenden. Der ältere `/rest/api/3/search`-Endpunkt ist als „currently being removed“ markiert.
- [Basic auth for REST APIs](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/): Basic Auth verwendet Atlassian-Account-E-Mail und API-Token; Passwort-Authentifizierung ist deprecated. Die Seite dokumentiert außerdem Atlassians Empfehlung zu OAuth für Integrationen und den Policy-Hinweis zur Erfassung von API-Tokens.
- [`implementierungsplan.md`](implementierungsplan.md): konkrete Cloud-Endpunkte, Befehlsvertrag und Umsetzungsphasen.
