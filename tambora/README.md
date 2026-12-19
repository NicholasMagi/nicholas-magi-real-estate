# TAMBORA – Il ritmo della tribù

Gioco ritmico strategico paleolitico. Guidi una tribù suonando quattro tamburi: **TA, TUM, KA, PON**.
Tutto è originale e generato dal codice: grafica disegnata su canvas, suoni e musica sintetizzati con Web Audio.
Non servono immagini, file audio, librerie o installazioni.

## Avvio
I file sono statici. Serve un qualunque server web (il gioco non va aperto con `file://`):

```bash
cd tambora && python3 -m http.server 8000
```

Poi apri `http://localhost:8000` sul computer, oppure `http://<IP-del-computer>:8000` dal telefono sulla stessa rete Wi-Fi.

## Comandi (4 colpi, uno per battito)
| Comando | Sequenza | Effetto |
|---|---|---|
| MARCIA  | TA · TA · TUM · TA   | la tribù avanza |
| ATTACCO | KA · TA · KA · PON   | lance e frombole, con avvicinamento |
| DIFESA  | TUM · KA · TUM · TUM | scudi alzati (danni ×0,25) fino al comando successivo |
| CARICA  | PON · KA · PON · KA  | balzo in avanti e colpi ×1,5, ma la tribù subisce +30% danni |

Ogni tamburo apre un solo comando. Dopo i 4 colpi la tribù risponde per 4 battiti: in quel momento il giocatore resta in silenzio.
Se il comando successivo parte subito dopo, a tempo, la catena cresce. Con una catena da 5 (o da 3 con colpi quasi perfetti) si entra in **FURORE**: danni ×1,35 e flauto d'osso nella musica.

Precisione: ±70 ms = perfetto, ±120 ms = buono, ±180 ms = incerto, oltre = fuori tempo.
L'efficacia di ogni comando dipende dalla precisione media dei 4 colpi.

Tastiera: `A S D F`, `J K L Ò` oppure le frecce `← ↓ → ↑`. `Esc` mette in pausa.

## Struttura
```
tambora/
  index.html      schermate (titolo, modalità, aiuto, pausa, fine), HUD, tamburi
  css/style.css   stile e layout adattivo (telefono verticale e orizzontale, tablet, desktop)
  js/rhythm.js    motore ritmico: riconoscimento delle sequenze, precisione, catena e furore (nessun DOM, testabile con Node)
  js/audio.js     tamburi, base musicale, coro della tribù ed effetti, tutti sintetizzati
  js/art.js       paesaggio e personaggi disegnati in modo procedurale
  js/game.js      battaglia: tribù, nemici, intelligenza nemica, proiettili, livelli
  js/main.js      avvio, input (tocco, mouse, tastiera), orologio audio, ciclo di gioco, HUD
```

## Note tecniche
- **Audio su telefono:** l'audio si attiva al tocco su INIZIA. Viene riattivato a ogni tocco se il sistema lo sospende. Su iOS 17+ suona anche con l'interruttore silenzioso (`navigator.audioSession`).
- **Tempo:** colpi e musica usano l'orologio di Web Audio e compensano la latenza di uscita dichiarata dal dispositivo. La base è programmata in anticipo, quindi non dipende dalla fluidità dei fotogrammi.
- **Tocco:** si usano i Pointer Events (multi-touch, nessun ritardo di 300 ms), con ripiego su `touchstart`. Zoom, menu contestuale e selezione sono disattivati durante il gioco.
- **Pausa automatica** quando l'app va in secondo piano.
- Gli errori JavaScript compaiono in un riquadro rosso in basso: utile per provare sui telefoni.

## Stato
Fase 1 (prototipo giocabile) completata: campagna *Valle del Fumo* (guerrieri della Cenere, cinghiale, boss Zannagrigia), modalità Allenamento con lo scarto in millisecondi, Online visibile ma bloccato.
