# Implementierungsplan: Jira-Cloud-Tickets erstellen und auflisten

Dieser Plan baut auf [`bestandsaufnahme-und-vorbereitung.md`](bestandsaufnahme-und-vorbereitung.md) auf. Jira Cloud ist das festgelegte Ziel. Der erste Umsetzungsumfang beschränkt sich auf das Erstellen eines neuen Issues in einem konfigurierten Cloud-Projekt und das seitenweise Abrufen der Issues dieses Projekts.

## Ziel und Nicht-Ziele

**Ziel:** Ein ioBroker-Client kann über zwei asynchrone Adapterbefehle ein Issue anlegen bzw. eine Liste vorhandener Issues im fest konfigurierten Cloud-Projekt abrufen. Antworten enthalten verwendbare Jira-IDs/Issue-Keys; Fehler werden für den Aufrufer nachvollziehbar zurückgegeben.

**Nicht Teil des ersten Umfangs:** Jira Data Center/Server, mehrere Projekte pro Aufruf, Issue-Updates/Löschen, Kommentare, Anhänge, Workflows/Übergänge, beliebige JQL-Eingaben, automatische Ermittlung oder Auswahl von Jira-Feldern aus Metadaten (Pflichtfelder werden zunächst manuell im Adapter-Admin konfiguriert) und ein dauerhafter lokaler Cache der Jira-Issues.

## Bestätigte Grundlagen

- Ziel ist Jira Cloud REST API v3. Die Data-Center-Dokumentation `/server/jira/.../v12000` und REST-Pfade `/rest/api/2` sind nicht als Implementierungsvertrag zu verwenden.
- Pro ioBroker-Adapterinstanz trägt der Nutzer Jira-Site-URL, Atlassian-Account-E-Mail und sein selbst erzeugtes API-Token ein. Der Adapter verwendet Basic Auth mit `email:apiToken`; das Atlassian-Kontopasswort wird nicht verwendet. Aufrufe gehen an `<site-url>/rest/api/3/...`; eine Cloud-ID ist nicht erforderlich.
- Das Token wird in der Admin-Oberfläche als Passwort behandelt und maskiert. `io-package.json` kennzeichnet es als `protectedNative` und `encryptedNative`, damit es geschützt und verschlüsselt gespeichert wird. Es darf nie in Logs, Antworten oder Fehlermeldungen erscheinen.
- Zielprojekt, Issue-Typ und weitere projektspezifische Pflichtfelder werden zunächst im Adapter-Admin konfiguriert. Aufrufe referenzieren die konfigurierte Projekt-/Feldkonfiguration statt diese Werte bei jedem Issue mitzugeben.
- Die Zielidentität muss im Zielprojekt mindestens Browse- und Create-Issue-Berechtigungen haben.
- `createIssue` nimmt eine Klartextbeschreibung entgegen; der Adapter konvertiert sie in ADF für Jira Cloud REST API v3.
- **Veröffentlichungshinweis:** Atlassians Basic-Auth-Dokumentation warnt, dass Apps, die API-Tokens von Nutzern einsammeln, nicht den Cloud-App-Anforderungen entsprechen. Diese Policy-Prüfung ist vor einer öffentlichen Veröffentlichung separat zu erledigen; sie ändert die beschlossene technische Konfiguration pro Adapterinstanz nicht.

## ioBroker-Schnittstelle

`createIssue` und `listIssues` verwenden die ioBroker-Messagebox mit JSON-Nutzlasten. Die JSON-Form ist erweiterbar. Antworten verwenden den Umschlag `{ "ok": true, "result": ... }` oder `{ "ok": false, "error": { "code": "...", "message": "..." } }`. `common.messagebox` ist aktiviert. Derzeit liefern gültige Befehle `NOT_IMPLEMENTED`, da Jira-HTTP-Aufrufe nicht Teil der freigegebenen Phase 1 sind.

### `createIssue`

Request:

```json
{
  "summary": "Fehlerbericht aus ioBroker",
  "description": "Details zum Fehler"
}
```

