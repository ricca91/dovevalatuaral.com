const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {test}=require('node:test');
const {ROTTE,NOINDEX_FOLLOW,generate}=require('./genera-pagine-ccnl.js');
const {sitemap}=require('./genera-pagine-ral.js');

/* Test di potatura SEO: 20 sottopagine livello in noindex, follow,
   fuori dalla sitemap, ancora scansionabili. Le preview Vercel
   ricevono X-Robots-Tag solo sull'host *.vercel.app. */
const ORIGIN='https://www.dovevalatuaral.com';
const ALLA='2026-09-22';
const ATTESE=Object.freeze([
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
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'potatura-seo-'));
generate(dir,{alla:ALLA});
const leggi=rotta=>fs.readFileSync(path.join(dir,rotta,'index.html'),'utf8');
const uno=(html,re,label)=>{const m=[...html.matchAll(re)];assert.equal(m.length,1,label);return m[0][1];};
const noindex=new Set(ATTESE);

function valoreMatch(value,actual){
  if(value==null)return true;
  if(typeof value==='string'){
    if(value===actual)return true;
    try{return new RegExp(`^(?:${value})$`).test(actual);}catch{return false;}
  }
  if(typeof value!=='object')return false;
  if(value.eq!=null&&actual!==String(value.eq))return false;
  if(value.neq!=null&&actual===String(value.neq))return false;
  if(value.suf&&!actual.endsWith(value.suf))return false;
  if(value.pre&&!actual.startsWith(value.pre))return false;
  if(value.re&&!new RegExp(value.re).test(actual))return false;
  if(value.inc&&!value.inc.includes(actual))return false;
  if(value.ninc&&value.ninc.includes(actual))return false;
  return true;
}

function regolaSiApplica(rule,host){
  if(!rule.has)return true;
  return rule.has.every(cond=>{
    if(cond.type!=='host')return true;
    return valoreMatch(cond.value,host);
  });
}

function haNoindex(rule){
  return (rule.headers||[]).some(h=>/^x-robots-tag$/i.test(h.key)&&/\bnoindex\b/i.test(h.value));
}

function robotsNoindexSuHost(config,host){
  return (config.headers||[]).some(rule=>{
    /* Il JSON grezzo dei minimi resta noindex anche in produzione:
       non è una pagina HTML e non deve far fallire il controllo
       sugli host canonici. */
    if(rule.source==='/minimi-ccnl.json')return false;
    if(!regolaSiApplica(rule,host))return false;
    return haNoindex(rule);
  });
}

