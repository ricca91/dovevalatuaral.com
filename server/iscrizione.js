/* Iscrizione agli avvisi CCNL e netto: valida il POST e scrive su
   Supabase con fetch nativo. Le chiavi restano in env, mai in risposta. */
const TESTO_CONSENSO='v1-2026-12: Consenso iscrizione aggiornamenti CCNL e calcolo netto su dovevalatuaral.com (/privacy/)';
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MESSAGGI={
  honeypot:'Iscrizione registrata.',
  nuova:'Iscrizione confermata! Ti scriveremo solo quando ci sono aggiornamenti utili su CCNL o stipendio netto.',
  duplicata:'Sei già iscritto: ti avviseremo appena ci sono novità.',
  email:'Inserisci un indirizzo email valido.',
  consenso:'Per iscriverti devi accettare il consenso alla privacy.',
  json:'Richiesta non valida.',
  config:'Il servizio di iscrizione non è al momento disponibile.',
  supabase:'Non è stato possibile registrare l\'iscrizione. Riprova più tardi.',
};

function json(res,status,body,extra={}){
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  for(const [k,v] of Object.entries(extra))res.setHeader(k,v);
  return res.end(JSON.stringify(body));
}

function leggiCorpo(req){
  if(req.body!=null&&req.body!==''){
    if(typeof req.body==='object'&&!Buffer.isBuffer(req.body))return Promise.resolve(req.body);
    const raw=Buffer.isBuffer(req.body)?req.body.toString('utf8'):String(req.body);
    try{return Promise.resolve(JSON.parse(raw));}
    catch(_){return Promise.reject(Object.assign(new Error('json'),{codice:'json'}));}
  }
  if(typeof req.on!=='function')return Promise.resolve({});
  return new Promise((resolve,reject)=>{
    const chunks=[];
    req.on('data',c=>chunks.push(c));
    req.on('end',()=>{
      const raw=Buffer.concat(chunks).toString('utf8').trim();
      if(!raw)return resolve({});
      try{resolve(JSON.parse(raw));}
      catch(_){reject(Object.assign(new Error('json'),{codice:'json'}));}
    });
    req.on('error',reject);
  });
}

function testo(valore,max){
  if(typeof valore!=='string')return null;
  const t=valore.trim();
  if(!t)return null;
  return t.length>max?t.slice(0,max):t;
}

function honeypotCompilato(sito){
  return typeof sito==='string'&&sito.trim()!=='';
}

function emailValida(email){
  return typeof email==='string'&&email.length<=254&&EMAIL_RE.test(email);
}

function duplicata(status,payload){
  if(status===409)return true;
  const testoErrore=typeof payload==='string'?payload:JSON.stringify(payload||{});
  return /23505/.test(testoErrore);
}

async function rispondi(req,res,{env=process.env,fetchImpl=fetch,now=()=>new Date()}={}){
  if(req.method!=='POST'){
    res.setHeader('Allow','POST');
    return json(res,405,{ok:false,messaggio:'Metodo non consentito.'});
  }
  let body;
  try{body=await leggiCorpo(req);}
  catch(_){return json(res,400,{ok:false,messaggio:MESSAGGI.json});}
  if(!body||typeof body!=='object'||Array.isArray(body))
    return json(res,400,{ok:false,messaggio:MESSAGGI.json});

  if(honeypotCompilato(body.sito_web))
    return json(res,200,{ok:true,messaggio:MESSAGGI.honeypot});

  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  if(!emailValida(email))
    return json(res,400,{ok:false,messaggio:MESSAGGI.email});
  if(body.consenso!==true)
    return json(res,400,{ok:false,messaggio:MESSAGGI.consenso});

  const ccnl=testo(body.ccnl,80);
  const pagina=testo(body.pagina_sorgente,200)||'/';

  const url=typeof env.SUPABASE_URL==='string'?env.SUPABASE_URL.trim().replace(/\/$/,''):'';
  const key=typeof env.SUPABASE_SERVICE_ROLE_KEY==='string'?env.SUPABASE_SERVICE_ROLE_KEY.trim():'';
  if(!url||!key)
    return json(res,503,{ok:false,messaggio:MESSAGGI.config});

  const riga={
    email,
    ccnl,
    pagina_sorgente:pagina,
    consenso:true,
    testo_consenso:TESTO_CONSENSO,
    consenso_at:now().toISOString(),
    stato:'attivo',
  };

  let risposta;
  try{
    risposta=await fetchImpl(`${url}/rest/v1/iscritti`,{
      method:'POST',
      headers:{
        apikey:key,
        Authorization:`Bearer ${key}`,
        'Content-Type':'application/json',
        Prefer:'return=minimal',
      },
      body:JSON.stringify(riga),
    });
  }catch(_){
    return json(res,500,{ok:false,messaggio:MESSAGGI.supabase});
  }

  const status=risposta.status;
  let payload='';
  try{payload=await risposta.text();}catch(_){payload='';}

  if(duplicata(status,payload))
    return json(res,200,{ok:true,giaIscritto:true,messaggio:MESSAGGI.duplicata});
  if(status===201||status===200||status===204)
    return json(res,200,{ok:true,giaIscritto:false,messaggio:MESSAGGI.nuova});
  return json(res,500,{ok:false,messaggio:MESSAGGI.supabase});
}

module.exports={rispondi,TESTO_CONSENSO,MESSAGGI,EMAIL_RE};
