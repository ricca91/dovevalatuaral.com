/* Aggancia ogni form [data-iscrizione-form] e invia POST /api/iscrizione. */
(()=>{
  const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function stato(form,testo,tipo){
    const nodo=form.querySelector('[data-iscrizione-stato]');
    if(!nodo)return;
    nodo.textContent=testo||'';
    nodo.dataset.tipo=tipo||'';
  }
  function valore(form,nome){
    const campo=form.elements.namedItem(nome);
    return campo&&'value' in campo?String(campo.value):'';
  }
  async function invia(form){
    const email=valore(form,'email').trim().toLowerCase();
    const consenso=form.elements.namedItem('consenso');
    const bottone=form.querySelector('[type="submit"]');
    if(!email||email.length>254||!EMAIL_RE.test(email)){
      stato(form,'Inserisci un indirizzo email valido.','errore');
      form.elements.namedItem('email')?.focus();
      return;
    }
    if(!consenso||!consenso.checked){
      stato(form,'Per iscriverti devi accettare il consenso alla privacy.','errore');
      consenso?.focus();
      return;
    }
    stato(form,'Invio in corso…','loading');
    if(bottone)bottone.disabled=true;
    form.setAttribute('aria-busy','true');
    try{
      const risposta=await fetch('/api/iscrizione',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          email,
          ccnl:valore(form,'ccnl').trim(),
          pagina_sorgente:location.pathname||'/',
          consenso:true,
          sito_web:valore(form,'sito_web'),
        }),
      });
      let dati={};
      try{dati=await risposta.json();}catch(_){dati={};}
      if(risposta.ok&&dati.ok){
        stato(form,dati.messaggio||'Iscrizione registrata.',dati.giaIscritto?'gia':'ok');
        form.reset();
        const select=form.elements.namedItem('ccnl');
        if(select&&select.dataset.preselezionato)select.value=select.dataset.preselezionato;
      }else{
        stato(form,dati.messaggio||'Non è stato possibile registrare l\'iscrizione. Riprova più tardi.','errore');
      }
    }catch(_){
      stato(form,'Non è stato possibile registrare l\'iscrizione. Riprova più tardi.','errore');
    }finally{
      if(bottone)bottone.disabled=false;
      form.removeAttribute('aria-busy');
    }
  }
  function aggancia(form){
    if(form.dataset.iscrizionePronto)return;
    form.dataset.iscrizionePronto='1';
    const select=form.elements.namedItem('ccnl');
    if(select&&select.value)select.dataset.preselezionato=select.value;
    form.addEventListener('submit',e=>{e.preventDefault();invia(form);});
  }
  function avvia(){
    document.querySelectorAll('[data-iscrizione-form]').forEach(aggancia);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',avvia);
  else avvia();
  const osservatore=new MutationObserver(avvia);
  osservatore.observe(document.documentElement,{childList:true,subtree:true});
})();