`description` ist für den Aufrufer Klartext; eine spätere freigegebene Phase wandelt ihn für Jira Cloud in ADF um. Projekt, Issue-Typ und zusätzliche Pflichtfelder stammen aus der Adapterkonfiguration. Der spätere Erfolg liefert mindestens `{ "ok": true, "result": { "id": "...", "key": "PROJ-123", "self": "https://..." } }`; Fehler verwenden den oben beschriebenen Umschlag. In Phase 1 wird ein gültiger Request mit `NOT_IMPLEMENTED` abgewiesen. Die JSON-Nutzlast bleibt erweiterbar.

### `listIssues`

Request:

```json
{
  "maxResults": 50,
  "nextPageToken": "<optional token returned by previous page>"
}
```

`maxResults` ist optional und muss, wenn angegeben, eine ganze Zahl von 1 bis 100 sein; ohne Angabe wird später die konfigurierte Standardseitengröße verwendet. Der Token ist beim ersten Aufruf nicht gesetzt und wird bei Folgeseiten unverändert weitergereicht. Die Abfrage wird ausschließlich für das konfigurierte Projekt aufgebaut (sinngemäß `project = <key> ORDER BY created DESC`). JQL und weitere Werte werden mit `URLSearchParams` kodiert. Die spätere Suche ist nicht Teil von Phase 1.

Der spätere Erfolg gibt innerhalb von `result` `issues`, `isLast` und - falls Jira eine weitere Seite meldet - den `nextPageToken` zurück. Die `issues`-Liste enthält mindestens `id`, `key`, `summary`, `issuetype`, `status`, `created` und `updated`. Die Cloud-Suche kann die bisherige Offset-Antwort mit `startAt`/`total` nicht voraussetzen; der Aufrufer verwendet den opaken Token zur nächsten Seite. Unbegrenztes Abrufen sämtlicher Treffer in einer einzelnen Antwort ist nicht vorgesehen. Fehler liefern einen konkreten strukturierten Fehler mit Code und Meldung, niemals eine Erfolgssignatur oder leere Ergebnisliste als Ersatz für einen API-Fehler.

> Die Befehle `createIssue` und `listIssues` sowie JSON als Request-Format sind entschieden. JSON-Request- und Response-Felder sollen kompatibel erweiterbar bleiben.

## Phasen

### Phase 1: Cloud-Konfiguration und Aufrufvertrag (implementiert)

1. Jira-Site-URL, Atlassian-Account-E-Mail, API-Token, Projekt-Schlüssel, Issue-Typ, zusätzliche Pflichtfelder (JSON-Objekt) und Standard-Seitenlimit sind im Admin konfigurierbar und in `native` sowie `AdapterConfig` typisiert.
2. Das API-Token ist ein Passwortfeld und als `protectedNative`/`encryptedNative` markiert. Es wird nicht geloggt. Die tatsächliche Maskierung und verschlüsselte Speicherung müssen vor einer Release-Abnahme noch im ioBroker-Config-Lifecycle praktisch verifiziert werden.
3. Zusätzliche Jira-Pflichtfelder werden als JSON-Objekt konfiguriert und beim Adapterstart validiert. Ihre Übertragung an Jira gehört zu einer späteren freigegebenen Implementierungsphase.
4. Messagebox ist aktiviert. `createIssue` validiert nicht-leere Summary und optionale Textbeschreibung; `listIssues` validiert Seitenlimit und opaken Seitentoken. Unbekannte Befehle und ungültige Requests erhalten strukturierte Fehlerantworten.
5. Gültige Requests erhalten `NOT_IMPLEMENTED`. Es werden keine Jira-HTTP-Aufrufe ausgeführt. Die JSON-Nutzlast akzeptiert zusätzliche Eigenschaften, damit der Vertrag später erweitert werden kann.
6. Die generierte Demo-Logik und der nicht mehr verwendete HTML-Admin-Tab sind entfernt. Tests decken den Phase-1-Vertrag und die Konfigurationsvalidierung ab.

**Abnahme Phase 1:** Konfiguration und Vertrag sind implementiert; kein Demo-State und keine Beispielzugang-Prüfung beim Start; keine Secrets in Logs. Für jede Message mit Callback gibt es eine konkrete Antwort. Erfolgreiche Jira-Ergebnisse werden erst nach Implementierung und Freigabe der späteren Phasen geliefert. Atlassians Token-Policy-Hinweis bleibt vor öffentlicher Veröffentlichung separat zu prüfen.

