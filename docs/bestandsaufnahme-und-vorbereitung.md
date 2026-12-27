# Jira-Adapter: Bestandsaufnahme und notwendige Vorbereitung

**Stand:** 26.12.2026  
**Ziel:** Vor der Implementierung klären, was im Adapter bereits vorhanden ist und welche Grundlagen für das Erstellen von Tickets in einem festgelegten Jira-Projekt sowie das Abrufen einer Ticketliste fehlen.

## Kurzfazit

Der Adapter enthält Phase 1 (Jira-Cloud-Konfiguration und Messagebox-Verträge) sowie Phase 2 (isolierter Jira-Cloud-HTTP-Client). Der Client ist noch nicht mit `createIssue` oder `listIssues` verbunden: gültige Befehle antworten weiterhin mit `NOT_IMPLEMENTED`, und es werden keine Jira-Ressourcen aufgerufen.

## Bestand im Adapter

- [`src/main.ts`](../src/main.ts) validiert die Adapterkonfiguration und verarbeitet Messagebox-Befehle; der generierte Demo-State, Beispielwerte und Beispiel-User-/Passwortprüfungen sind entfernt.
- [`admin/jsonConfig.json`](../admin/jsonConfig.json), [`io-package.json`](../io-package.json) und [`src/lib/adapter-config.d.ts`](../src/lib/adapter-config.d.ts) enthalten synchron die Jira-Site-URL, Atlassian-E-Mail, API-Token, Projekt, Issue-Typ, zusätzliche Pflichtfelder und Seitengröße.
- `io-package.json` aktiviert die Messagebox. `createIssue` und `listIssues` prüfen JSON-Nutzlasten; gültige Aufrufe erhalten `NOT_IMPLEMENTED` und rufen keine Jira-Ressource auf.
- Das API-Token ist als Admin-Passwortfeld sowie in `protectedNative` und `encryptedNative` konfiguriert. Die praktische Prüfung der Maskierung und verschlüsselten Speicherung bleibt vor einer Release-Abnahme erforderlich.
- [`src/lib/jira-cloud-client.ts`](../src/lib/jira-cloud-client.ts) stellt den isolierten Jira-Cloud-HTTP-Client bereit. Er verwendet Node.js `fetch`, Basic Auth pro Adapterinstanz, API-v3-Pfadbegrenzung und ein endliches Timeout. Es gibt noch keine angebundenen Issue-Endpunkte.
- [`src/main.test.ts`](../src/main.test.ts) und [`src/lib/jira-cloud-client.test.ts`](../src/lib/jira-cloud-client.test.ts) prüfen Befehlsvertrag, Konfiguration und HTTP-Verhalten mit gemocktem Transport.
- [`package.json`](../package.json) setzt Node.js >= 22 voraus. Es ist keine zusätzliche HTTP-Laufzeitabhängigkeit erforderlich.
- Die JSON-Admin-Konfiguration ist die einzige vorgesehene Konfigurationsoberfläche; der ungenutzte generierte HTML-Demo-Tab wurde entfernt.

## Vergleich mit vorhandenen Adaptern

Der Vergleich konzentriert sich auf die Jira-relevanten Muster in `ioBroker.pvoutputorg` und `ioBroker.web_watch`:

| Thema | Jira Phase-2-Stand | Vergleich / Schlussfolgerung |
|---|---|---|
| Externe API | Generischer Jira-Cloud-Client vorhanden, aber nicht mit Issue-Befehlen verbunden | `pvoutputorg/src/lib/pvoutputorg.ts` kapselt API-Aufrufe in einem separaten Modul und nutzt Axios. Jira folgt der Modultrennung und benötigt dank Node.js `fetch` keinen zusätzlichen HTTP-Stack. |
| API-Konfiguration | Jira-Cloud-Felder typisiert und im Admin konfigurierbar | `pvoutputorg` und `web_watch/src/lib/types.ts` zeigen getrennte Konfigurationstypen. Jira synchronisiert Admin-Formular, `native`-Defaults und `AdapterConfig`. |
| Zustände / Befehle | Messagebox-Verträge validiert; gültige `createIssue`-/`listIssues`-Requests bleiben `NOT_IMPLEMENTED` | Der generische HTTP-Client ist nicht über externe Befehle erreichbar. Issue-Erstellung und Suche bleiben für spätere Phasen gesperrt. |
| Fehlerbehandlung | HTTP-Status, Netzwerkfehler, Timeout und ungültige JSON-Antworten werden in strukturierte Client-Fehler übersetzt | Fehlertexte enthalten weder Antwortkörper noch Zugangsdaten. Ungültige Requests werden nicht als Erfolg oder leere Ergebnisliste dargestellt. |
| Tests | HTTP-Client mit injiziertem/gemocktem `fetch` getestet | Standardtests benötigen kein echtes Jira-System und senden keine Netzwerkaufrufe. |

Die vorhandenen REST-Beispiele sind Referenzen für Modultrennung und Config-Typisierung, nicht eine fertige Jira-Client-Abstraktion. `pvoutputorg` bringt Axios mit; der Jira-Adapter verwendet den eingebauten Node.js-`fetch`-Client und benötigt keine zusätzliche HTTP-Laufzeitabhängigkeit.

## Bestätigte Entscheidungen für die erste Umsetzung

