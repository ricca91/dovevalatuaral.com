const fs=require('node:fs');
const path=require('node:path');
const R=require('./retribuzione-ccnl.js');
/* RIC-143: chi genera può passare un altro catalogo (R.creaCatalogo),
   per esempio una tranche futura fittizia nei test. Le funzioni che
   leggono il dataset prendono un parametro `R` con default CATALOGO:
   dentro, `R` è il catalogo ricevuto. datiContratto lo passa al template
   in `catalogo`, per le note che rileggono le tranche; il resto del
   template legge da R regole che non dipendono dalle tabelle. */
const CATALOGO=R;
const {calcola,applicaMensilita}=require('./motore.js');
const TREDICESIMA=require('./tredicesima.js');
const {renderHub,renderTabella,renderLivello}=require('./ccnl-page.template.js');

/* ------------------------------------------------------------
   PAGINE SEO DEI MINIMI CCNL (RIC-59)

   Tre strati: hub, una tabella per contratto, pagine per livello.
   Nessun importo vive qui: ogni numero esce da componiRal() e dal
   motore, alla data della build. Questo file decide soltanto quali
   pagine esistono e come si chiamano.

   Le pagine per livello non sono una per riga del dataset (sarebbero
   233): esistono solo dove la domanda è misurata. Volumi DataForSEO,
   Italia, del 6 settembre (Commercio, Metalmeccanica) e del 22
   settembre 2026 (gli altri), nel commento di RIC-59.

   Slug e title seguono come la gente scrive la query:
   «5 livello ccnl commercio», «livello c3 metalmeccanico»,
   «livello d2 cooperative sociali». Niente «stipendio» negli slug.
   ------------------------------------------------------------ */

const numerico=codice=>`${codice.toLowerCase()}-livello`;
const lettera=codice=>`livello-${codice.toLowerCase()}`;
/* Solo i codici numerici prendono «°»: Quadro, Quadri e operatori di
   vendita, che compaiono fra i livelli accanto, usano il nome del
   dataset invece di «Q° livello» o «OV1° livello» (RIC-140). */
const livelloN=l=>/^\d+S?$/i.test(l.codice)
  ?`${l.codice.replace(/S$/i,'')}° livello${/S$/i.test(l.codice)?' super':''}`:l.nome;
const livelloL=l=>`Livello ${l.codice}`;

