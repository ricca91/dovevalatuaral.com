const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {existsSync,readFileSync}=require('node:fs');
const {test}=require('node:test');
const {resolve}=require('node:path');
const R=require('./retribuzione-ccnl.js');
const {CONTRATTI_SEO,ROTTE}=require('./genera-pagine-ccnl.js');
const {ORIGIN,generate,datasetMinimi,chiaveIndexNow}=require('../processo/attrezzi/genera-visibilita-ai.cjs');
const {urlCanonicoProduzione}=require('../processo/attrezzi/invia-indexnow.cjs');

const publicDir=__dirname;
const root=resolve(__dirname,'..');
const alla=new Date().toISOString().slice(0,10);

function readPublic(name){
  return readFileSync(resolve(publicDir,name),'utf8');
}

test('llms.txt è markdown italiano con soli URL canonici di home e hub CCNL',()=>{
  generate(publicDir,{alla});
  const testo=readPublic('llms.txt');
  assert.match(testo,/^# Dove va la tua RAL/m);
  assert.match(testo,/RAL/);
  assert.match(testo,/netto/);
  assert.match(testo,/minimi/i);
  assert.match(testo,/CCNL/);
  assert.match(testo,new RegExp(`${ORIGIN.replaceAll('.','\\.')}/minimi-ccnl\\.json`));
  const links=[...testo.matchAll(/\((https:[^)]+)\)/g)].map(match=>match[1]);
  assert.ok(links.length>=3);
  const ammessi=new Set([
    `${ORIGIN}/`,
    `${ORIGIN}/minimi-ccnl/`,
    `${ORIGIN}/minimi-ccnl.json`,
    ...CONTRATTI_SEO.map(c=>`${ORIGIN}/minimi-ccnl/${c.slug}/`),
  ]);
  for(const link of links){
    assert.ok(ammessi.has(link),link);
    if(link.endsWith('.json'))continue;
    assert.match(link,/^https:\/\/www\.dovevalatuaral\.com\/(?:$|.*\/$)/);
    assert.doesNotMatch(link,/\/minimi-ccnl\/[^/]+\/[^/]+\//);
  }
  for(const rotta of ROTTE.filter(rotta=>rotta.split('/').filter(Boolean).length>2))
    assert.ok(!testo.includes(`${ORIGIN}${rotta}`),rotta);
  for(const c of CONTRATTI_SEO)
    assert.ok(testo.includes(`${ORIGIN}/minimi-ccnl/${c.slug}/`),c.slug);
});

test('minimi-ccnl.json è valido, non vuoto e coerente col dataset delle pagine',()=>{
  generate(publicDir,{alla});
  const raw=readPublic('minimi-ccnl.json');
  const dati=JSON.parse(raw);
  assert.equal(dati.versioneDataset,R.VERSIONE_DATASET);
  assert.equal(dati.origine,`${ORIGIN}/`);
  assert.equal(dati.hub,`${ORIGIN}/minimi-ccnl/`);
  assert.ok(Array.isArray(dati.contratti)&&dati.contratti.length===CONTRATTI_SEO.length);
  assert.deepEqual(dati,datasetMinimi({alla}));
  for(const seo of CONTRATTI_SEO){
    const voce=dati.contratti.find(c=>c.slug===seo.slug);
    const contratto=R.trovaContratto(seo.id);
    assert.ok(voce,seo.slug);
    assert.equal(voce.id,seo.id);
    assert.equal(voce.nome,contratto.nome);
    assert.equal(voce.url,`${ORIGIN}/minimi-ccnl/${seo.slug}/`);
    if(contratto.fonte&&contratto.fonte.verificataIl)assert.equal(voce.lastUpdated,contratto.fonte.verificataIl);
    if(contratto.fonte){
      assert.equal(voce.fonte.titolo,contratto.fonte.titolo);
      assert.equal(voce.fonte.url,contratto.fonte.url);
    }
    const sezioni=R.sezioni(seo.id);
    if(sezioni.length){
      assert.equal(voce.sezioni.length,sezioni.length);
      for(const sezione of sezioni){
        const pubblicata=voce.sezioni.find(s=>s.id===sezione.id);
        const vigente=R.tabellaVigente(seo.id,alla,sezione.id);
        assert.equal(pubblicata.decorrenza,vigente.decorrenza);
        assert.equal(pubblicata.livelli.length,vigente.livelli.length);
        for(const livello of vigente.livelli){
          const riga=pubblicata.livelli.find(l=>l.codice===livello.codice);
          assert.equal(riga.minimoMensile,livello.totale,`${seo.slug} ${sezione.id} ${livello.codice}`);
        }
      }
    }else{
      const vigente=R.tabellaVigente(seo.id,alla);
      assert.equal(voce.decorrenza,vigente.decorrenza);
      assert.equal(voce.livelli.length,vigente.livelli.length);
      assert.ok(voce.livelli.length>0);
      for(const livello of vigente.livelli){
        const riga=voce.livelli.find(l=>l.codice===livello.codice);
        assert.equal(riga.minimoMensile,livello.totale,`${seo.slug} ${livello.codice}`);
      }
    }
  }
});

test('JSON dei minimi e chiave IndexNow restano fuori dalla sitemap',()=>{
  generate(publicDir,{alla});
  const sitemap=readPublic('sitemap.xml');
  const chiave=chiaveIndexNow();
  assert.ok(!sitemap.includes('minimi-ccnl.json'));
  assert.ok(!sitemap.includes(`${chiave}.txt`));
  assert.ok(!sitemap.includes('llms.txt'));
});

test('la chiave IndexNow è un file pubblico di 32 caratteri alfanumerici',()=>{
  generate(publicDir,{alla});
  const chiave=chiaveIndexNow();
  assert.match(chiave,/^[a-zA-Z0-9]{32}$/);
  const file=resolve(publicDir,`${chiave}.txt`);
  assert.ok(existsSync(file));
  assert.equal(readFileSync(file,'utf8').trim(),chiave);
});

test('vercel.json marca il JSON dei minimi con X-Robots-Tag noindex',()=>{
  const config=JSON.parse(readFileSync(resolve(root,'vercel.json'),'utf8'));
  const regola=(config.headers||[]).find(header=>header.source==='/minimi-ccnl.json');
  assert.ok(regola,'manca la regola headers per /minimi-ccnl.json');
  assert.ok(regola.headers.some(header=>header.key==='X-Robots-Tag'&&header.value==='noindex'));
});

test('lo script IndexNow in --dry-run valida gli URL e non invia nulla',()=>{
  const script=resolve(root,'processo/attrezzi/invia-indexnow.cjs');
  const canonico=`${ORIGIN}/minimi-ccnl/commercio/`;
  const ok=spawnSync(process.execPath,[script,'--dry-run',`${ORIGIN}/`,canonico],{encoding:'utf8'});
  assert.equal(ok.status,0,ok.stderr);
  const esito=JSON.parse(ok.stdout);
  assert.equal(esito.dryRun,true);
  assert.equal(esito.endpoint,'https://api.indexnow.org/indexnow');
  assert.deepEqual(esito.payload.urlList,[`${ORIGIN}/`,canonico]);
  assert.equal(esito.payload.host,'www.dovevalatuaral.com');
  assert.equal(esito.payload.key,chiaveIndexNow());

  for(const url of [
    'https://dovevalatuaral.com/',
    'http://www.dovevalatuaral.com/',
    'https://www.dovevalatuaral.com/minimi-ccnl/commercio',
    'https://preview.dovevalatuaral.com/',
    `${ORIGIN}/minimi-ccnl.json`,
  ]){
    assert.equal(urlCanonicoProduzione(url),false,url);
    const ko=spawnSync(process.execPath,[script,'--dry-run',url],{encoding:'utf8'});
    assert.notEqual(ko.status,0,url);
  }
});