**Freigabegrenze:** Phase 3 und spätere Phasen sind nicht freigegeben. Keine Issue-Erstellung, ADF-Konvertierung oder Suche.

### Phase 2: Jira-Cloud-HTTP-Client (implementiert)

1. Der isolierte [`JiraCloudClient`](../src/lib/jira-cloud-client.ts) verwendet das globale Node.js-`fetch`; es ist keine zusätzliche HTTP-Laufzeitabhängigkeit nötig.
2. Der Client akzeptiert eine HTTPS-Jira-Cloud-Site ohne Kontextpfad und baut die Basis `<site-url>/rest/api/3/`. Nur relative Pfade unter dieser Basis sind zulässig; Redirects werden verweigert.
3. Basic Auth wird aus der konfigurierten Atlassian-Account-E-Mail und dem Nutzer-API-Token gebildet. Kein Kontopasswort wird verwendet. Credentials und Antwortkörper erscheinen nicht in Fehlertexten oder Logs.
4. JSON-Anfragen erhalten `Accept: application/json` sowie bei vorhandenem Body `Content-Type: application/json`. Erfolg wird als JSON geparst; HTTP 204 ist ein expliziter No-Content-Fall. Ungültiges oder leeres JSON führt zu `JIRA_INVALID_RESPONSE`.
5. Der Standard-Timeout beträgt 15 Sekunden. HTTP-Status, Authentifizierungs-/Berechtigungsfehler, Jira-Validierungsfehler, Rate Limits, Serverfehler, Netzwerkfehler und Timeout werden mit konkreten Fehlercodes gemeldet.
6. Tests verwenden injiziertes `fetch`; es gibt keinen Live-Jira-Smoke-Test und die Messagebox-Befehle verwenden den Client noch nicht.

**Abnahme Phase 2:** Der HTTP-Client ist eigenständig testbar und liefert bei Erfolg typisierte JSON-Daten beziehungsweise bei Fehlern eine strukturierte, secret-freie Exception. Er implementiert keine Jira-Fachoperation. `createIssue` und `listIssues` antworten weiterhin mit `NOT_IMPLEMENTED`; weder `POST /rest/api/3/issue` noch eine Suchressource wird aufgerufen.

### Phase 3: Issue-Erstellung

1. `createIssue`-Payload validieren: Summary erforderlich und nicht leer; Description gemäß Vertrag prüfen; keine ungeprüften Projekt-/Issue-Typ-Werte aus dem Aufruf akzeptieren.
2. Für Klartext-Description ein gültiges minimales ADF-Dokument erzeugen (Document → Paragraph → Text). JSON für `POST /rest/api/3/issue` mit `fields.project.key`, `fields.issuetype.id`, `fields.summary` und `fields.description` erzeugen. Projekt- und Typ-spezifische Pflichtfelder vorab über Create-Metadaten prüfen oder verständliche Jira-Validierungsfehler melden.
3. Erfolgsstatus `201` und Jira-Antwort mit `id`, `key` und `self` validieren, bevor eine positive Antwort an den Aufrufer gesendet wird. Bei Create-Fehlern Jira-Feldfehler verständlich zurückgeben.
4. Wiederholungen eines POST bei Timeout nicht automatisch ausführen: Jira könnte das Issue bereits angelegt haben, obwohl die Antwort verloren ging.

**Abnahme:** Gültige Requests führen zu genau einem API-Aufruf und liefern den Jira-Issue-Key; Klartextbeschreibung wird in gültiges ADF umgewandelt; ungültige Eingaben und Jira-Validierungsfehler werden explizit beantwortet.

### Phase 4: Projektliste

1. `listIssues` auf den erweiterten `GET /rest/api/3/search/jql`-Endpunkt abbilden, mit fest auf das konfigurierte Projekt eingeschränktem JQL und Sortierung nach Erstellungsdatum absteigend. Den klassischen `/rest/api/3/search`-Endpunkt nicht verwenden, da Atlassian ihn als in Entfernung markiert.
2. `maxResults` begrenzen; `nextPageToken` beim Folgeruf als opaken Token weitergeben. Erforderliche Felder explizit anfordern, statt alle Felder oder große Felder wie Kommentare standardmäßig mitzulesen.
3. `issues`, `isLast` und `nextPageToken` strukturell validieren und die nötigen Felder in eine stabile, adapterseitige Antwortform überführen. Eine leere Trefferliste ist nur bei erfolgreicher Suche zulässig.

