# Jira-Adapter: Bestandsaufnahme und notwendige Vorbereitung

**Stand:** 01.01.2027  
**Ziel:** Vor der Implementierung klären, was im Adapter bereits vorhanden ist und welche Grundlagen für das Erstellen von Tickets in einem festgelegten Jira-Projekt sowie das Abrufen einer Ticketliste fehlen.

## Kurzfazit

Der Adapter enthält Phase 1 (Jira-Cloud-Konfiguration und Messagebox-Verträge), Phase 2 (isolierter Jira-Cloud-HTTP-Client), Phase 3 (Issue-Erstellung im konfigurierten Jira-Cloud-Projekt) und Phase 4 (seitenweise Projektliste über `GET /rest/api/3/search/jql`). Phase 5 mit breiteren Abschluss-/Live-Smoke-Tests und vollständiger Nutzer-Dokumentation ist noch nicht freigegeben.

## Bestand im Adapter

- [`src/main.ts`](../src/main.ts) validiert die Adapterkonfiguration und verarbeitet Messagebox-Befehle; der generierte Demo-State, Beispielwerte und Beispiel-User-/Passwortprüfungen sind entfernt.
- [`admin/jsonConfig.json`](../admin/jsonConfig.json), [`io-package.json`](../io-package.json) und [`src/lib/adapter-config.d.ts`](../src/lib/adapter-config.d.ts) enthalten synchron die Jira-Site-URL, Atlassian-E-Mail, API-Token, Projekt, Issue-Typ, zusätzliche Pflichtfelder und Seitengröße.
- `io-package.json` aktiviert die Messagebox. `createIssue` validiert JSON und legt über den Jira-Cloud-Client ein Issue an. `listIssues` validiert Seitenlimit und opaken Token, ruft die projektbegrenzte Cloud-Suche auf und bildet die Paging-Antwort auf die Adapterform ab.
- Das API-Token ist als Admin-Passwortfeld sowie in `protectedNative` und `encryptedNative` konfiguriert. Die praktische Prüfung der Maskierung und verschlüsselten Speicherung bleibt vor einer Release-Abnahme erforderlich.
- [`src/lib/jira-cloud-client.ts`](../src/lib/jira-cloud-client.ts) stellt den HTTP-Transport mit Basic Auth, API-v3-Pfadbegrenzung und Timeout bereit. [`src/lib/issue-creation.ts`](../src/lib/issue-creation.ts) baut das Create-Payload, wandelt Beschreibungstext in ADF um und validiert die Jira-Antwort. [`src/lib/issue-listing.ts`](../src/lib/issue-listing.ts) baut das projektbegrenzte JQL, übergibt Seitengröße und opaken Token, validiert die Suchantwort und bildet die Issue-Liste ab.
- Tests in `src/lib/issue-creation.test.ts`, `src/lib/issue-listing.test.ts`, `src/lib/jira-cloud-client.test.ts` und `src/main.test.ts` prüfen Erstellung, Suche und Fehlerverhalten mit gemocktem Transport; es gibt keinen Live-Smoke-Test.
- [`package.json`](../package.json) setzt Node.js >= 22 voraus. Es ist keine zusätzliche HTTP-Laufzeitabhängigkeit erforderlich.
- Die JSON-Admin-Konfiguration ist die einzige vorgesehene Konfigurationsoberfläche; der ungenutzte generierte HTML-Demo-Tab wurde entfernt.

## Vergleich mit vorhandenen Adaptern

Der Vergleich konzentriert sich auf die Jira-relevanten Muster in `ioBroker.pvoutputorg` und `ioBroker.web_watch`:

