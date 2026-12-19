/* File pubblici per crawler AI e Bing: llms.txt, dataset JSON dei
   minimi CCNL e chiave IndexNow. Nessun importo vive qui: i minimi
   escono dal catalogo già usato dalle pagine, alla data della build. */
const fs=require('node:fs');
const path=require('node:path');

const ORIGIN='https://www.dovevalatuaral.com';
const HUB='/minimi-ccnl/';
const DATASET_PATH='/minimi-ccnl.json';
const CHIAVE_FILE=path.join(__dirname,'indexnow.key');
const oggi=()=>new Date().toISOString().slice(0,10);

function chiaveIndexNow(){
  const chiave=fs.readFileSync(CHIAVE_FILE,'utf8').trim();
  if(!/^[a-zA-Z0-9]{32}$/.test(chiave))
    throw new Error('La chiave IndexNow deve essere una stringa alfanumerica di 32 caratteri.');
  return chiave;
}

function fontePubblica(fonte){
  if(!fonte||typeof fonte!=='object')return undefined;
  const pubblica={};
  for(const campo of ['titolo','parte','url','verificataIl'])
    if(fonte[campo])pubblica[campo]=fonte[campo];
  return Object.keys(pubblica).length?pubblica:undefined;
}

function livelliPubblici(livelli){
  return livelli.map(livello=>({
    codice:livello.codice,
    nome:livello.nome,
    minimoMensile:livello.totale,
    voci:livello.voci.map(voce=>({id:voce.id,nome:voce.nome,importo:voce.importo})),
  }));
}

function tabellaPubblica(R,id,alla,sezione){
  const vigente=R.tabellaVigente(id,alla,sezione);
  return {decorrenza:vigente.decorrenza,livelli:livelliPubblici(vigente.livelli)};
}

function datasetMinimi({alla=oggi(),catalogo}={}){
  const R=catalogo||require('../../prototipo/retribuzione-ccnl.js');
  const {CONTRATTI_SEO}=require('../../prototipo/genera-pagine-ccnl.js');
  const contratti=CONTRATTI_SEO.map(seo=>{
    const contratto=R.trovaContratto(seo.id);
    if(!contratto)throw new Error(`CCNL assente dal dataset: ${seo.id}`);
    const fonte=fontePubblica(contratto.fonte);
    const voce={
      id:contratto.id,
      nome:contratto.nome,
      slug:seo.slug,
      url:`${ORIGIN}${HUB}${seo.slug}/`,
      codiceCnel:contratto.codiceCnel,
      parti:contratto.parti,
      mensilita:contratto.mensilita,
    };
    if(fonte&&fonte.verificataIl)voce.lastUpdated=fonte.verificataIl;
    if(fonte)voce.fonte=fonte;
    const sezioni=R.sezioni(contratto.id);
    if(sezioni.length){
      voce.sezioni=sezioni.map(sezione=>{
        const fonteSezione=fontePubblica(sezione.fonte)||fonte;
        const tabella=tabellaPubblica(R,contratto.id,alla,sezione.id);
        const pubblica={id:sezione.id,nome:sezione.nome,decorrenza:tabella.decorrenza,livelli:tabella.livelli};
        if(fonteSezione)pubblica.fonte=fonteSezione;
        return pubblica;
      });
    }else{
      const tabella=tabellaPubblica(R,contratto.id,alla,null);
      voce.decorrenza=tabella.decorrenza;
      voce.livelli=tabella.livelli;
    }
    return voce;
  });
  return {
    versioneDataset:R.VERSIONE_DATASET,
    alla,
    origine:`${ORIGIN}/`,
    hub:`${ORIGIN}${HUB}`,
    contratti,
  };
}

function llmsTxt({alla=oggi()}={}){
  const {CONTRATTI_SEO}=require('../../prototipo/genera-pagine-ccnl.js');
  const hub=[
    `- [Indice dei minimi CCNL](${ORIGIN}${HUB}): tabelle retributive aggiornate, contratto per contratto.`,
    ...CONTRATTI_SEO.map(c=>`- [${c.titoloTabella}](${ORIGIN}${HUB}${c.slug}/): minimi tabellari e livelli del contratto.`),
  ];
  return `# Dove va la tua RAL

> Calcolatore da retribuzione annua lorda (RAL) a stipendio netto, con le regole 2026 del lavoro dipendente privato, e tabelle aggiornate dei minimi retributivi dei CCNL coperti dal sito.

Il sito ${ORIGIN}/ stima quanto resta in tasca di una RAL e pubblica, per ogni CCNL coperto, i minimi tabellari in vigore. I minimi in forma strutturata sono nel dataset JSON pubblico, generato dagli stessi dati delle pagine. Tabelle in vigore al ${alla}.

## Calcolatore

- [Calcolatore RAL e netto](${ORIGIN}/): dalla retribuzione annua lorda al netto, regole 2026.

## Dataset

- [Minimi CCNL in JSON](${ORIGIN}${DATASET_PATH}): dataset pubblico dei minimi retributivi, con livelli, importi e fonti.

## Minimi CCNL

${hub.join('\n')}
`;
}

function generate(outputDir=path.resolve(__dirname,'../../prototipo'),options={}){
  const alla=options.alla||oggi();
  fs.mkdirSync(outputDir,{recursive:true});
  fs.writeFileSync(path.join(outputDir,'llms.txt'),llmsTxt({alla}),'utf8');
  fs.writeFileSync(path.join(outputDir,'minimi-ccnl.json'),`${JSON.stringify(datasetMinimi({alla,catalogo:options.catalogo}),null,2)}\n`,'utf8');
  const chiave=chiaveIndexNow();
  fs.writeFileSync(path.join(outputDir,`${chiave}.txt`),`${chiave}\n`,'utf8');
  return {chiave,alla};
}

if(require.main===module){
  try{generate();}
  catch(error){console.error(error.message);process.exitCode=1;}
}

module.exports={ORIGIN,HUB,DATASET_PATH,chiaveIndexNow,datasetMinimi,llmsTxt,generate};
