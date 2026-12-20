/* Markup del box iscrizione: un solo HTML per home, CCNL e blog.
   I 19 CCNL restano allineati a CONTRATTI_SEO (slug + titoloTabella). */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ISCRIZIONE_BOX=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const CONTRATTI=Object.freeze([
    ['commercio','CCNL Commercio'],
    ['metalmeccanico','CCNL Metalmeccanico'],
    ['pubblici-esercizi','CCNL Pubblici esercizi (FIPE)'],
    ['turismo','CCNL Turismo'],
    ['agenzie-di-viaggio','CCNL Agenzie di viaggio e tour operator'],
    ['logistica','CCNL Logistica e trasporto merci'],
    ['multiservizi','CCNL Multiservizi e pulizie'],
    ['studi-professionali','CCNL Studi professionali'],
    ['cooperative-sociali','CCNL Cooperative sociali'],
    ['dmo','CCNL DMO, distribuzione moderna'],
    ['metalmeccanico-confapi','CCNL Metalmeccanico Confapi'],
    ['grafici-editoriali','CCNL Grafici editoriali'],
    ['poligrafici','CCNL Poligrafici'],
    ['vetro','CCNL Vetro'],
    ['metalmeccanico-artigiano','CCNL Metalmeccanico artigiano'],
    ['industria-alimentare','CCNL Industria alimentare'],
    ['chimico-farmaceutico','CCNL Chimico farmaceutico'],
    ['gomma-plastica','CCNL Gomma plastica'],
    ['bancari','CCNL Bancari (ABI)'],
  ]);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function opzioni(selezionato){
    return `<option value="">Tutti / Nessun CCNL specifico</option>${CONTRATTI.map(([slug,titolo])=>
      `<option value="${esc(slug)}"${slug===selezionato?' selected':''}>${esc(titolo)}</option>`).join('')}`;
  }
  function testi({slug,titolo}={}){
    if(slug&&titolo)return{
      titolo:`Avvisami quando si rinnova il ${titolo}`,
      sotto:'Ti scriviamo quando cambiano i minimi o le regole del netto. Niente spam, disiscrizione in un clic.',
      invio:'Avvisami',
    };
    return{
      titolo:'Resta aggiornato su CCNL e stipendio netto',
      sotto:'Ti avvisiamo quando cambiano le aliquote 2026 o si rinnova il tuo CCNL. Niente spam, disiscrizione in un clic.',
      invio:'Avvisami',
    };
  }
  function box({slug='',titolo='',privacyHref='/privacy/'}={}){
    const t=testi({slug,titolo});
    const id=`iscrizione-${slug||'generale'}`;
    return `<aside class="iscrizione-box" data-iscrizione-box>
  <p class="iscrizione-box__titolo" id="${id}-titolo">${esc(t.titolo)}</p>
  <p class="iscrizione-box__sotto">${esc(t.sotto)}</p>
  <form class="iscrizione-form" data-iscrizione-form aria-labelledby="${id}-titolo" novalidate>
    <div class="iscrizione-form__riga">
      <div class="field">
        <label class="label" for="${id}-email">Email</label>
        <input class="input" id="${id}-email" data-iscrizione-campo name="email" type="email" required autocomplete="email" maxlength="254" placeholder="nome@email.it">
      </div>
      <div class="field">
        <label class="label" for="${id}-ccnl">CCNL <span class="hint">(facoltativo)</span></label>
        <select class="select" id="${id}-ccnl" data-iscrizione-campo name="ccnl">${opzioni(slug)}</select>
      </div>
    </div>
    <label class="check iscrizione-form__consenso">
      <input data-iscrizione-campo type="checkbox" name="consenso" value="true" required>
      <span>Ho letto la <a href="${esc(privacyHref)}">privacy policy</a> e voglio ricevere aggiornamenti su CCNL e stipendio netto.</span>
    </label>
    <div class="iscrizione-hp" aria-hidden="true">
      <label for="${id}-sito">Sito web</label>
      <input id="${id}-sito" data-iscrizione-campo name="sito_web" type="text" tabindex="-1" autocomplete="off">
    </div>
    <button class="btn btn--primary" data-iscrizione-campo type="submit">${esc(t.invio)}</button>
    <p class="iscrizione-form__stato" data-iscrizione-stato aria-live="polite"></p>
  </form>
</aside>`;
  }
  return {CONTRATTI,box,testi};
});
