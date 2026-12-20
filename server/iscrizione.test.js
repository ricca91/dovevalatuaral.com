const {test}=require('node:test'),assert=require('node:assert/strict');
const {rispondi,TESTO_CONSENSO,MESSAGGI}=require('./iscrizione.js');
const handler=require('../api/iscrizione.js');

const envOk={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service-role-test'};
const valida={email:'  Nome@Email.IT ',ccnl:'  commercio  ',pagina_sorgente:'  /minimi-ccnl/commercio/  ',consenso:true,sito_web:''};

function rispostaFetch({status=201,body=''}={}){
  return {status,async text(){return body;}};
}

function request(handlerFn, {method='POST',body=valida,env=envOk,fetchImpl,now}={}){
  const result={headers:{},statusCode:200,body:null};
  const req={method,body};
  const res={
    set statusCode(n){result.statusCode=n;},
    get statusCode(){return result.statusCode;},
    setHeader(k,v){result.headers[k.toLowerCase()]=v;},
    end(chunk){result.body=chunk;},
  };
  return Promise.resolve(handlerFn(req,res,{env,fetchImpl,now})).then(()=>{
    result.json=result.body?JSON.parse(result.body):null;
    return result;
  });
}

test('iscrizione valida: normalizza, scrive su PostgREST e risponde 200',async()=>{
  const chiamate=[];
  const fetchImpl=async(url,opts)=>{chiamate.push({url,opts});return rispostaFetch({status:201});};
  const now=()=>new Date('2026-12-20T21:00:00.000Z');
  const r=await request((req,res,opt)=>rispondi(req,res,opt),{fetchImpl,now});
  assert.equal(r.statusCode,200);
  assert.deepEqual(r.json,{ok:true,giaIscritto:false,messaggio:MESSAGGI.nuova});
  assert.equal(chiamate.length,1);
  assert.equal(chiamate[0].url,'https://example.supabase.co/rest/v1/iscritti');
  assert.equal(chiamate[0].opts.method,'POST');
  assert.equal(chiamate[0].opts.headers.apikey,envOk.SUPABASE_SERVICE_ROLE_KEY);
  assert.equal(chiamate[0].opts.headers.Authorization,`Bearer ${envOk.SUPABASE_SERVICE_ROLE_KEY}`);
  assert.equal(chiamate[0].opts.headers['Content-Type'],'application/json');
  assert.equal(chiamate[0].opts.headers.Prefer,'return=minimal');
  assert.deepEqual(JSON.parse(chiamate[0].opts.body),{
    email:'nome@email.it',
    ccnl:'commercio',
    pagina_sorgente:'/minimi-ccnl/commercio/',
    consenso:true,
    testo_consenso:TESTO_CONSENSO,
    consenso_at:'2026-12-20T21:00:00.000Z',
    stato:'attivo',
  });
});

test('email duplicata 409 o 23505: 200 senza esporre l\'errore tecnico',async()=>{
  for(const fetchImpl of [
    async()=>rispostaFetch({status:409,body:'duplicate'}),
    async()=>rispostaFetch({status:400,body:JSON.stringify({code:'23505',message:'duplicate key'})}),
  ]){
    const r=await request((req,res,opt)=>rispondi(req,res,opt),{fetchImpl});
    assert.equal(r.statusCode,200);
    assert.deepEqual(r.json,{ok:true,giaIscritto:true,messaggio:MESSAGGI.duplicata});
    assert.doesNotMatch(r.body,/23505|duplicate|supabase/i);
  }
});

test('email non valida: 400 in italiano, nessuna scrittura',async()=>{
  let scritto=false;
  const fetchImpl=async()=>{scritto=true;return rispostaFetch();};
  for(const email of ['', 'non-email', 'a@b', 'a@b.c', `${'a'.repeat(250)}@x.it`, 12, null]){
    const r=await request((req,res,opt)=>rispondi(req,res,opt),{body:{...valida,email},fetchImpl});
    assert.equal(r.statusCode,400,String(email));
    assert.equal(r.json.messaggio,MESSAGGI.email);
  }
  assert.equal(scritto,false);
});

test('consenso mancante o non strettamente true: 400',async()=>{
  let scritto=false;
  const fetchImpl=async()=>{scritto=true;return rispostaFetch();};
  for(const consenso of [undefined,false,'true',1,null]){
    const body={...valida};if(consenso===undefined)delete body.consenso;else body.consenso=consenso;
    const r=await request((req,res,opt)=>rispondi(req,res,opt),{body,fetchImpl});
    assert.equal(r.statusCode,400);
    assert.equal(r.json.messaggio,MESSAGGI.consenso);
  }
  assert.equal(scritto,false);
});

test('honeypot compilato: 200 senza scrivere su Supabase',async()=>{
  let scritto=false;
  const fetchImpl=async()=>{scritto=true;return rispostaFetch();};
  const r=await request((req,res,opt)=>rispondi(req,res,opt),{body:{...valida,sito_web:'  https://spam.test  '},fetchImpl});
  assert.equal(r.statusCode,200);
  assert.deepEqual(r.json,{ok:true,messaggio:MESSAGGI.honeypot});
  assert.equal(scritto,false);
});

test('metodo non POST: 405 con Allow POST',async()=>{
  for(const method of ['GET','HEAD','PUT','DELETE']){
    const r=await request(handler,{method,body:undefined});
    assert.equal(r.statusCode,405);
    assert.equal(r.headers.allow,'POST');
  }
});

test('env mancanti: 503 senza esporre le chiavi',async()=>{
  let scritto=false;
  const fetchImpl=async()=>{scritto=true;return rispostaFetch();};
  for(const env of [{},{SUPABASE_URL:'https://example.supabase.co'},{SUPABASE_SERVICE_ROLE_KEY:'secret-key'}]){
    const r=await request((req,res,opt)=>rispondi(req,res,opt),{env,fetchImpl});
    assert.equal(r.statusCode,503);
    assert.equal(r.json.messaggio,MESSAGGI.config);
    assert.doesNotMatch(r.body,/secret-key|SUPABASE_SERVICE_ROLE_KEY|example\.supabase/);
  }
  assert.equal(scritto,false);
});

test('errore Supabase imprevisto: 500 pulito, chiavi non in risposta',async()=>{
  const fetchImpl=async()=>rispostaFetch({status:500,body:'boom service-role-test'});
  const r=await request((req,res,opt)=>rispondi(req,res,opt),{fetchImpl});
  assert.equal(r.statusCode,500);
  assert.equal(r.json.messaggio,MESSAGGI.supabase);
  assert.doesNotMatch(r.body,/service-role-test|boom/);
});

test('ccnl oltre 80 caratteri viene troncato; pagina_sorgente default /',async()=>{
  const chiamate=[];
  const fetchImpl=async(url,opts)=>{chiamate.push(opts);return rispostaFetch({status:204});};
  const r=await request((req,res,opt)=>rispondi(req,res,opt),{
    body:{email:'ok@email.it',consenso:true,ccnl:`  ${'x'.repeat(90)}  `,pagina_sorgente:'   '},
    fetchImpl,
  });
  assert.equal(r.statusCode,200);
  const riga=JSON.parse(chiamate[0].body);
  assert.equal(riga.ccnl,'x'.repeat(80));
  assert.equal(riga.pagina_sorgente,'/');
});

test('ccnl assente diventa null',async()=>{
  const chiamate=[];
  const fetchImpl=async(url,opts)=>{chiamate.push(opts);return rispostaFetch({status:200});};
  await request((req,res,opt)=>rispondi(req,res,opt),{body:{email:'ok@email.it',consenso:true},fetchImpl});
  assert.equal(JSON.parse(chiamate[0].body).ccnl,null);
});