// RIC-215: metadata specifici per le sole pagine selezionate.
const SEO_OVERRIDE={
  "/minimi-ccnl/studi-professionali/4s-livello/": {title:"4° livello super Studi professionali 2026: stipendio netto",description:"4° livello super CCNL Studi professionali: 1.654,70 € lordi al mese su 14 mensilità, RAL 23.165,80 € e circa 1.390 € netti al mese, senza scatti."},
  "/minimi-ccnl/studi-professionali/": {title:"CCNL Studi Professionali 2026: tabelle e aumento di dicembre",description:"Tabelle retributive CCNL Studi professionali Confprofessioni: minimo lordo, RAL e netto al mese per livello, con i nuovi minimi dal 1° dicembre 2026."},
  "/minimi-ccnl/cooperative-sociali/": {title:"CCNL Cooperative Sociali 2026: tabelle da A1 a F2 e netto",description:"Tabelle retributive CCNL Cooperative sociali (T151): minimo lordo, RAL su 13,5 mensilità e netto al mese per ogni posizione, da A1 a F2, E2 compresa."},
  "/minimi-ccnl/multiservizi/": {title:"CCNL Multiservizi e Pulizie 2026: minimi e netto per livello",description:"Tabelle retributive CCNL Multiservizi e pulizie dal 1° ottobre 2026 e da maggio 2027: minimo lordo, RAL e netto al mese dal 1° livello al Quadro."},
  "/minimi-ccnl/dmo/": {title:"CCNL DMO Distribuzione Moderna 2026: tabelle e netto",description:"Tabelle retributive CCNL DMO Federdistribuzione dal 1° novembre 2026: minimo lordo, RAL e netto al mese per ogni livello, 5° compreso, e aumenti 2027."},
  "/minimi-ccnl/pubblici-esercizi/": {title:"CCNL Pubblici Esercizi FIPE 2026: stipendi per livello",description:"Tabelle retributive CCNL FIPE per bar, ristoranti, ristorazione collettiva e turismo: minimo lordo, RAL e netto al mese per livello, con gli aumenti 2027."},
  "/minimi-ccnl/logistica/": {title:"CCNL Trasporti e Logistica 2026-2027: tabelle retributive",description:"Tabelle retributive CCNL Logistica, trasporto merci e spedizione 2026 e dal 1° gennaio 2027: minimo lordo, RAL e netto al mese per livello, rider inclusi."},
  "/minimi-ccnl/commercio/": {title:"CCNL Commercio 2026: tabelle retributive e netto per livello",description:"Tabelle retributive CCNL Commercio dal 1° novembre 2026 e aumenti di febbraio 2027: minimo lordo, RAL e netto al mese per i 10 livelli, con fonte."},
};
function applicaSeo(rotta,html){
  const dati=SEO_OVERRIDE[rotta];
  if(!dati)return html;
  const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  return html.replace(/<title>[^<]*<\/title>/,()=>`<title>${escape(dati.title)}</title>`)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*(">)/g,(_,a,b)=>a+escape(dati.description)+b)
    .replace(/(<meta property="og:title" content=")[^"]*(">)/g,(_,a,b)=>a+escape(dati.title)+b);
}

const CONTRATTI_SEO=Object.freeze([
  {id:'terziario-confcommercio-h011',slug:'commercio',breve:'Commercio',query:'CCNL Commercio',
    titoloTabella:'CCNL Commercio',livelli:['Q','1','2','3','4','5','6','7'],
    slugLivello:codice=>codice==='Q'?'quadro':numerico(codice),
    etichetta:l=>l.codice==='Q'?l.nome:livelloN(l)},
  {id:'metalmeccanica-industria-c011',slug:'metalmeccanico',breve:'Metalmeccanico',query:'metalmeccanico',
    titoloTabella:'CCNL Metalmeccanico',livelli:['D1','D2','C1','C2','C3','B1','B2','B3','A1'],
    slugLivello:lettera,etichetta:livelloL},
  {id:'pubblici-esercizi-fipe-h05y',slug:'pubblici-esercizi',breve:'Pubblici esercizi',
    /* Senza pagine FIPE dedicate, i livelli non devono aprire il dettaglio
       di un contratto diverso, anche se questo contiene un confronto. */
    titoloTabella:'CCNL Pubblici esercizi (FIPE)'},
  {id:'turismo-federalberghi-h052',slug:'turismo',breve:'Turismo',query:'CCNL Turismo',
    titoloTabella:'CCNL Turismo',livelli:['3','4','5','6'],slugLivello:numerico,etichetta:livelloN,
    sezioneLivelli:'generale',
    /* «ccnl turismo 5 livello» lo scrive anche chi lavora in un bar:
       il FIPE si chiama «Pubblici esercizi… e turismo». La pagina per
       livello mostra i due contratti affiancati invece di sceglierne uno. */
    affianca:{id:'pubblici-esercizi-fipe-h05y',sezione:'generale'}},
  /* Agenzie di viaggi e tour operator hanno un contratto proprio,
     non quello degli alberghi. Solo la tabella: la domanda per livello
     non è misurata. */
  {id:'agenzie-viaggi-fiavet-h04z',slug:'agenzie-di-viaggio',breve:'Agenzie di viaggio',
    titoloTabella:'CCNL Agenzie di viaggio e tour operator'},
  /* Solo i livelli 3°, 4°, 5° e 6° del personale non viaggiante, gli unici con
     query misurate (DataForSEO, Italia, 16 ottobre 2026: «5 livello ccnl
     logistica» 10, «ccnl logistica 5 livello» 30, «ccnl logistica 6
     livello» 30, «ccnl logistica 4 livello» 20, «ccnl logistica 3
     livello» 10; volumi bassi, ma sono le uniche misurate). Il 1° e il 2°
     non risultano; 3° super, 4° junior, Quadri e i codici del viaggiante
     (C3, B3, rider I/L...) non hanno volume o sono parametri. */
  {id:'logistica-trasporto-merci-i100',slug:'logistica',breve:'Logistica',query:'CCNL Logistica',
    titoloTabella:'CCNL Logistica e trasporto merci',livelli:['3°','4°','5°','6°'],
    sezioneLivelli:'non-viaggiante',
    slugLivello:codice=>`${codice.replace('°','')}-livello`,etichetta:l=>l.nome},
  {id:'multiservizi-pulizia-k511',slug:'multiservizi',breve:'Multiservizi',query:'CCNL Multiservizi',
    titoloTabella:'CCNL Multiservizi e pulizie',livelli:['1','2','3','4','5','6'],slugLivello:numerico,
    etichetta:livelloN},
  {id:'studi-professionali-confprofessioni-h442',slug:'studi-professionali',breve:'Studi professionali',
    query:'CCNL Studi professionali',titoloTabella:'CCNL Studi professionali',
    livelli:['1','2','3','4','4S','5'],slugLivello:numerico,etichetta:livelloN},
  {id:'cooperative-sociali-t151',slug:'cooperative-sociali',breve:'Cooperative sociali',
    query:'cooperative sociali',titoloTabella:'CCNL Cooperative sociali',
    livelli:['A1','A2','B1','C1','C2','C3','D1','D2','D3','E1','E2','F1','F2'],slugLivello:lettera,etichetta:livelloL},
  {id:'distribuzione-moderna-federdistribuzione-h008',slug:'dmo',breve:'DMO',
    query:'CCNL DMO',titoloTabella:'CCNL DMO, distribuzione moderna',
    /* DMO ha livelli e importi propri, diversi dal Commercio: le query
       «5 livello ccnl commercio» restano alle pagine Commercio. Qui solo
       le query che citano DMO (DataForSEO Italia, 12 mesi a settembre
       2026: «ccnl dmo 5 livello» 50, «3 livello» 20, «1 livello» 20,
       «4 livello» 10). Nessun dato per 2°, 6°, 7°, Quadro, OV. */
    livelli:['1','3','4','5'],slugLivello:numerico,etichetta:livelloN},
  {id:'metalmeccanica-pmi-confapi-c018',slug:'metalmeccanico-confapi',breve:'Metalmeccanico Confapi',
    titoloTabella:'CCNL Metalmeccanico Confapi',
    /* RIC-228: aumenti letti dal dataset, FAQ e data come gli altri contratti. */
    aumentiDalDataset:true},
  {id:'grafici-editori-g011',slug:'grafici-editoriali',breve:'Grafici editoriali',
    titoloTabella:'CCNL Grafici editoriali'},
  {id:'poligrafici-quotidiani-g041',slug:'poligrafici',breve:'Poligrafici',
    titoloTabella:'CCNL Poligrafici'},
  {id:'vetro-lampade-display-b132',slug:'vetro',breve:'Vetro',titoloTabella:'CCNL Vetro'},
  /* Gruppo 2 (RIC-61). Slug della tabella sulla formulazione più
     cercata (DataForSEO, Italia, 16 ottobre 2026): «ccnl metalmeccanico
     artigiano» 2.900 contro «ccnl area meccanica» 30; «ccnl industria
     alimentare» 3.600 contro «ccnl alimentare» 720; «ccnl chimico
     farmaceutico» 2.900 contro «ccnl chimico» 880; «ccnl gomma plastica»
     2.400; «ccnl bancari» 4.400 contro «ccnl credito» 3.600 e «ccnl abi»
     880.
     Pagine per livello (RIC-140) dove la domanda sul netto è misurata
     (DataForSEO Labs, Italia, media 12 mesi, 21 ottobre 2026):
     «5 livello metalmeccanico artigiano stipendio netto» 390, «4 livello»
     170, «3 livello» 140, «6 livello» 110 (al 20 ottobre «2° netto» 40),
     «livello 2 bis metalmeccanico artigiano» 30, per cui lo slug è
     `livello-2-bis`; «livello h gomma plastica stipendio netto» 260,
     «livello f» 210, «livello h gomma plastica» 170; «livello e3 chimico
     stipendio netto» 210, «livello e4» 170, «livello d3 chimico
     farmaceutico» 110; «stipendio netto bancario 3 area 4 livello» 70,
     «quadro direttivo 4 livello bancario netto» 70, «quadro direttivo 1
     livello bancario» 40; «stipendio netto 3 livello industria
     alimentare» 110, «5 livello alimentare industria» 70, «6 livello» 50.
     Gli altri livelli restano solo in tabella finché GSC non mostra
     impressioni (RIC-137).
     `etichetta` serve anche ai livelli accanto, che non hanno pagina:
     copre ogni codice del contratto, senza «2bis°» o «1Q°». */
  {id:'area-meccanica-artigianato-c030',slug:'metalmeccanico-artigiano',breve:'Metalmeccanico artigiano',
    query:'CCNL Metalmeccanico artigiano',titoloTabella:'CCNL Metalmeccanico artigiano',
    livelli:['5','4','3','6','2','2bis'],
    /* Orafi, odontotecnica e restauro hanno gli stessi codici ma importi
       propri: le loro righe restano senza link. */
    sezioneLivelli:'metalmeccanica-impianti',
    slugLivello:codice=>codice==='2bis'?'livello-2-bis':numerico(codice),
    etichetta:l=>/^\d+$/.test(l.codice)?livelloN(l)
      :{'2bis':'Livello 2 bis','1Q':'Quadro (1Q)','1S':'1° livello super','QS':'Quadro super','Q':'Quadro'}[l.codice]||livelloL(l),
    /* RIC-141: aumenti letti dal dataset (vedi trancheDalDataset). */
    aumentiDalDataset:true},
  {id:'alimentare-industria-e012',slug:'industria-alimentare',breve:'Industria alimentare',
    query:'CCNL Industria alimentare',titoloTabella:'CCNL Industria alimentare',
    livelli:['3','5','6'],
    /* L'olearia ha anche il 3°, il 5° e il 6°, con importi propri: le
       pagine mostrano la sola parte comune. */
    sezioneLivelli:'alimentare',slugLivello:numerico,
    etichetta:l=>/^\d+$/.test(l.codice)?livelloN(l):livelloL(l),
    aumentiDalDataset:true},
  {id:'chimico-farmaceutico-industria-b011',slug:'chimico-farmaceutico',breve:'Chimico farmaceutico',
    query:'CCNL Chimico farmaceutico',titoloTabella:'CCNL Chimico farmaceutico',
    livelli:['E3','E4','D3','E2','D1','C2','E1','B1','A3'],slugLivello:lettera,etichetta:livelloL,
    aumentiDalDataset:true},
  {id:'gomma-plastica-industria-b371',slug:'gomma-plastica',breve:'Gomma plastica',
    query:'CCNL Gomma plastica',titoloTabella:'CCNL Gomma plastica',
    livelli:['H','F','G','E','C','I','A'],slugLivello:lettera,
    etichetta:l=>l.codice==='Q'?'Quadri':livelloL(l),
    aumentiDalDataset:true},
  /* Niente `sezioneLivelli`: QD4 sta nella sezione dei quadri direttivi
     di 3° e 4° livello, gli altri tre in quella delle aree e dei quadri
     di 1° e 2°; datiLivello tiene solo la sezione dove il codice esiste. */
  {id:'credito-abi-j241',slug:'bancari',breve:'Bancari',query:'CCNL Bancari',titoloTabella:'CCNL Bancari (ABI)',
    livelli:['3A4','3A3','QD4','QD1'],
    slugLivello:codice=>codice.replace(/^QD(\d)$/,'quadro-direttivo-$1-livello').replace(/^3A(\d)$/,'3-area-$1-livello'),
    etichetta:l=>l.codice==='AU'?'Area unificata'
      :l.codice.replace(/^QD(\d)$/,'Quadro direttivo $1° livello').replace(/^3A(\d)$/,'3ª area $1° livello'),
    /* RIC-143: «rinnovo contratto bancari» è la domanda più grande del
       gruppo 2 e arriva il giorno della firma. Title e H1 lo dicono;
       l'anno resta al template (RIC-105). Gli aumenti si leggono dal
       dataset: oggi nessuno, perché la sola tabella del J241 non ha un
       prima; alla firma bastano le nuove tranche in TABELLE_ABI. */
    codaTitolo:'tabelle, netto e rinnovo',codaH1:'tabelle retributive e rinnovo',
    aumentiDalDataset:true,
    /* Gli scatti dei QD3–QD4 si contano dall'assunzione o dalla nomina
       (art. 94 c. 2), non dall'anzianità in azienda: la pagina livello
       usa la `base` della regola di ciascuna sezione. */
    scattiDallaBase:true},
].map(Object.freeze));

const HUB='/minimi-ccnl/';
const rottaTabella=c=>`${HUB}${c.slug}/`;
const rottaLivello=(c,codice)=>`${HUB}${c.slug}/${c.slugLivello(codice)}/`;

/* Test di potatura SEO: 20 sottopagine livello deboli restano online,
   linkate e scansionabili, ma escono dall'indice e dalla sitemap.
   robots.txt non le blocca: Googlebot deve leggere il noindex. */
const NOINDEX_FOLLOW=Object.freeze([
  '/minimi-ccnl/cooperative-sociali/livello-c3/',
  '/minimi-ccnl/metalmeccanico/livello-d1/',
  '/minimi-ccnl/metalmeccanico-artigiano/2-livello/',
  '/minimi-ccnl/chimico-farmaceutico/livello-c2/',
  '/minimi-ccnl/gomma-plastica/livello-a/',
  '/minimi-ccnl/chimico-farmaceutico/livello-b1/',
  '/minimi-ccnl/cooperative-sociali/livello-f1/',
  '/minimi-ccnl/chimico-farmaceutico/livello-d1/',
  '/minimi-ccnl/chimico-farmaceutico/livello-e3/',
  '/minimi-ccnl/gomma-plastica/livello-g/',
  '/minimi-ccnl/metalmeccanico/livello-c1/',
  '/minimi-ccnl/cooperative-sociali/livello-a2/',
  '/minimi-ccnl/gomma-plastica/livello-f/',
  '/minimi-ccnl/chimico-farmaceutico/livello-d3/',
  '/minimi-ccnl/industria-alimentare/5-livello/',
  '/minimi-ccnl/metalmeccanico/livello-d2/',
  '/minimi-ccnl/cooperative-sociali/livello-c2/',
  '/minimi-ccnl/cooperative-sociali/livello-f2/',
  '/minimi-ccnl/metalmeccanico/livello-b3/',
  '/minimi-ccnl/gomma-plastica/livello-e/',
]);
const NOINDEX=new Set(NOINDEX_FOLLOW);

/* Le rotte non dipendono dalla data: sitemap e test le leggono senza
   generare niente. */
const ROTTE=Object.freeze([HUB,
  ...CONTRATTI_SEO.flatMap(c=>[rottaTabella(c),...(c.livelli||[]).map(codice=>rottaLivello(c,codice))])]);
for(const rotta of NOINDEX_FOLLOW){
  if(!ROTTE.includes(rotta))throw new RangeError(`noindex su rotta inesistente: ${rotta}`);
  if(rotta.split('/').filter(Boolean).length!==3)throw new RangeError(`noindex solo sulle sottopagine livello: ${rotta}`);
}
if(NOINDEX.size!==NOINDEX_FOLLOW.length)throw new RangeError('NOINDEX_FOLLOW contiene duplicati');

const COMUNE='F205';
/* Date di corresponsione dalle fonti contrattuali archiviate nel progetto:
   Commercio art. 177; Turismo scheda Filcams; Logistica art. 19;
   Multiservizi art. 21; Studi art. 143; Cooperative art. 79 bis; DMO art. 205.
   L'art. 54 Alimentari non specifica una data unica nella parte comune. */
const PAGAMENTO_14={commercio:'a luglio',turismo:'con la retribuzione di luglio',
  logistica:'entro la prima decade di luglio',multiservizi:'entro il 15 luglio',
  'studi-professionali':'entro giugno', 'cooperative-sociali':'con la retribuzione di giugno',
  dmo:'il 1° luglio', 'industria-alimentare':null};
const oggi=()=>new Date().toISOString().slice(0,10);

/* Una riga del dataset portata fino al netto, col profilo canonico
   del sito: tempo pieno, zero scatti, nessun superminimo, Milano. */
function stima(ccnl,sezione,codice,alla,{catalogo:R=CATALOGO,...extra}={}){
  const composta=R.componiRal({ccnl,sezione,livello:codice,alla,...extra});
  const risultato=applicaMensilita(calcola(String(composta.ral),{comune:COMUNE,nucleo:[]}),composta.mensilita);
  return {composta,nettoAnnuo:risultato.kpi.nettoAnnuo,nettoMensile:risultato.kpi.mediaMensile,voci:risultato.voci};
}

function profili(id,R=CATALOGO){
  const sezioni=R.sezioni(id);
  return sezioni.length?sezioni.map(s=>({sezione:s.id,nome:s.nome,descrizione:s.descrizione})):[{sezione:null,nome:null}];
}

function tabella(id,sezione,alla,rottaDi,R=CATALOGO){
  const vigente=R.tabellaVigente(id,alla,sezione);
  const prossima=R.prossimaTabella(id,alla,sezione);
  const righe=vigente.livelli.map(livello=>{
    const s=stima(id,sezione,livello.codice,alla,{catalogo:R});
    const futura=prossima&&prossima.livelli.find(l=>l.codice===livello.codice);
    return {livello,...s,
      futuraMensile:futura?R.componiRal({ccnl:id,sezione,livello:livello.codice,alla:prossima.decorrenza}).baseMensile:null,
      rotta:rottaDi?rottaDi(livello.codice):null};
  });
  return {decorrenza:vigente.decorrenza,prossima:prossima?prossima.decorrenza:null,righe,
    mensilita:R.mensilitaAlla(id,alla,sezione),ore:R.oreContrattuali(id,sezione),
    scatti:R.regolaScatti(id,sezione)};
}

/* --- AUMENTI LETTI DAL DATASET (RIC-141) ---------------------

   Per i contratti con `aumentiDalDataset`, le tranche escono dal
   catalogo, sezione per sezione, senza date scritte qui. Si prendono
   le tabelle con decorrenza successiva ad `alla` meno 12 mesi: quelle
   scattate nell'ultimo anno restano visibili per un anno, insieme a
   tutte le future già firmate. «Prima» è il giorno precedente la
   decorrenza. La prima tabella del dataset non ha un prima da
   confrontare (R.livelli lancerebbe RangeError) e si salta.

   Ogni tranche: {decorrenza, prima, titolo, sezione, nome, aperta,
   righe:[{livello, rotta, prima, dopo, calo}]}, con `prima` e `dopo` dati
   da stima() e `calo` da caloNetto(). `aperta` è falso per le sezioni diverse da `sezioneLivelli`,
   che il template chiude in un <details>. */
const unAnnoPrima=alla=>`${Number(alla.slice(0,4))-1}${alla.slice(4)}`;
const giornoPrima=iso=>new Date(Date.parse(iso)-86400000).toISOString().slice(0,10);

function vigenteAl(id,alla,sezione,R=CATALOGO){
  try{return R.tabellaVigente(id,alla,sezione);}
  catch(e){if(e instanceof RangeError)return null;throw e;}
}

/* Dove il netto «dopo» è sotto il «prima», il motore dice perché: si
   cerca un'addizionale (comunale o regionale) esente fino a una soglia di
   imponibile che il prima non supera e il dopo sì. Soglia, ente e importi
   sono quelli del calcolo; se la causa è un'altra resta generica. */
function caloNetto(prima,dopo){
  if(!(dopo.nettoMensile<prima.nettoMensile))return null;
  const netto=Math.round((prima.nettoMensile-dopo.nettoMensile)*100)/100;
  for(const [id,addizionale] of [['addcom','comunale'],['addreg','regionale']]){
    const p=prima.voci.find(v=>v.id===id),d=dopo.voci.find(v=>v.id===id);
    const soglia=d&&d.regola&&Number(d.regola.esenzioneFinoA);
    if(p&&soglia&&p.base<=soglia&&d.base>soglia)
      return {netto,causa:{addizionale,ente:d.nome,soglia,imponibilePrima:p.base,imponibileDopo:d.base,importo:-d.importo}};
  }
  return {netto,causa:null};
}

function trancheDalDataset(c,alla,rottaDi,R=CATALOGO){
  return profili(c.id,R).flatMap(p=>{
    const aperta=!c.sezioneLivelli||!p.sezione||c.sezioneLivelli===p.sezione;
    const tranche=[];
    for(let t=R.prossimaTabella(c.id,unAnnoPrima(alla),p.sezione);t;t=R.prossimaTabella(c.id,t.decorrenza,p.sezione)){
      const prima=giornoPrima(t.decorrenza);
      if(!vigenteAl(c.id,prima,p.sezione,R))continue;
      /* Un livello che sparisce non ha un dopo, uno nuovo non ha un prima. */
      const dopo=new Set(t.livelli.map(l=>l.codice));
      tranche.push({decorrenza:t.decorrenza,prima,titolo:t.titolo,sezione:p.sezione,nome:p.nome,aperta,
        righe:R.livelli(c.id,prima,p.sezione).filter(l=>dopo.has(l.codice)).map(livello=>({livello,
          rotta:aperta&&rottaDi?rottaDi(livello.codice):null,
          prima:stima(c.id,p.sezione,livello.codice,prima,{catalogo:R}),dopo:stima(c.id,p.sezione,livello.codice,t.decorrenza,{catalogo:R})}))
          .map(r=>({...r,calo:caloNetto(r.prima,r.dopo)}))});
    }
    return tranche;
  });
}

/* RIC-144: dati per il riquadro fra i tre «metalmeccanico». Al 5° livello
   dell'Area meccanica (sezione metalmeccanica e impianti) il minimo viene
   dal dataset alla data della build. Solo le tabelle: nessuna pagina livello. */
const SEO_DI=slug=>CONTRATTI_SEO.find(x=>x.slug===slug);
function collegamentiMetalmeccanico(c,alla,R=CATALOGO){
  if(!['metalmeccanico','metalmeccanico-artigiano'].includes(c.slug))return {};
  const ponte=slug=>({seo:SEO_DI(slug),contratto:R.trovaContratto(SEO_DI(slug).id),rotta:rottaTabella(SEO_DI(slug))});
  const fuori={industria:ponte('metalmeccanico'),confapi:ponte('metalmeccanico-confapi')};
  if(c.slug!=='metalmeccanico')return fuori;
  const art=ponte('metalmeccanico-artigiano'),sezione='metalmeccanica-impianti',livello='5';
  const livelli=R.livelli(art.contratto.id,alla,sezione);
  return {confapi:fuori.confapi,artigiano:{...art,livello,primoLivello:livelli[0].codice,ultimoLivello:livelli.at(-1).codice,
    composta:stima(art.contratto.id,sezione,livello,alla,{catalogo:R}).composta}};
}

function datiContratto(c,alla,{catalogo:R=CATALOGO}={}){
  const contratto=R.trovaContratto(c.id);
  const conPagina=new Set(c.livelli||[]);
  const rottaDi=codice=>conPagina.has(codice)?rottaLivello(c,codice):null;
  return {seo:c,contratto,catalogo:R,rotta:rottaTabella(c),...collegamentiMetalmeccanico(c,alla,R),esclusioni:R.ESCLUSIONI[c.id]||[],
    aumentiDataset:c.aumentiDalDataset?trancheDalDataset(c,alla,rottaDi,R):[],
    aumenti:(c.slug==='commercio'?['2026-11-01','2027-02-01']:c.slug==='metalmeccanico'?['2026-06-01','2027-06-01','2028-06-01']:[]).map(decorrenza=>{
      const prima=new Date(Date.parse(decorrenza)-86400000).toISOString().slice(0,10);
      return {decorrenza,righe:R.livelli(c.id,prima).map(livello=>({livello,rotta:rottaDi(livello.codice),
        prima:stima(c.id,null,livello.codice,prima,{catalogo:R}),dopo:stima(c.id,null,livello.codice,decorrenza,{catalogo:R})}))};
    }),
    sezioni:profili(c.id,R).map(p=>({...p,...tabella(c.id,p.sezione,alla,
      !c.sezioneLivelli||c.sezioneLivelli===p.sezione||!p.sezione?rottaDi:null,R)}))};
}

/* Per la pagina di un livello: ogni sezione in cui il livello esiste
   (Multiservizi lo ha fra operai e impiegati), gli scatti a tappe,
   tre orari ridotti e la tranche successiva. */
function datiLivello(c,codice,alla,{catalogo:R=CATALOGO}={}){
  const contratto=R.trovaContratto(c.id);
  /* La pagina per livello chiama RAL la cifra annua in titolo, KPI e
     scomposizione: dove una quota annua manca non la si genera (RIC-77). */
  if(!R.ralCompleta(c.id))throw new RangeError(`${c.id}: cifra annua parziale, niente pagina per livello`);
  const sezioni=profili(c.id,R).filter(p=>!c.sezioneLivelli||p.sezione===c.sezioneLivelli)
    .filter(p=>R.trovaLivello(c.id,codice,alla,p.sezione));
  if(!sezioni.length)throw new RangeError(`Livello ${codice} assente in ${c.id} al ${alla}`);
  const righe=sezioni.map(p=>{
    const livello=R.trovaLivello(c.id,codice,alla,p.sezione);
    const base=stima(c.id,p.sezione,codice,alla,{catalogo:R});
    /* La modalità lordo del calcolatore parte dal minimo effettivo: la
       divisione della RAL non funziona se alcune voci hanno incidenze diverse. */
    const tredicesima=TREDICESIMA.calcolaDaLordo({lordo:String(base.composta.baseMensile),mesi:12});
    const m=base.composta.mensilita;
    const lordo14=Math.round(base.composta.quote.reduce((s,q)=>s+Math.round(q.mensile*100)*Math.max(0,q.mensilita-13),0))/100;
    const quattordicesima=m>13?TREDICESIMA.calcolaAggiuntiva({lordo:String(lordo14),mensile:String(base.composta.baseMensile),ral:String(base.composta.ral)}):null;
    const regola=R.regolaScatti(c.id,p.sezione);
    /* Con un periodo di anzianità sospeso (Bancari: 2013–2014) gli anni
       di una tappa dipendono dalla data di assunzione: la tappa dice
       solo quanti scatti, il testo della regola dice il resto (RIC-140). */
    const anniDi=n=>regola.sospensioni.length?null:regola.primoDopoAnni+(n-1)*regola.cadenzaAnni;
    const tappe=base.composta.valoreScatto!==null&&regola.tipo==='cifraFissa'&&regola.massimo>0
      ?[...new Set([1,Math.ceil(regola.massimo/2),regola.massimo])].map(n=>({n,anni:anniDi(n),
        ...stima(c.id,p.sezione,codice,alla,{scatti:n,catalogo:R})})):[];
    const ore=R.oreContrattuali(c.id,p.sezione);
    const partTime=[20,24,30].filter(h=>h<ore).map(h=>({ore:h,...stima(c.id,p.sezione,codice,alla,{oreSettimanali:h,catalogo:R})}));
    const prossima=R.prossimaTabella(c.id,alla,p.sezione);
    const futura=prossima&&prossima.livelli.some(l=>l.codice===codice)
      ?{decorrenza:prossima.decorrenza,...stima(c.id,p.sezione,codice,prossima.decorrenza,{catalogo:R})}:null;
    return {...p,livello,...base,tredicesima,quattordicesima,pagamento14:PAGAMENTO_14[c.slug]??null,regola,tappe,partTime,futura,ore};
  });
  const tutti=R.livelli(c.id,alla,sezioni[0].sezione);
  const i=tutti.findIndex(l=>l.codice===codice);
  const vicino=l=>l&&{livello:l,etichetta:c.etichetta(l),
    rotta:(c.livelli||[]).includes(l.codice)?rottaLivello(c,l.codice):null};
  let affiancato=null;
  if(c.affianca){
    const altro=R.trovaContratto(c.affianca.id);
    if(R.trovaLivello(altro.id,codice,alla,c.affianca.sezione))
      affiancato={contratto:altro,seo:CONTRATTI_SEO.find(x=>x.id===altro.id),
        sezione:R.sezioni(altro.id).find(s=>s.id===c.affianca.sezione),
        ...stima(altro.id,c.affianca.sezione,codice,alla,{catalogo:R})};
  }
  return {seo:c,contratto,codice,etichetta:c.etichetta(righe[0].livello),rotta:rottaLivello(c,codice),
    rottaTabella:rottaTabella(c),righe,esclusioni:R.ESCLUSIONI[c.id]||[],affiancato,
    /* L'ordine del dataset va dal più alto al più basso in alcuni
       contratti e al contrario in altri: «sopra» e «sotto» si
       decidono sull'importo, non sulla posizione. */
    vicini:[vicino(tutti[i-1]),vicino(tutti[i+1])].filter(Boolean)
      .sort((a,b)=>a.livello.totale-b.livello.totale)};
}

/* La RAL di ogni pagina per livello, la stessa che la pagina mostra in
   testa: serve a chi la linka da fuori, come le pagine RAL (RIC-92). */
function ralLivelli({alla=oggi(),catalogo=CATALOGO}={}){
  return CONTRATTI_SEO.flatMap(c=>(c.livelli||[]).map(codice=>{
    const d=datiLivello(c,codice,alla,{catalogo});
    return {rotta:d.rotta,slug:c.slug,nome:`${d.etichetta} ${c.breve}`,ral:d.righe[0].composta.ral};
  }));
}

function write(file,contents){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,contents,'utf8');
}

function generate(outputDir=__dirname,{alla=oggi(),catalogo=CATALOGO}={}){
  const contratti=CONTRATTI_SEO.map(c=>datiContratto(c,alla,{catalogo}));
  fs.rmSync(path.join(outputDir,'minimi-ccnl'),{recursive:true,force:true});
  const pagine=new Map();
  pagine.set(HUB,renderHub({contratti,alla}));
  for(const dati of contratti){
    pagine.set(dati.rotta,renderTabella({...dati,alla}));
    for(const codice of dati.seo.livelli||[]){
      const livello=datiLivello(dati.seo,codice,alla,{catalogo});
      pagine.set(livello.rotta,renderLivello({...livello,alla,
        robots:NOINDEX.has(livello.rotta)?'noindex, follow':undefined}));
    }
  }
  for(const [rotta,html] of pagine)write(path.join(outputDir,rotta,'index.html'),applicaSeo(rotta,html));
  return [...pagine.keys()];
}

module.exports={CONTRATTI_SEO,ROTTE,NOINDEX_FOLLOW,HUB,rottaTabella,generate,stima,datiContratto,datiLivello,ralLivelli,caloNetto};