function robotsBlocca(robots,rotta){
  const linee=robots.split(/\r?\n/).map(l=>l.replace(/#.*$/,'').trim()).filter(Boolean);
  let agente=null,regole=[];
  const gruppi=[];
  for(const linea of linee){
    const m=linea.match(/^(User-agent|Allow|Disallow|Sitemap):\s*(.*)$/i);
    if(!m)continue;
    const [,campo,valore]=m;
    if(/^user-agent$/i.test(campo)){
      if(agente)gruppi.push({agente,regole});
      agente=valore;regole=[];
    }else if(/^(allow|disallow)$/i.test(campo)&&agente){
      regole.push({tipo:campo.toLowerCase(),path:valore});
    }
  }
  if(agente)gruppi.push({agente,regole});
  const gruppo=gruppi.find(g=>g.agente==='*')||gruppi[0];
  if(!gruppo)return false;
  let permesso=true;
  for(const regola of gruppo.regole){
    if(!regola.path)continue;
    if(rotta===regola.path||rotta.startsWith(regola.path))permesso=regola.tipo==='allow';
  }
  return !permesso;
}

test('l’elenco di potatura è esattamente le 20 sottopagine livello richieste',()=>{
  assert.deepEqual([...NOINDEX_FOLLOW], [...ATTESE]);
  assert.equal(NOINDEX_FOLLOW.length,20);
  assert.equal(new Set(NOINDEX_FOLLOW).size,20);
  for(const rotta of ATTESE){
    assert.ok(ROTTE.includes(rotta),rotta);
    assert.equal(rotta.split('/').filter(Boolean).length,3,rotta);
  }
  assert.equal(ROTTE.length,103);
  assert.equal(ROTTE.filter(r=>!noindex.has(r)).length,83);
});

test('le 20 pagine hanno noindex, follow e restano self-canonical',()=>{
  for(const rotta of ATTESE){
    const html=leggi(rotta);
    const head=uno(html,/<head>([\s\S]*?)<\/head>/g,`${rotta}: head`);
    assert.equal(uno(head,/<meta name="robots" content="([^"]+)">/g,`${rotta}: robots`),'noindex, follow');
    assert.equal(uno(head,/<link rel="canonical" href="([^"]+)">/g,`${rotta}: canonical`),`${ORIGIN}${rotta}`);
    assert.equal([...html.matchAll(/<meta name="robots"/g)].length,1,`${rotta}: un solo robots`);
  }
});

test('le altre 83 pagine /minimi-ccnl/ non hanno noindex',()=>{
  const altre=ROTTE.filter(r=>!noindex.has(r));
  assert.equal(altre.length,83);
  for(const rotta of altre){
    const html=leggi(rotta);
    assert.doesNotMatch(html,/<meta\s+name="robots"\s+content="[^"]*noindex/i,rotta);
    assert.equal(uno(html,/<link rel="canonical" href="([^"]+)">/g,`${rotta}: canonical`),`${ORIGIN}${rotta}`);
  }
});

test('le 20 pagine restano linkate dalla tabella madre',()=>{
  for(const rotta of ATTESE){
    const tabella=rotta.replace(/[^/]+\/$/,'');
    assert.ok(leggi(tabella).includes(rotta),`${rotta}: link dalla tabella ${tabella}`);
  }
});

test('sitemap.xml esclude esattamente le 20 pagine e tiene tutte le altre',()=>{
  const xml=sitemap();
  const locs=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  for(const rotta of ATTESE)assert.ok(!locs.includes(`${ORIGIN}${rotta}`),`${rotta}: esclusa`);
  for(const rotta of ROTTE.filter(r=>!noindex.has(r)))
    assert.ok(locs.includes(`${ORIGIN}${rotta}`),`${rotta}: in sitemap`);
  const ccnlInSitemap=locs.filter(l=>l.startsWith(`${ORIGIN}/minimi-ccnl/`));
  assert.equal(ccnlInSitemap.length,83);
});

test('robots.txt non blocca nessuna delle 20 pagine',()=>{
  const robots=fs.readFileSync(path.join(__dirname,'robots.txt'),'utf8');
  assert.match(robots,/^Allow:\s*\/$/m);
  assert.doesNotMatch(robots,/^Disallow:/m);
  for(const rotta of ATTESE)assert.equal(robotsBlocca(robots,rotta),false,rotta);
});

test('vercel.json mette X-Robots-Tag noindex solo sugli host *.vercel.app',()=>{
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
  const regole=(config.headers||[]).filter(haNoindex);
  const globale=regole.find(rule=>rule.source==='/(.*)');
  const json=regole.find(rule=>rule.source==='/minimi-ccnl.json');
  assert.ok(globale,'manca la regola X-Robots-Tag globale /(.*)');
  assert.ok(json,'manca la regola X-Robots-Tag su /minimi-ccnl.json');
  assert.ok(Array.isArray(globale.has)&&globale.has.length,'noindex globale senza condizione has');
  assert.ok(globale.has.some(cond=>cond.type==='host'&&cond.value&&cond.value.suf==='.vercel.app'),
    'noindex globale senza has su host *.vercel.app');
  for(const rule of regole){
    if(rule.source==='/minimi-ccnl.json')continue;
    assert.ok(Array.isArray(rule.has)&&rule.has.length, 'X-Robots-Tag senza condizione has');
    assert.ok(rule.has.some(cond=>cond.type==='host'),'X-Robots-Tag senza has su host');
  }
  for(const host of [
    'dovevalatuaral-git-seo-team.vercel.app',
    'dovevalatuaral-abc123-team.vercel.app',
    'dovevalatuaral.vercel.app',
  ]){
    assert.equal(regolaSiApplica(globale,host),true,host);
    assert.equal(robotsNoindexSuHost(config,host),true,host);
  }
  for(const host of [
    'www.dovevalatuaral.com',
    'dovevalatuaral.com',
    'WWW.DOVEVALUATUARAL.COM',
  ]){
    assert.equal(regolaSiApplica(globale,host),false,host);
    assert.equal(robotsNoindexSuHost(config,host),false,host);
  }
});