| Thema | Jira Phase-4-Stand | Vergleich / Schlussfolgerung |
|---|---|---|
| Externe API | Jira-Cloud-Client wird für `POST /rest/api/3/issue` und `GET /rest/api/3/search/jql` verwendet | `pvoutputorg/src/lib/pvoutputorg.ts` kapselt API-Aufrufe in einem separaten Modul und nutzt Axios. Jira folgt der Modultrennung und benötigt dank Node.js `fetch` keinen zusätzlichen HTTP-Stack. |
| API-Konfiguration | Jira-Cloud-Felder typisiert und im Admin konfigurierbar | `pvoutputorg` und `web_watch/src/lib/types.ts` zeigen getrennte Konfigurationstypen. Jira synchronisiert Admin-Formular, `native`-Defaults und `AdapterConfig`. |
| Zustände / Befehle | `createIssue` erstellt neue Issues; `listIssues` ruft projektbegrenzte Seiten ab | Die Zielprojekt-/Issue-Typ-Werte stammen aus der Instanzkonfiguration. Die Suche verwendet das konfigurierte Projekt und den opaken Token-Paging-Vertrag. |
| Fehlerbehandlung | Request-, Jira-HTTP- und Antwortfehler werden konkret zurückgegeben | Fehlertexte enthalten weder Antwortkörper noch Zugangsdaten. Ungültige Requests werden nicht als Erfolg ausgegeben. |
| Tests | Create-, Search- und HTTP-Verhalten mit injiziertem/gemocktem `fetch` getestet | Standardtests benötigen kein echtes Jira-System und senden keine Netzwerkaufrufe. |

Die vorhandenen REST-Beispiele sind Referenzen für Modultrennung und Config-Typisierung, nicht eine fertige Jira-Client-Abstraktion. `pvoutputorg` bringt Axios mit; der Jira-Adapter verwendet den eingebauten Node.js-`fetch`-Client und benötigt keine zusätzliche HTTP-Laufzeitabhängigkeit.

## Bestätigte Entscheidungen für die erste Umsetzung

1. **Zielplattform:** Jira Cloud REST API v3; Server/Data-Center-API v12.0.0/v2 ist nicht Teil des Vorhabens.
2. **Zugangsdaten pro Instanz:** Jeder Nutzer trägt die URL seiner Jira-Site, seine Atlassian-Account-E-Mail und sein eigenes API-Token in der jeweiligen ioBroker-Adapterinstanz ein. Der Adapter verwendet Basic Auth mit E-Mail und Token; das Kontopasswort wird nicht verwendet. Für diesen Weg sind weder OAuth-Cloud-ID noch API-Gateway erforderlich.
3. **Token-Schutz:** Das Token wird wie ein Passwort behandelt: Passwortfeld in der Admin-Konfiguration, geschützt bei der Anzeige und verschlüsselt in der nativen Adapterkonfiguration gespeichert. Dafür sind `protectedNative` und `encryptedNative` in `io-package.json` passend zu verwenden (Muster siehe `ioBroker.daswetter`). Das Token darf nie in Logs, Antworten oder Fehlermeldungen auftauchen.
4. **Projekt und Pflichtfelder:** Zielprojekt und Issue-Typ werden zunächst im Adapter-Admin festgelegt. Weitere im Jira-Projekt erforderliche Felder gibt der Nutzer ebenfalls dort vor; zusätzliche Jira-Felder werden nicht für jeden Aufruf vorausgesetzt. Eine spätere komfortablere Auswahl ist nicht Teil dieses ersten Schritts.
5. **Beschreibung:** Der `createIssue`-Aufrufer übergibt eine Klartextbeschreibung als JSON; der Adapter wandelt sie für Jira Cloud REST API v3 in ADF um.
6. **Aufrufe und Antworten:** `createIssue` und `listIssues` werden über die Messagebox mit JSON-Nutzlast aufgerufen. Das JSON-Format soll spätere additive Erweiterungen ermöglichen. Jeder Aufruf liefert entweder das dokumentierte Erfolgsergebnis oder eine konkrete, strukturierte Fehlermeldung.
7. **Issue-Liste:** Jira Cloud REST API v3 `/rest/api/3/search/jql` mit `nextPageToken` wird für das seitenweise Abrufen verwendet.

## Ergebnis von Phase 1 bis Phase 4

### Phase 1: Konfiguration und Messagebox-Vertrag

- Jira-Cloud-Konfiguration, geschütztes Tokenfeld und Callback-Verträge sind implementiert. Erfolgsantworten haben die Form `{ "ok": true, "result": ... }`; Fehler `{ "ok": false, "error": { "code": "...", "message": "..." } }`.
- `createIssue` validiert Summary und optionale Beschreibung. `listIssues` prüft Seitenlimit und Seitentoken; die Suche ist in Phase 4 implementiert.
- Das Tokenfeld ist als Passwortfeld sowie in `protectedNative`/`encryptedNative` gekennzeichnet und wird nicht geloggt. Maskierung und verschlüsselte Speicherung müssen vor einer Release-Abnahme praktisch verifiziert werden.

