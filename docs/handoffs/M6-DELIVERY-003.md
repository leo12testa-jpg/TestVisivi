# Handoff M6-DELIVERY-003 — TestVisivi (locale, sintetico, non pubblicato)

Branch `feat/visionlab26-m6-delivery-003`, base `d1e72f9`. Nessun deploy, nessuna modifica a regole pubblicate, nessun dato reale. Lo storico JET non è stato modificato.

Handoff completo, con i risultati del Worker e le decisioni: VISUAL-TRAINING `work/visionlab-m6-delivery-003`, file `docs/ai/handoffs/M6-DELIVERY-003.md`.

## Commit

| Commit | Contenuto |
|---|---|
| `164e8f7` | `security/firestore.neurovision-candidate.rules`: marcatore di revoca granulare M6 (nasconde solo `visionlabAngularCurrent`). Identico alla copia in VisionLab. |
| `e7324fe` | `tests/visionlab-pwa.cjs`: SW v125, pulizia della cache v124, moduli angolari in precache, `TEST_URL`, richieste esterne bloccate. |
| `7284690` | Harness `pdf-multiplo` (archivio radar, radar-config). |
| `d12c44e` | **Fix app**: `js/page-pdf-multiplo.js` produceva `checked="false"`, che lascia la casella selezionata. Ora l'attributo viene omesso. |
| `9ff67ff` | `browser.cjs`: asserzioni radar v123. |
| `9cbcf00` | `browser.cjs`: contenuto PDF verificato sul testo estratto invece che sulla dimensione. |
| `761bf99` | `real-export-compat`: etichetta breve e formato reale del tempo di reazione. |
| `bd9379c` | Fixture del normalizzatore con 'Pro Action / Reaction' e pedana360. |
| `212c349` | `tests/visionlab-angular-browser.cjs` (nuovo) e fix della tabella VMT-AD01 su smartphone (`js/visionlab-angular-archive-page.mjs`). |

## Test eseguiti

| Test | Esito |
|---|---|
| `node --test tests/*.test.cjs tests/*.test.mjs` con `CANVAS_PATH`, `DOM_PATH` e `VISIONLAB_ANGULAR_CONTRACT=<VisionLab>/cloud/visionlab-angular-contract.mjs` | 34/34 |
| `pdf-multiplo` | OK |
| `squadre-rapide` | OK |
| `visionlab-pwa.cjs` | exit 0 |
| `visionlab-angular-browser.cjs` | OK |
| `browser.cjs` | **exit 1**, vedi sotto |

`visionlab-angular-browser.cjs`:
- girato sotto `firebase emulators:exec --only firestore,auth` con `TV_FIRESTORE_PORT=8870`, `TV_AUTH_PORT=9870` e un server statico su 127.0.0.1;
- desktop, tablet e smartphone senza overflow né clipping;
- il marcatore nasconde la sezione; con il flag spento la sezione non c'è;
- nessuna richiesta esterna.

`browser.cjs` fallisce solo sul controllo console e richieste esterne, per lo stemma Bologna FC caricato da upload.wikimedia.org (`js/pdf-export.js:1035`, dal commit 36be81b). È una decisione di prodotto: bundle locale, whitelist o mantenimento.

## Da decidere

- Stemma Wikimedia (sopra).
- Alias per i nomi lunghi Jet («Pro Action and Reaction Time»), che dal commit 00f87bc non vengono riconosciuti senza chiave salvata.
- Pubblicazione delle regole: pacchetto minimo in VisionLab `integrations/testvisivi/rules-update/`. Non pubblicato.
