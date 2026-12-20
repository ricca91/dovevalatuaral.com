const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {CONTRATTI_SEO}=require('./genera-pagine-ccnl.js');
const {CONTRATTI,box}=require('./iscrizione-box.js');
const {sitemap}=require('./genera-pagine-ral.js');

const root=path.join(__dirname,'..');
const leggi=(base,file)=>fs.readFileSync(path.join(base,file),'utf8');

test('catalogo iscrizione allineato ai 19 CCNL di CONTRATTI_SEO',()=>{
  assert.equal(CONTRATTI.length,19);
  assert.deepEqual(CONTRATTI.map(([slug])=>slug),CONTRATTI_SEO.map(c=>c.slug));
  assert.deepEqual(CONTRATTI.map(([,titolo])=>titolo),CONTRATTI_SEO.map(c=>c.titoloTabella));
});

test('il box settore preseleziona il CCNL e non usa h1/h2',()=>{
  const html=box({slug:'commercio',titolo:'CCNL Commercio'});
  assert.match(html,/data-iscrizione-form/);
  assert.match(html,/Avvisami quando si rinnova il CCNL Commercio/);
  assert.match(html,/<option value="commercio" selected>/);
  assert.match(html,/name="sito_web"/);
  assert.match(html,/tabindex="-1"/);
  assert.doesNotMatch(html,/<h1|<h2/);
  assert.match(html,/href="\/privacy\/"/);
});

test('privacy: esiste in prototipo, noindex follow, canonical, fuori sitemap',()=>{
  const html=leggi(__dirname,'privacy/index.html');
  assert.match(html,/<meta name="robots" content="noindex, follow">/);
  assert.match(html,/<link rel="canonical" href="https:\/\/www\.dovevalatuaral\.com\/privacy\/">/);
  assert.match(html,/Riccardo Sartori/);
  assert.match(html,/info@dovevalatuaral\.com/);
  assert.doesNotMatch(html,/ciao@dovevalatuaral\.com/);
  assert.match(html,/eu-central-1/);
  assert.match(html,/Google Analytics 4/);
  assert.match(html,/DataFast/);
  assert.match(html,/Garante per la protezione dei dati personali/);
  require('../processo/attrezzi/genera-home.cjs').generate();
  require('./genera-pagine-ral.js').generate();
  const xml=fs.readFileSync(path.join(__dirname,'sitemap.xml'),'utf8');
  assert.doesNotMatch(xml,/\/privacy\//);
  assert.doesNotMatch(sitemap(),/\/privacy\//);
});

test('form presente in home, hub, tabella CCNL preselezionata e un articolo',()=>{
  require('../processo/attrezzi/genera-home.cjs').generate();
  require('./genera-pagine-ral.js').generate();
  const home=leggi(__dirname,'index.html');
  assert.match(home,/data-iscrizione-form/);
  assert.match(home,/Resta aggiornato su CCNL e stipendio netto/);
  assert.match(home,/href="\/privacy\/"/);
  assert.match(home,/iscrizione-ui\.js/);
  const hub=leggi(__dirname,'minimi-ccnl/index.html');
  assert.match(hub,/data-iscrizione-form/);
  const commercio=leggi(__dirname,'minimi-ccnl/commercio/index.html');
  assert.match(commercio,/data-iscrizione-form/);
  assert.match(commercio,/<option value="commercio" selected>/);
  assert.match(commercio,/Avvisami quando si rinnova il CCNL Commercio/);
  const livello=leggi(__dirname,'minimi-ccnl/commercio/5-livello/index.html');
  assert.doesNotMatch(livello,/data-iscrizione-form/);
  const articolo=leggi(__dirname,'blog/come-leggere-busta-paga/index.html');
  assert.match(articolo,/data-iscrizione-form/);
  assert.match(articolo,/href="\/privacy\/"/);
});

test('build copia privacy in dist e la tiene fuori dalla sitemap',()=>{
  const result=spawnSync(process.execPath,['processo/attrezzi/build.cjs'],{cwd:root,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const dist=path.join(root,'dist');
  assert.ok(fs.existsSync(path.join(dist,'privacy/index.html')));
  const html=leggi(dist,'privacy/index.html');
  assert.match(html,/<meta name="robots" content="noindex, follow">/);
  const xml=leggi(dist,'sitemap.xml');
  assert.doesNotMatch(xml,/\/privacy\//);
  assert.match(leggi(dist,'index.html'),/data-iscrizione-form/);
  assert.ok(fs.existsSync(path.join(dist,'iscrizione-ui.js')));
  assert.ok(fs.existsSync(path.join(dist,'iscrizione-box.js')));
});
