# Piano delle Modifiche e Ottimizzazioni per Syno Photos Slideshow

Questo documento riassume le modifiche e le ottimizzazioni identificate per rendere l'applicazione più veloce, stabile e resiliente, specificamente per l'esecuzione su client **Raspberry Pi 1 con DietPi in kiosk mode** e server Node.js su **Synology NAS**.

> **Nota:** Come da specifica, l'invalidazione della cache ad ogni ciclo completo (al raggiungimento dell'indice 0) viene **mantenuta**, in modo da garantire foto sempre diverse ad ogni giro di slideshow.

---

## 1. Correzione Bug e Stabilità Critica

### [x] Task 1.1: Evitare la memorizzazione in cache di risultati vuoti o errori
- **Stato:** Completato
- **File impattati:** `src/component/ui/photoContainer.tsx`, `src/actions/photos.action.ts`
- **Problema:** Quando il login verso Synology o il caricamento foto fallisce, `getCachedPhotos()` restituisce `{ token: "", sid: "", photos: [] }`. Con la direttiva `"use cache"`, Next.js memorizza questo array vuoto per 1 ora. `Photo` reindirizza all'infinito su `/`, bloccando il kiosk sulla barra circolare di caricamento (`PhotoSkeleton`).
- **Intervento:** 
  - Non memorizzare nella cache il valore se `photos.length === 0`.
  - In caso di errore temporaneo durante il fetch, restituire l'ultima lista valida disponibile (stale-while-revalidate / fallback in memoria) invece di un array vuoto.

---

### [x] Task 1.2: Correzione del path thumbnail (`/mo/sharing`) che genera "URL non esiste"
- **Stato:** Completato
- **File impattati:** `src/utils/utils.ts` (funzione `getItemThumbnailUrlByCacheKey`)
- **Problema:** La funzione richiama `getCgiUrl(config, true)`, forzando il parametro `addMoSharing = true`. Se l'utente non utilizza un album condiviso pubblico con passphrase (ma usa foto personali o spazio condiviso), Synology riceve la richiesta su `/mo/sharing/webapi/entry.cgi` e risponde con la pagina HTML di errore standard di Synology: *"Spiacenti, la pagina cercata non è stata trovata"*.
- **Intervento:** 
  - Condizionare `addMoSharing` alla reale presenza di `config.synology.passphraseSharedAlbum`. Se non è un album condiviso, puntare a `/webapi/entry.cgi`.

---

### [x] Task 1.3: Gestione centralizzata del session token (`sid`) e rinnovo trasparente
- **Stato:** Completato
- **File impattati:** `src/app/api/thumbnail/route.ts`, `src/component/ui/photo.tsx`, `src/actions/synologyAuth.ts`
- **Problema:** Il client genera URL del tipo `/api/thumbnail?cache_key=...&token=...&sid=...`. Il `sid` di Synology scade dopo 15-30 minuti di inattività sessione. Quando scade, tutte le successive richieste di thumbnail falliscono con errore HTTP 400 o codice API 119 (*Session expired*).
- **Intervento:** 
  - Rimuovere `token` e `sid` dai parametri della query string nell'URL esposto al client (passare solo `cache_key`).
  - Far gestire l'autenticazione lato server all'interno della route `/api/thumbnail`: se la chiamata a Synology risponde con errore di autenticazione/sessione scaduta, effettuare automaticamente un nuovo login, aggiornare il `sid` e ritentare la richiesta in modo trasparente.

---

### [x] Task 1.4: Aumento del timeout di login per risveglio dischi Synology
- **Stato:** Completato
- **File impattati:** `src/actions/synologyAuth.ts`
- **Problema:** Il timeout del login è impostato a soli 5000ms (5 secondi). Se gli hard disk del Synology NAS sono in standby (spin-down) o il NAS è impegnato in altre attività, il login supera i 5s, scatta l'abort controller e il login fallisce silenziosamente.
- **Intervento:**
  - Portare il timeout di login ad almeno 15-20 secondi e gestire fino a 2 tentativi di retry prima di considerare il login fallito.

---

## 2. Resilienza Kiosk Mode (Nessun Blocco Richiede Intervento Manuale)

### [x] Task 2.1: Auto-recovery automatico su schermata di errore ("Try again")
- **Stato:** Completato
- **File impattati:** `src/app/error.tsx`, `src/app/global-error.tsx`
- **Problema:** In caso di errore durante il rendering, Next.js mostra la pagina con il pulsante `Try again`. Sul Raspberry Pi 1 in kiosk mode non ci sono mouse né tastiera, rendendo impossibile cliccare il pulsante e costringendo al riavvio fisico.
- **Intervento:**
  - Aggiungere un `useEffect` con timer di fallback (es. 10 secondi) che invoca automaticamente `reset()` o esegue `window.location.reload()`, ripristinando autonomamente il funzionamento dello slideshow.

