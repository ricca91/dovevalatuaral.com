/* Invia a IndexNow gli URL canonici di produzione dopo il deploy.
   Non parte in build né nei test: va lanciato a mano, e --dry-run
   stampa il payload senza chiamare l'API. */
const {ORIGIN,chiaveIndexNow}=require('./genera-visibilita-ai.cjs');

const ENDPOINT='https://api.indexnow.org/indexnow';
const HOST='www.dovevalatuaral.com';

function urlCanonicoProduzione(valore){
  let url;
  try{url=new URL(valore);}
  catch(_){return false;}
  if(url.protocol!=='https:'||url.hostname!==HOST||url.port)return false;
  if(url.username||url.password||url.search||url.hash)return false;
  if(url.origin!==ORIGIN)return false;
  return url.pathname==='/'||url.pathname.endsWith('/');
}

function parseArgs(argv){
  const dryRun=argv.includes('--dry-run');
  const urls=argv.filter(argomento=>argomento!=='--dry-run');
  return {dryRun,urls};
}

function payload(urls,chiave=chiaveIndexNow()){
  return {
    host:HOST,
    key:chiave,
    keyLocation:`${ORIGIN}/${chiave}.txt`,
    urlList:urls,
  };
}

async function invia(urls,{dryRun=false,fetchImpl=fetch}={}){
  if(!urls.length)throw new Error('Indicare almeno un URL canonico di produzione.');
  const invalidi=urls.filter(url=>!urlCanonicoProduzione(url));
  if(invalidi.length)
    throw new Error(`URL non canonici di produzione: ${invalidi.join(', ')}`);
  const corpo=payload(urls);
  if(dryRun)return {dryRun:true,endpoint:ENDPOINT,payload:corpo};
  const risposta=await fetchImpl(ENDPOINT,{
    method:'POST',
    headers:{'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify(corpo),
  });
  return {dryRun:false,status:risposta.status,ok:risposta.ok,payload:corpo};
}

async function main(argv=process.argv.slice(2)){
  const {dryRun,urls}=parseArgs(argv);
  const esito=await invia(urls,{dryRun});
  if(dryRun){
    console.log(JSON.stringify({dryRun:true,endpoint:esito.endpoint,payload:esito.payload},null,2));
    return;
  }
  console.log(`IndexNow ${esito.status}: ${esito.payload.urlList.length} URL`);
  if(!esito.ok)process.exitCode=1;
}

if(require.main===module){
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
}

module.exports={ENDPOINT,HOST,urlCanonicoProduzione,parseArgs,payload,invia,main};