**Abnahme:** Projektfilter, Query-Encoding und Token-Paging sind korrekt; Antwort enthält die tatsächlich von Cloud gelieferte Paging-Metadaten; HTTP-/Jira-Fehler werden nicht als leere Ergebnisse verschluckt.

### Phase 5: Tests, Dokumentation und Live-Smoke-Test

1. Unit-Tests für Eingabevalidierung, Request-Body, URL-/JQL-Kodierung, Paging, Erfolgsmapping und Fehlerantworten ergänzen. HTTP-Aufrufe mocken; keine echten Tokens in Testdaten.
2. Messagebox-Tests für beide Befehle ergänzen: Antwort bei Erfolg, ungültigen Eingaben, unbekanntem Befehl und API-Fehlern.
3. `npm run check`, `npm test`, `npm run lint` und `npm run build` ausführen.
4. Manuell gegen ein dediziertes Jira-Testprojekt mit einem eingeschränkten Servicekonto prüfen: Testticket erstellen, Ticketseite abfragen, mehrere Seiten ablaufen. Live-Test nicht gegen ein produktives Projekt ausführen, sofern das nicht ausdrücklich autorisiert ist.
5. README/Adapter-Hilfe um Einrichtung, Authentifizierung, `sendTo`-Beispiele, Erfolg-/Fehlerantworten, Paging und Konfiguration zusätzlicher Jira-Pflichtfelder ergänzen.

**Abnahme:** Standardtests benötigen keine Jira-Instanz; Build/Lint/Tests sind erfolgreich; ein separater Live-Smoke-Test ist klar als ausgeführt oder ausstehend dokumentiert.

## Jira-Cloud-API-Zuordnung

| Vorgang | REST-Ressource | Für den ersten Umfang |
|---|---|---|
| Issue anlegen | `POST /rest/api/3/issue` | `fields.project.key`, `fields.issuetype.id`, `fields.summary`, `fields.description` als ADF; erfolgreiche Antwort mit Issue-ID, -Key und `self` |
| Projekt-Issues suchen | `GET /rest/api/3/search/jql` | JQL für das konfigurierte Projekt; `maxResults`, optionaler `nextPageToken` und eingeschränkte Feldliste; Antwort mit `issues`, `isLast` und ggf. Folgetoken |
| Erforderliche Erstellungsfelder untersuchen | `GET /rest/api/3/issue/createmeta/{projectIdOrKey}/issuetypes/{issueTypeId}` | Projekt-/Issue-Typ-spezifische Feldmetadaten und Pflichtfelder ermitteln; Berechtigungen und konkrete Zielprojektkonfiguration beachten |
| API-Basis | `<site-url>/rest/api/3` | Site-URL und Token des Nutzers aus der Adapterkonfiguration; keine Cloud-ID erforderlich |

Die ältere Jira-Cloud-Suche `GET /rest/api/3/search` ist in Atlassians aktueller Dokumentation als „currently being removed“ gekennzeichnet und ist daher ausdrücklich nicht die geplante Ressource.

## Referenzen

- [Jira Cloud REST API v3 – Introduction](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/): API-Version, Ressourcenpfade, Berechtigungen und Pagination.
- [Jira Cloud REST API v3 – Issues](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/): Issue-Erstellung, HTTP-Status und Create-Metadaten; `description` erfordert ADF.
- [Jira Cloud REST API v3 – Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/): `GET /rest/api/3/search/jql` und Token-Paging; klassische Search-Ressource ist als in Entfernung markiert.
- [Basic auth for REST APIs](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/): der gewählte Basic-Auth-Weg verwendet Atlassian-Account-E-Mail und persönliches API-Token; Passwörter sind deprecated. Atlassian weist darauf hin, dass Apps, die Tokens einsammeln, nicht den Cloud-App-Anforderungen entsprechen; Veröffentlichung/Verteilung separat prüfen.
- [`bestandsaufnahme-und-vorbereitung.md`](bestandsaufnahme-und-vorbereitung.md): Repository-Bestand, Adaptervergleiche und Cloud-Vorbedingungen.