---

### [x] Task 2.2: Gestione automatica errori di caricamento immagine
- **Stato:** Completato
- **File impattati:** `src/component/ui/refreshImage.tsx` (o nuovo componente client dello slideshow)
- **Problema:** Se una singola foto non viene caricata o risulta corrotta, l'interfaccia può rimanere bloccata o mostrare uno schermo vuoto.
- **Intervento:**
  - Aggiungere un gestore `onError` sul tag dell'immagine che, dopo 2 secondi di attesa, fa avanzare automaticamente la visualizzazione alla foto successiva.

---

## 3. Ottimizzazione Performance per Raspberry Pi 1 (DietPi Kiosk)

### [ ] Task 3.1: Passaggio da navigazione server (`router.push`) a slideshow client-side
- **File impattati:** `src/app/slideshow/[index]/page.tsx`, `src/component/ui/photoContainer.tsx`, `src/component/ui/refreshImage.tsx`
- **Problema:** Eseguire `router.push('/slideshow/[nextIndex]')` ogni 30 secondi richiede al Raspberry Pi 1 (CPU ARMv6 700MHz, 512MB RAM) di fare una richiesta HTTP per il payload RSC, parsare i dati di React Server Components e riconciliare il virtual DOM. Questo satura la CPU, provoca ritardi, accumula cache nel client router di Next.js (portando all'esaurimento memoria di Chromium) e causa il frequente apparire dello spinner `loading.tsx`.
- **Intervento:**
  - Mantenere la pagina fissa (senza navigare tra route diverse).
  - Gestire l'indice della foto corrente tramite stato React locale (`currentIndex`).
  - **Mantenimento revalidate:** Quando il ciclo raggiunge la fine (indice torna a 0), eseguire in background la richiesta di revalidation `/api/revalidate/photos` e recuperare la nuova lista aggiornata di foto, senza bloccare la visualizzazione corrente.

---

### [x] Task 3.2: Pre-caricamento (preload/prefetch) dell'immagine successiva
- **Stato:** Completato
- **File impattati:** `src/component/ui/photo.tsx`, `src/component/ui/refreshImage.tsx`, `src/component/ui/__tests__/refreshImage.test.tsx`
- **Problema:** Attualmente il browser scarica l'immagine solo dopo che è scattato il cambio slide, generando una transizione lenta con schermo nero o visualizzazione dello skeleton.
- **Intervento:**
  - 5-10 secondi prima dello scatto del timer, pre-caricare in background l'immagine successiva (es. tramite un oggetto `new Image().src = nextSrc` o link preload).
  - Al momento del cambio slide, l'immagine è già pronta nella memoria del browser, rendendo il passaggio immediato e fluido.

---

### [x] Task 3.3: Disattivazione ottimizzazione immagini Next.js per alleggerire la CPU
- **Stato:** Completato
- **File impattati:** `next.config.mjs`
- **Problema:** Di default Next.js fa transitare le immagini da `/_next/image`, rielaborandole con Sharp/Squoosh lato server. Questo impiega inutilmente la CPU del Synology NAS, quando Synology Photos fornisce già miniature ottimizzate (`size=xl`).
- **Intervento:**
  - Aggiungere `images: { unoptimized: true }` in `next.config.mjs` (oppure usare il tag nativo `<img>`).

---

### [ ] Task 3.4: Semplificazione delle transizioni grafiche per Chromium 104 su ARMv6
- **File impattati:** `src/component/ui/refreshImage.tsx`
- **Problema:** `unstable_ViewTransition` di React 19 / View Transitions API non è supportata stabilmente su Chromium 104 per ARMv6 senza estensioni NEON e causa rallentamenti grafici e glitch.
- **Intervento:**
  - Utilizzare due tag `<img>` con dissolvenza CSS standard (`opacity` con `transition: opacity 1s ease-in-out`), estremamente leggera e pienamente accelerabile anche da hardware datato.

---

## 4. Ottimizzazione delle Chiamate al Synology NAS

### [x] Task 4.1: Scaglionamento (batching) delle query multi-anno
- **Stato:** Completato
- **File impattati:** `src/actions/photos.action.ts` (funzione `photosSamePeriod`)
- **Problema:** Attualmente viene generata una richiesta per ogni anno (`startYear` fino a `currentYear`) tutte contemporaneamente con `Promise.allSettled`. Se sono presenti 15-20 anni di foto, partono 15-20 richieste simultanee a Synology Photos, sovraccaricando il database del NAS ad ogni revalidation.
- **Intervento:**
  - Eseguire le richieste per anno a gruppi (lotti di 3-4 query parallele) con una breve pausa, oppure interrogare solo gli anni effettivamente indicizzati, evitando picchi di carico e timeout.