### Phase 2: generischer HTTP-Client (implementiert)

- `JiraCloudClient` nutzt Node.js `fetch`, Basic Auth aus der konfigurierten Atlassian-E-Mail und dem API-Token, JSON-Header und ein standardmäßiges 15-Sekunden-Timeout.
- Der Client beschränkt Requests auf relative Pfade unter `/rest/api/3/`, verweigert Redirects und übersetzt HTTP-, Authentifizierungs-, Netzwerk-, Timeout- und JSON-Antwortfehler in konkrete, secret-freie Fehler.

### Phase 3: Issue-Erstellung (implementiert)

- `createIssue` überträgt Summary und optionale Beschreibung; zusätzlicher Request-Felder werden mit den im Admin konfigurierten Pflichtfeldern zusammengeführt. Konfigurierte Felder haben Vorrang, Projekt und Issue-Typ sind ausschließlich durch die Adapterkonfiguration bestimmt.
- Beschreibungstext wird in ADF-Paragraphen konvertiert. Nur ein HTTP-201-Ergebnis mit nicht-leerer ID, Key und einer HTTPS-`self`-URL derselben Jira-Site gilt als Erfolg.
- Fehlende/ungültige Konfiguration, Jira-Validierungsfehler und ungültige Erfolgsantworten werden als strukturierte Fehler zurückgegeben. Tests verwenden gemocktes `fetch`; es gab keinen Live-Jira-Smoke-Test.

### Phase 4: Projektliste (implementiert)

- `listIssues` ruft `GET /rest/api/3/search/jql` auf, begrenzt JQL auf das konfigurierte Projekt und sortiert nach Erstellungsdatum absteigend.
- `maxResults` wird auf 1 bis 100 begrenzt; ohne Angabe wird `defaultMaxResults` verwendet. Ein `nextPageToken` wird beim Folgeruf unverändert weitergereicht.
- Die Anfrage fordert nur `id,key,summary,issuetype,status,created,updated` an. Die Antwort validiert `issues`, `isLast` und optionalen Folgetoken und bildet die Issues auf die stabile Adapterantwort ab.
- Eine leere Trefferliste ist nur bei erfolgreicher Suche zulässig. HTTP-/Jira-Fehler und ungültige Suchantworten werden als konkrete strukturierte Fehler zurückgegeben.
- Focused Tests decken JQL-/URL-Kodierung, Paging, Default-Seitengröße, Erfolgsmapping, leere Endseite und Fehlerfälle ab. Kein Live-Smoke-Test wurde ausgeführt.

**Freigabegrenze:** Phase 5 (breitere Abschluss-/Live-Smoke-Tests und vollständige Nutzer-Dokumentation) ist noch nicht freigegeben. Atlassians Hinweis zu Apps, die API-Tokens einsammeln, bleibt eine separate Release-Prüfung.

## Externe Referenzen

- [Jira Cloud REST API v3 – Introduction](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/): aktuelle Cloud-API, API-Pfade und Berechtigungen.
- [Jira Cloud REST API v3 – Issues](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/): `POST /rest/api/3/issue`; Create-Metadaten bestimmen zulässige Felder. `description` und mehrzeilige Textfelder verwenden ADF.
- [Jira Cloud REST API v3 – Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/): für neue Implementierungen den erweiterten Endpunkt `/rest/api/3/search/jql` verwenden. Der ältere `/rest/api/3/search`-Endpunkt ist als „currently being removed“ markiert.
- [Basic auth for REST APIs](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/): Basic Auth verwendet Atlassian-Account-E-Mail und API-Token; Passwort-Authentifizierung ist deprecated. Die Seite dokumentiert außerdem Atlassians Empfehlung zu OAuth für Integrationen und den Policy-Hinweis zur Erfassung von API-Tokens.
- [`implementierungsplan.md`](implementierungsplan.md): konkrete Cloud-Endpunkte, Befehlsvertrag und Umsetzungsphasen.
