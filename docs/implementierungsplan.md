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

`createIssue` und `listIssues` verwenden die ioBroker-Messagebox mit JSON-Nutzlasten. Die JSON-Form ist erweiterbar. Antworten verwenden den Umschlag `{ "ok": true, "result": ... }` oder `{ "ok": false, "error": { "code": "...", "message": "..." } }`. `common.messagebox` ist aktiviert. Phase 3 implementiert `createIssue`, Phase 4 implementiert `listIssues`.

### `createIssue`

Request:

```json
{
  "summary": "Fehlerbericht aus ioBroker",
  "description": "Details zum Fehler"
}
```

`description` ist für den Aufrufer Klartext und wird in ADF umgewandelt. Projekt, Issue-Typ und zusätzliche Pflichtfelder stammen aus der Adapterkonfiguration. Der Erfolg liefert `{ "ok": true, "result": { "id": "...", "key": "PROJ-123", "self": "https://..." } }`; Fehler verwenden den oben beschriebenen Umschlag. `createIssue` ist ab Phase 3 implementiert.

### `listIssues`

Request:

```json
{
  "maxResults": 50,
  "nextPageToken": "<optional token returned by previous page>"
}
```

`maxResults` ist optional und muss, wenn angegeben, eine ganze Zahl von 1 bis 100 sein; ohne Angabe wird die konfigurierte Standardseitengröße verwendet. Der Token ist beim ersten Aufruf nicht gesetzt und wird bei Folgeseiten unverändert weitergereicht. Die Abfrage wird ausschließlich für das konfigurierte Projekt aufgebaut (`project = <key> ORDER BY created DESC`). JQL und weitere Werte werden mit `URLSearchParams` kodiert. Diese Funktion ist in Phase 4 implementiert.

Der Erfolg enthält innerhalb von `result` `issues`, `isLast` und - falls Jira eine weitere Seite meldet - den `nextPageToken`. Die `issues`-Liste enthält mindestens `id`, `key`, `summary`, `issuetype`, `status`, `created` und `updated`. Die Cloud-Suche setzt die bisherige Offset-Antwort mit `startAt`/`total` nicht voraus; der Aufrufer verwendet den opaken Token zur nächsten Seite. Unbegrenztes Abrufen sämtlicher Treffer in einer einzelnen Antwort ist nicht vorgesehen. Fehler liefern konkrete strukturierte Fehler und werden niemals als Erfolg oder leere Liste verschluckt.

> Die Befehle `createIssue` und `listIssues` sowie JSON als Request-Format sind entschieden. JSON-Request- und Response-Felder sollen kompatibel erweiterbar bleiben.

## Phasen

### Phase 1: Cloud-Konfiguration und Aufrufvertrag (implementiert)

1. Jira-Site-URL, Atlassian-Account-E-Mail, API-Token, Projekt-Schlüssel, Issue-Typ, zusätzliche Pflichtfelder (JSON-Objekt) und Standard-Seitenlimit sind im Admin konfigurierbar und in `native` sowie `AdapterConfig` typisiert.
2. Das API-Token ist ein Passwortfeld und als `protectedNative`/`encryptedNative` markiert. Es wird nicht geloggt. Die tatsächliche Maskierung und verschlüsselte Speicherung müssen vor einer Release-Abnahme noch im ioBroker-Config-Lifecycle praktisch verifiziert werden.
3. Zusätzliche Jira-Pflichtfelder werden als JSON-Objekt konfiguriert und beim Adapterstart validiert. Ihre Übertragung an Jira gehört zu einer späteren freigegebenen Implementierungsphase.
4. Messagebox ist aktiviert. `createIssue` validiert nicht-leere Summary und optionale Textbeschreibung; `listIssues` validiert Seitenlimit und opaken Seitentoken. Unbekannte Befehle und ungültige Requests erhalten strukturierte Fehlerantworten.
5. Gültige Requests erhalten `NOT_IMPLEMENTED`. Es werden keine Jira-HTTP-Aufrufe ausgeführt. Die JSON-Nutzlast akzeptiert zusätzliche Eigenschaften, damit der Vertrag später erweitert werden kann.
6. Die generierte Demo-Logik und der nicht mehr verwendete HTML-Admin-Tab sind entfernt. Tests decken den Phase-1-Vertrag und die Konfigurationsvalidierung ab.

**Abnahme Phase 1:** Zum Abschluss dieser Phase waren Konfiguration und Vertrag implementiert; es gab keinen Demo-State und keine Beispielzugang-Prüfung beim Start. Für jede Message mit Callback gab es eine konkrete Antwort; Jira-Ergebnisse blieben bis zu einer späteren freigegebenen Implementierungsphase aus. Phase 3 implementiert inzwischen die Issue-Erstellung. Atlassians Token-Policy-Hinweis bleibt vor öffentlicher Veröffentlichung separat zu prüfen.

**Freigabegrenze:** Phase 4 und spätere Phasen sind nicht freigegeben. Issue-Erstellung ist in Phase 3 umgesetzt; Suche und breitere Release-/Live-Smoke-Tests sind weiterhin gesperrt.

### Phase 2: Jira-Cloud-HTTP-Client (implementiert)