1. **Zielplattform:** Jira Cloud REST API v3; Server/Data-Center-API v12.0.0/v2 ist nicht Teil des Vorhabens.
2. **Zugangsdaten pro Instanz:** Jeder Nutzer trägt die URL seiner Jira-Site, seine Atlassian-Account-E-Mail und sein eigenes API-Token in der jeweiligen ioBroker-Adapterinstanz ein. Der Adapter verwendet Basic Auth mit E-Mail und Token; das Kontopasswort wird nicht verwendet. Für diesen Weg sind weder OAuth-Cloud-ID noch API-Gateway erforderlich.
3. **Token-Schutz:** Das Token wird wie ein Passwort behandelt: Passwortfeld in der Admin-Konfiguration, geschützt bei der Anzeige und verschlüsselt in der nativen Adapterkonfiguration gespeichert. Dafür sind `protectedNative` und `encryptedNative` in `io-package.json` passend zu verwenden (Muster siehe `ioBroker.daswetter`). Das Token darf nie in Logs, Antworten oder Fehlermeldungen auftauchen.
4. **Projekt und Pflichtfelder:** Zielprojekt und Issue-Typ werden zunächst im Adapter-Admin festgelegt. Weitere im Jira-Projekt erforderliche Felder gibt der Nutzer ebenfalls dort vor; zusätzliche Jira-Felder werden nicht für jeden Aufruf vorausgesetzt. Eine spätere komfortablere Auswahl ist nicht Teil dieses ersten Schritts.
5. **Beschreibung:** Der `createIssue`-Aufrufer übergibt eine Klartextbeschreibung als JSON; der Adapter wandelt sie für Jira Cloud REST API v3 in ADF um.
6. **Aufrufe und Antworten:** `createIssue` und `listIssues` werden über die Messagebox mit JSON-Nutzlast aufgerufen. Das JSON-Format soll spätere additive Erweiterungen ermöglichen. Jeder Aufruf liefert entweder das dokumentierte Erfolgsergebnis oder eine konkrete, strukturierte Fehlermeldung.
7. **Issue-Liste:** Jira Cloud REST API v3 `/rest/api/3/search/jql` mit `nextPageToken` wird für das seitenweise Abrufen verwendet.

## Ergebnis von Phase 1 und Phase 2

### Phase 1: Konfiguration und Messagebox-Vertrag

- Jira-Cloud-Konfiguration, geschütztes Tokenfeld und Callback-Verträge sind implementiert. Erfolgsantworten sind für spätere Befehlsimplementierungen als `{ "ok": true, "result": ... }` vorgesehen; Fehler haben die Form `{ "ok": false, "error": { "code": "...", "message": "..." } }`.
- `createIssue` prüft Summary und optionale Beschreibung; `listIssues` prüft das Seitenlimit (1–100) und den opaken Seitentoken. Gültige Befehle bleiben `NOT_IMPLEMENTED`; unbekannte Befehle und ungültige Nutzlasten liefern konkrete Fehler.
- Weitere Pflichtfelder werden als JSON-Objekt konfiguriert und beim Start geprüft. Das Tokenfeld ist als Passwortfeld sowie in `protectedNative`/`encryptedNative` gekennzeichnet und wird nicht geloggt. Maskierung und verschlüsselte Speicherung müssen vor einer Release-Abnahme praktisch verifiziert werden.

### Phase 2: generischer HTTP-Client (implementiert)

- `JiraCloudClient` nutzt Node.js `fetch`, Basic Auth aus der konfigurierten Atlassian-E-Mail und dem API-Token, JSON-Header und ein standardmäßiges 15-Sekunden-Timeout.
- Der Client beschränkt Requests auf relative Pfade unter `/rest/api/3/`, verweigert Redirects und liefert konkrete Fehler für Authentifizierung, Berechtigungen, Validierungsfehler, Rate Limits, Serverfehler, Netzwerkfehler, Timeouts und ungültige JSON-Antworten. Antwortkörper werden nicht in Fehlermeldungen übernommen.
- Der Client ist noch nicht mit `createIssue` oder `listIssues` verbunden. Es wird weder der Create-Issue-Endpunkt noch die Suche aufgerufen; Befehle bleiben `NOT_IMPLEMENTED`. HTTP-Tests verwenden ausschließlich gemocktes `fetch`.

**Freigabegrenze:** Phase 3 und alle folgenden Phasen sind nicht freigegeben. Insbesondere gibt es noch keine Issue-Erstellung, ADF-Konvertierung oder Issue-Suche. Atlassians Hinweis zu Apps, die API-Tokens einsammeln, bleibt eine separate Release-Prüfung.

## Externe Referenzen

- [Jira Cloud REST API v3 – Introduction](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/): aktuelle Cloud-API, API-Pfade und Berechtigungen.
- [Jira Cloud REST API v3 – Issues](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/): `POST /rest/api/3/issue`; Create-Metadaten bestimmen zulässige Felder. `description` und mehrzeilige Textfelder verwenden ADF.
- [Jira Cloud REST API v3 – Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/): für neue Implementierungen den erweiterten Endpunkt `/rest/api/3/search/jql` verwenden. Der ältere `/rest/api/3/search`-Endpunkt ist als „currently being removed“ markiert.
- [Basic auth for REST APIs](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/): Basic Auth verwendet Atlassian-Account-E-Mail und API-Token; Passwort-Authentifizierung ist deprecated. Die Seite dokumentiert außerdem Atlassians Empfehlung zu OAuth für Integrationen und den Policy-Hinweis zur Erfassung von API-Tokens.
- [`implementierungsplan.md`](implementierungsplan.md): konkrete Cloud-Endpunkte, Befehlsvertrag und Umsetzungsphasen.
