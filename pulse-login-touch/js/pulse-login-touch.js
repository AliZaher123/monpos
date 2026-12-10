// Rôle du fichier : Logique de Connexion tactile par code PIN : données, événements et mise à jour de l’interface.
    (() => {
      document.querySelector('#copyrightYear').textContent = new Date().getFullYear();
      const pin = [], display = document.querySelector('#pinDisplay'), submit = document.querySelector('#submit'), message = document.querySelector('#message'), card = document.querySelector('#pinCard');
      let locked = false;
      const minPinLength = 4, maxPinLength = 12;
      // Reconstruit les éléments de la page à partir des données en mémoire.
      function render() { display.replaceChildren(...Array.from({length:maxPinLength},(_,i)=>{const slot=document.createElement('span');slot.textContent=i<pin.length?'●':'○';slot.setAttribute('aria-hidden','true');return slot;})); display.setAttribute('aria-label',pin.length+' chiffre'+(pin.length===1?'':'s')+' saisi'+(pin.length===1?'':'s')+' sur '+maxPinLength); submit.disabled = pin.length<minPinLength || locked; }
      const tapEffect = window.tapEffect || (() => {});
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelectorAll('[data-digit]').forEach(btn=>btn.addEventListener('click',()=>{if(locked||pin.length>=maxPinLength)return;window.HelpStoreSound?.play('category');tapEffect(btn);pin.push(btn.dataset.digit);message.textContent='Touchez les chiffres pour continuer.';render();}));
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#backspace').addEventListener('click',e=>{if(locked)return;window.HelpStoreSound?.play('category');tapEffect(e.currentTarget);pin.pop();render();});
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#clear').addEventListener('click',e=>{if(locked)return;window.HelpStoreSound?.play('category');tapEffect(e.currentTarget);pin.length=0;render();});
      // Regroupe le traitement nommé « unlock » pour le réutiliser dans le reste du fichier.
      async function unlock() {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (pin.length<minPinLength || pin.length>maxPinLength || locked) return;
        window.HelpStoreSound?.prepare();
        locked=true;render();message.textContent='Vérification du code…';
        // Envoie une requête au serveur et récupère sa réponse.
        let response,result;try{response=await fetch('/api/user/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:pin.join('')})});result=await response.json();}catch{result={error:'Serveur inaccessible.'};}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!response?.ok) { window.HelpStoreSound?.play('error');locked=false;message.textContent=result.error||'Code incorrect. Réessayez.';message.classList.remove('text-secondary','text-success');message.classList.add('text-danger');pin.length=0;render();window.HelpStoreLoginFx?.shake(card);return; }
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        localStorage.setItem('helpstoreSession',JSON.stringify(result.user));
        window.HelpStoreSound?.play('sale');
        message.classList.remove('text-secondary','text-danger');message.classList.add('text-success');message.textContent='Code accepté · ouverture de la caisse…';
        const redirectDelay=window.HelpStoreLoginFx?.celebrate(card)??400;
        setTimeout(()=>{window.location.replace('/pulse-pos.html');},redirectDelay);
      }
      // Traite la soumission du formulaire et valide les informations saisies.
      submit.addEventListener('click',unlock);
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#createAdmin').addEventListener('click',async()=>{window.HelpStoreSound?.prepare();const first=document.querySelector('#setupPin').value,second=document.querySelector('#setupPinConfirm').value;if(!/^\d{4,12}$/.test(first)||first!==second){window.HelpStoreSound?.play('error');message.textContent='Saisissez deux fois le même code, de 4 à 12 chiffres.';message.className='small text-danger mb-3';return;}const button=document.querySelector('#createAdmin');button.disabled=true;try{const response=await fetch('/api/user/bootstrap',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:first})}),result=await response.json();if(!response.ok)throw new Error(result.error||'Création impossible.');localStorage.setItem('helpstoreSession',JSON.stringify(result.user));window.HelpStoreSound?.play('sale');locked=true;message.className='small text-success mb-3';message.textContent='Compte créé · ouverture de la caisse…';setTimeout(()=>location.href='pulse-pos.html',500);}catch(error){window.HelpStoreSound?.play('error');button.disabled=false;message.className='small text-danger mb-3';message.textContent=error.message;}});
      // Traduit la touche pressée en action de l’interface.
      document.addEventListener('keydown',e=>{
        // Let PIN setup fields receive normal keyboard input. The virtual keypad
        // shortcuts are only for the login screen, where no text field is focused.
        if(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target.isContentEditable)return;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(/^\d$/.test(e.key)){e.preventDefault();document.querySelector('[data-digit="'+e.key+'"]').click();}
        // Gère le cas qui ne correspond pas à la condition précédente.
        else if(e.key==='Backspace'){document.querySelector('#backspace').click();}
        // Gère le cas qui ne correspond pas à la condition précédente.
        else if(e.key==='Escape'){pin.length=0;render();}
        // Gère le cas qui ne correspond pas à la condition précédente.
        else if(e.key==='Enter')unlock();
      });
      window.HelpStoreLoginFx?.intro(document.querySelector('#welcomePanel'),card);
      render();window.HelpStoreStorageReady?.then(state=>{if(!state)return;if(state.migrationError){locked=true;render();message.className='small text-danger mb-3';message.textContent=state.migrationError+' Les anciens comptes n’ont pas été effacés.';return;}if(state.authenticated){location.href='pulse-pos.html';return;}if(state.setupRequired){document.querySelector('#pinDisplay').classList.add('d-none');document.querySelector('#keypad').classList.add('d-none');submit.classList.add('d-none');document.querySelector('#setupPanel').classList.remove('d-none');document.querySelector('#loginTitle').textContent='Créer le compte administrateur';document.querySelector('#pinCard > div > p').textContent='Définissez le code PIN principal de votre boutique.';message.textContent='Choisissez un code PIN de 4 à 12 chiffres.';}});
    })();
  