1. Der isolierte [`JiraCloudClient`](../src/lib/jira-cloud-client.ts) verwendet das globale Node.js-`fetch`; es ist keine zusätzliche HTTP-Laufzeitabhängigkeit nötig.
2. Der Client akzeptiert eine HTTPS-Jira-Cloud-Site ohne Kontextpfad und baut die Basis `<site-url>/rest/api/3/`. Nur relative Pfade unter dieser Basis sind zulässig; Redirects werden verweigert.
3. Basic Auth wird aus der konfigurierten Atlassian-Account-E-Mail und dem Nutzer-API-Token gebildet. Kein Kontopasswort wird verwendet. Credentials und Antwortkörper erscheinen nicht in Fehlertexten oder Logs.
4. JSON-Anfragen erhalten `Accept: application/json` sowie bei vorhandenem Body `Content-Type: application/json`. Erfolg wird als JSON geparst; HTTP 204 ist ein expliziter No-Content-Fall. Ungültiges oder leeres JSON führt zu `JIRA_INVALID_RESPONSE`.
5. Der Standard-Timeout beträgt 15 Sekunden. HTTP-Status, Authentifizierungs-/Berechtigungsfehler, Jira-Validierungsfehler, Rate Limits, Serverfehler, Netzwerkfehler und Timeout werden mit konkreten Fehlercodes gemeldet.
6. Tests verwenden injiziertes `fetch`; es gibt keinen Live-Jira-Smoke-Test und die Messagebox-Befehle verwenden den Client noch nicht.

**Abnahme Phase 2:** Zum Abschluss dieser Phase war der HTTP-Client eigenständig testbar und lieferte bei Erfolg typisierte JSON-Daten beziehungsweise bei Fehlern eine strukturierte, secret-freie Exception. Er implementierte selbst keine Jira-Fachoperation. Zu diesem Zeitpunkt antworteten `createIssue` und `listIssues` noch mit `NOT_IMPLEMENTED`; Phase 3 hat inzwischen `createIssue` angebunden, während `listIssues` bis zur Freigabe von Phase 4 nicht implementiert ist.

### Phase 3: Issue-Erstellung (implementiert)

1. `createIssue` validiert eine nicht-leere Summary, optionale Textbeschreibung und administrative Pflichtfelder. Projekt und Issue-Typ werden ausschließlich aus der Instanzkonfiguration übernommen; konfigurierte zusätzliche Felder überschreiben gleichnamige optionale Request-Felder.
2. Nicht-leere Klartextbeschreibung wird absatzweise in ADF konvertiert. Der Request sendet `fields.project.key`, `fields.issuetype.id`, `fields.summary`, optionale ADF-`fields.description` und zusätzliche Jira-Felder per `POST /rest/api/3/issue`.
3. Nur HTTP `201` mit nicht-leerer `id`, `key` und gültiger HTTPS-`self`-URL auf derselben Site ergibt Erfolg. Jira-HTTP-Fehler und ungültige Antwortdaten werden als konkrete Fehler zurückgegeben.
4. Es gibt keine automatischen Wiederholungen bei Timeout, weil Jira das Issue bereits angelegt haben könnte.

**Abnahme Phase 3:** Gültige Requests führen zu genau einem POST und liefern den validierten Jira-Issue-Key; ungültige Requests, API-Fehler und fehlerhafte Erfolgskörper erhalten strukturierte Fehler. Tests verwenden gemocktes `fetch`; kein Live-Smoke-Test wurde ausgeführt.

### Phase 4: Projektliste (implementiert)

1. `listIssues` auf den erweiterten `GET /rest/api/3/search/jql`-Endpunkt abbilden, mit fest auf das konfigurierte Projekt eingeschränktem JQL und Sortierung nach Erstellungsdatum absteigend. Den klassischen `/rest/api/3/search`-Endpunkt nicht verwenden, da Atlassian ihn als in Entfernung markiert.
2. `maxResults` begrenzen; `nextPageToken` beim Folgeruf als opaken Token weitergeben. Erforderliche Felder explizit anfordern, statt alle Felder oder große Felder wie Kommentare standardmäßig mitzulesen.
3. `issues`, `isLast` und `nextPageToken` strukturell validieren und die nötigen Felder in eine stabile, adapterseitige Antwortform überführen. Eine leere Trefferliste ist nur bei erfolgreicher Suche zulässig.

**Abnahme Phase 4:** `listIssues` verwendet den erweiterten Search-Endpunkt, kodiert JQL und Paging-Parameter, übernimmt die konfigurierte Standardseitengröße, reicht den opaken Token weiter und bildet die Cloud-Antwort auf die stabile Adapterform ab. Eine leere Liste ist nur bei erfolgreicher Suche zulässig. HTTP-/Jira-Fehler werden nicht als leere Ergebnisse verschluckt. Focused Tests decken URL-/JQL-Kodierung, Default-Seitengröße, Token-Paging, Erfolgsmapping, leere Endseite und Fehlerfälle ab. Ein Live-Smoke-Test gegen Jira steht noch aus.

### Phase 5: Abschluss-Tests, Dokumentation und Live-Smoke-Test (nicht freigegeben)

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
