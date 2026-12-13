// Rôle du fichier : Logique de Configuration de la boutique, des accès et des sauvegardes : données, événements et mise à jour de l’interface.
    (() => {
      const CONFIG_KEY='helpstoreConfig', USERS_KEY='helpstoreUsers', CATEGORIES_KEY='helpstoreCategories';
      const defaults={exchangeRate:1,currency:'',baseCurrency:'',secondaryCurrency:'USD',currencies:[],discountPercent:10};
      // Lit une valeur enregistrée dans le navigateur.
      const config=Object.assign({},defaults,JSON.parse(localStorage.getItem(CONFIG_KEY)||'{}'));
      // Affiche la rubrique choisie et garde les boutons synchronisés pour le clavier et les lecteurs d’écran.
      const configNavButtons=[...document.querySelectorAll('[data-config-target]')],configPanels=[...document.querySelectorAll('[data-config-panel]')];
      function showConfigPanel(name){configPanels.forEach(panel=>{panel.hidden=panel.dataset.configPanel!==name;});configNavButtons.forEach(button=>{const active=button.dataset.configTarget===name;button.setAttribute('aria-pressed',String(active));button.classList.toggle('btn-success',active&&button.dataset.configTarget!=='production');button.classList.toggle('btn-outline-success',!active&&button.dataset.configTarget!=='production');button.classList.toggle('btn-danger',active&&button.dataset.configTarget==='production');button.classList.toggle('btn-outline-danger',!active&&button.dataset.configTarget==='production');});}
      configNavButtons.forEach(button=>button.addEventListener('click',()=>showConfigPanel(button.dataset.configTarget)));
      showConfigPanel('general');
      const soundToggle=document.querySelector('#toggleSounds');
      // Met à jour le libellé et l’état visuel du réglage sonore.
      function renderSoundToggle(){const enabled=config.soundsEnabled!==false;soundToggle.textContent=enabled?'Sons activés':'Sons désactivés';soundToggle.classList.toggle('btn-success',enabled);soundToggle.classList.toggle('btn-outline-secondary',!enabled);soundToggle.setAttribute('aria-checked',String(enabled));}
      renderSoundToggle();
      // Relie le clic de l’utilisateur à l’action correspondante.
      soundToggle.addEventListener('click',()=>{config.soundsEnabled=config.soundsEnabled===false;localStorage.setItem(CONFIG_KEY,JSON.stringify(config));renderSoundToggle();const status=document.querySelector('#soundStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent=config.soundsEnabled?'Sons activés pour la caisse.':'Sons désactivés pour la caisse.';});
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#testSounds').addEventListener('click',()=>{const status=document.querySelector('#soundStatus');status.classList.remove('text-danger','text-success');if(config.soundsEnabled===false){status.classList.add('text-danger');status.textContent='Activez les sons avant de lancer le test.';return;}window.HelpStoreSound?.play('sale');status.classList.add('text-success');status.textContent='Signal de test lancé.';});
      const seller=config.seller&&typeof config.seller==='object'?config.seller:{};
      // Répète le traitement pour chaque élément parcouru.
      for(const [id,key] of [['sellerName','name'],['sellerNif','nif'],['sellerRccm','rccm'],['sellerAddress','address'],['sellerPhone','phone'],['sellerEmail','email']])document.getElementById(id).value=seller[key]||'';
      const ticket=config.ticket&&typeof config.ticket==='object'?config.ticket:{};
      document.querySelector('#receiptCompanyName').value=ticket.companyName||seller.name||'';
      document.querySelector('#receiptPaperWidth').value=ticket.paperWidth==='58'?'58':'80';
      document.querySelector('#receiptFooter').value=ticket.footer||'';
      document.querySelector('#receiptPreview').checked=ticket.previewBeforePrint===true;
      document.querySelector('#receiptAutoPrint').checked=ticket.previewBeforePrint!==true&&ticket.autoPrint!==false;
      document.querySelector('#receiptClientContacts').checked=ticket.showClientContacts!==false;
      const base=document.querySelector('#defaultCurrency'),baseCodeInput=document.querySelector('#baseCurrencyCode'),numberLocaleInput=document.querySelector('#numberLocale'),defaultTaxInput=document.querySelector('#defaultTaxRate'),discountInput=document.querySelector('#discountPercent'),currencyChoices=document.querySelector('#currencyChoices');
      const normalizeCode=value=>String(value||'').trim().toUpperCase();
      let baseCurrency=normalizeCode(config.baseCurrency||'');baseCodeInput.value=baseCurrency;
      const legacyCode=normalizeCode(config.secondaryCurrency||'USD');
      const currencyRates=Object.assign(config.baseCurrency?{[legacyCode]:Number(config.exchangeRate)>0?Number(config.exchangeRate):2300}:{},config.currencyRates||{});
      let enabledCurrencies=new Set(Array.isArray(config.currencies)?config.currencies:[]);
      numberLocaleInput.value=config.numberLocale||'fr-FR';
      defaultTaxInput.value=Number.isFinite(Number(config.defaultTaxRate))?config.defaultTaxRate:16;
      discountInput.value=Number.isFinite(Number(config.discountPercent))?config.discountPercent:10;
      function renderCurrencies(){
        const codes=Object.keys(currencyRates).filter(code=>/^[A-Z]{3}$/.test(code)&&code!==baseCurrency);
        currencyChoices.innerHTML=(baseCurrency?'<div class="col-sm-6"><label class="form-check border rounded-3 p-3 ps-5 h-100"><input class="form-check-input currency-enabled" type="checkbox" value="'+baseCurrency+'" checked disabled><span class="form-check-label"><strong>'+baseCurrency+'</strong><span class="d-block small text-secondary">Monnaie principale</span></span></label></div>':'<div class="col-12 small text-secondary">Saisissez d’abord la monnaie principale ci-dessus.</div>')+codes.map(code=>`<div class="col-sm-6"><div class="border rounded-3 p-3 h-100"><label class="form-check"><input class="form-check-input currency-enabled" type="checkbox" value="${code}" ${enabledCurrencies.has(code)?'checked':''}><span class="form-check-label fw-semibold">${code}</span></label><div class="input-group input-group-sm mt-2"><span class="input-group-text">1 ${code} =</span><input class="form-control currency-rate" data-code="${code}" type="number" min="0.000001" step="any" value="${Number(currencyRates[code])||''}" aria-label="Taux de change ${code}"><span class="input-group-text">${baseCurrency}</span><button class="btn btn-outline-danger remove-currency" data-code="${code}" type="button" aria-label="Supprimer ${code}">×</button></div></div></div>`).join('');
        document.querySelectorAll('[data-base-currency]').forEach(node=>node.textContent=baseCurrency);
        const selected=base.value||config.currency||baseCurrency;base.innerHTML=(baseCurrency?'<option value="'+baseCurrency+'">'+baseCurrency+'</option>':'<option value="">Choisir la monnaie principale</option>')+codes.filter(code=>enabledCurrencies.has(code)).map(code=>`<option value="${code}">${code}</option>`).join('');base.value=[...enabledCurrencies].includes(selected)?selected:(enabledCurrencies.has(baseCurrency)?baseCurrency:codes.find(code=>enabledCurrencies.has(code))||baseCurrency);
      }
      currencyChoices.addEventListener('change',event=>{if(event.target.matches('.currency-enabled')){event.target.checked?enabledCurrencies.add(event.target.value):enabledCurrencies.delete(event.target.value);renderCurrencies();}});
      currencyChoices.addEventListener('input',event=>{if(event.target.matches('.currency-rate'))currencyRates[event.target.dataset.code]=Number(event.target.value);});
      currencyChoices.addEventListener('click',event=>{const button=event.target.closest('.remove-currency');if(!button)return;const code=button.dataset.code;delete currencyRates[code];enabledCurrencies.delete(code);renderCurrencies();});
      document.querySelector('#addCurrency').addEventListener('click',()=>{const code=normalizeCode(document.querySelector('#newCurrencyCode').value),rate=Number(document.querySelector('#newCurrencyRate').value),status=document.querySelector('#currencyListStatus');if(!/^[A-Z]{3}$/.test(code)||code===baseCurrency||currencyRates[code]){status.className='small mt-2 text-danger';status.textContent='Saisissez un nouveau code ISO de 3 lettres.';return;}if(!Number.isFinite(rate)||rate<=0){document.querySelector('#newCurrencyRate').focus();return;}currencyRates[code]=rate;enabledCurrencies.add(code);document.querySelector('#newCurrencyCode').value='';document.querySelector('#newCurrencyRate').value='';status.className='small mt-2 text-success';status.textContent=code+' ajouté.';renderCurrencies();});
      baseCodeInput.addEventListener('input',()=>{const code=normalizeCode(baseCodeInput.value);if(!/^[A-Z]{3}$/.test(code)||code==='')return;enabledCurrencies.delete(baseCurrency);baseCurrency=code;enabledCurrencies.add(baseCurrency);delete currencyRates[baseCurrency];renderCurrencies();});
      base.value=config.currency||baseCurrency;renderCurrencies();
      // Lit une valeur enregistrée dans le navigateur.
      const users=JSON.parse(localStorage.getItem(USERS_KEY)||'[]');
      // Lit une valeur enregistrée dans le navigateur.
      const operator=JSON.parse(localStorage.getItem('helpstoreSession')||'{}');
      let editingUserIndex=null,editingRoleOverride=null,editingPrimaryPin=false;
      const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
      const baseCategories=['Épicerie','Maison','Papeterie','Autre'];
      // Lit une valeur enregistrée dans le navigateur.
      const storedProducts=JSON.parse(localStorage.getItem('helpstoreProducts')||'null');
      // Lit une valeur enregistrée dans le navigateur.
      let categories=JSON.parse(localStorage.getItem(CATEGORIES_KEY)||'null');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if(!Array.isArray(categories))categories=[...baseCategories];
      const usedCategories=Array.isArray(storedProducts)?storedProducts.map(p=>p.category):['Épicerie','Maison','Papeterie'];
      // Répète le traitement pour chaque élément parcouru.
      for(const value of usedCategories)if(value&&!categories.some(c=>c.toLowerCase()===String(value).toLowerCase()))categories.push(value);
      // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
      localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));
      // Affiche les catégories et associe chaque bouton à sa suppression.
      function renderCategories(){
        document.querySelector('#categoryCount').textContent=categories.length+' catégorie'+(categories.length>1?'s':'');
        document.querySelector('#categoryList').innerHTML=categories.map((name,index)=>`<span class="badge rounded-pill text-bg-success d-inline-flex align-items-center gap-2 px-3 py-2 fs-6">${escapeHtml(name)}<button class="btn-close btn-close-white" type="button" data-remove-category="${index}" aria-label="Supprimer la catégorie ${escapeHtml(name)}"></button></span>`).join('');
      }
      renderCategories();
      // Traite la soumission du formulaire et valide les informations saisies.
      document.querySelector('#categoryForm').addEventListener('submit',event=>{
        event.preventDefault();const input=document.querySelector('#newCategory'),name=input.value.trim(),status=document.querySelector('#categoryStatus');
        status.classList.remove('text-success');status.classList.add('text-danger');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!name){status.textContent='Saisissez un nom de catégorie.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(categories.some(value=>value.toLowerCase()===name.toLowerCase())){status.textContent='Cette catégorie existe déjà.';return;}
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        categories.push(name);localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));input.value='';status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Catégorie ajoutée.';renderCategories();
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#categoryList').addEventListener('click',event=>{
        const button=event.target.closest('[data-remove-category]');if(!button)return;const index=Number(button.dataset.removeCategory),name=categories[index];if(name===undefined)return;
        // Lit une valeur enregistrée dans le navigateur.
        const catalog=JSON.parse(localStorage.getItem('helpstoreProducts')||'null');
        const used=Array.isArray(catalog)?catalog.some(p=>String(p.category).toLowerCase()===name.toLowerCase()):['Épicerie','Maison','Papeterie'].some(c=>c.toLowerCase()===name.toLowerCase());
        const status=document.querySelector('#categoryStatus');status.classList.remove('text-success');status.classList.add('text-danger');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(used){status.textContent='Cette catégorie est utilisée par un produit. Reclassez-le dans la page Produits avant de la supprimer.';return;}
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        categories.splice(index,1);localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Catégorie supprimée.';renderCategories();
      });
      const exportChoices=[...document.querySelectorAll('.export-choice')];
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#selectAllExport').addEventListener('click',()=>exportChoices.forEach(choice=>choice.checked=true));
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#clearExport').addEventListener('click',()=>exportChoices.forEach(choice=>choice.checked=false));
      // Produit un CSV avec les seules catégories de données cochées, sans codes PIN.
      document.querySelector('#exportCsv').addEventListener('click',()=>{
        const selected=new Set(exportChoices.filter(choice=>choice.checked).map(choice=>choice.value));
        const rows=[];
        const add=(type,records)=>records.forEach(record=>rows.push({type,...record}));
        // Lit une valeur enregistrée dans le navigateur.
        const readArray=(key)=>{try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[];}catch{return [];}};
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('products'))add('Produits',readArray('helpstoreProducts'));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('services'))add('Services',readArray('helpstoreServices'));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('categories'))add('Catégories',readArray(CATEGORIES_KEY).map(name=>({nom:name})));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('expenses'))add('Dépenses',readArray('helpstoreExpenses'));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('sales'))add('Ventes',readArray('helpstoreSales'));
        // Lit une valeur enregistrée dans le navigateur.
        if(selected.has('stock')){let inventory={};try{const saved=JSON.parse(localStorage.getItem('helpstoreInventory')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))inventory=saved;}catch{}const names=new Map(readArray('helpstoreProducts').map(product=>[String(product.id),product.name]));add('Stock',Object.entries(inventory).map(([id,row])=>({produit:names.get(id)||id,quantite:row.quantity??'',seuilAlerte:row.lowStockAt??5,dateMiseAJour:row.updatedAt||''})));}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('users'))add('Utilisateurs',readArray(USERS_KEY).map(({username,role})=>({username,role})));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(selected.has('config'))add('Configuration',Object.entries(config).map(([cle,valeur])=>({cle,valeur:Array.isArray(valeur)?valeur.join(', '):valeur})));
        const status=document.querySelector('#exportStatus');status.classList.remove('text-danger','text-success');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!selected.size){status.classList.add('text-danger');status.textContent='Cochez au moins une catégorie de données.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!rows.length){status.classList.add('text-danger');status.textContent='Aucune donnée à exporter pour les catégories choisies.';return;}
        const columns=[...new Set(rows.flatMap(row=>Object.keys(row)))];
        const cell=value=>{let text=typeof value==='string'?value:JSON.stringify(value??'');if(/^[\s]*[=+@\-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
        const csv='\uFEFF'+[columns.map(cell).join(';'),...rows.map(row=>columns.map(column=>cell(row[column]??'')).join(';'))].join('\r\n');
        const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),link=document.createElement('a'),url=URL.createObjectURL(blob);
        link.href=url;link.download='helpstore-export-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
        status.classList.add('text-success');status.textContent=rows.length+' ligne'+(rows.length>1?'s':'')+' exportée'+(rows.length>1?'s':'')+' en CSV.';
      });
      // Présente les rôles et masque les actions interdites sur le compte principal.
      function renderUsers(){
        document.querySelector('#userCount').textContent=users.length+' compte'+(users.length>1?'s':'');
        document.querySelector('#usersList').innerHTML=users.map((u,i)=>`<tr><td class="fw-semibold">${escapeHtml(u.username)}${u.isPrimaryAdmin?'<span class="badge text-bg-success ms-2">Compte principal</span>':''}</td><td><span class="badge ${u.role==='Administrateur'?'text-bg-success':'text-bg-light'}">${escapeHtml(u.role)}</span></td><td class="text-end text-nowrap">${u.isPrimaryAdmin?`<button class="btn btn-sm btn-outline-primary" type="button" data-edit-user="${i}" aria-label="Modifier le PIN administrateur">Modifier le PIN</button>`:`<button class="btn btn-sm btn-outline-primary me-1" type="button" data-edit-user="${i}" aria-label="Modifier ${escapeHtml(u.username)}">Modifier</button>${u.role==='Administrateur'?'<span class="small text-secondary" title="Le compte administrateur est protégé">Protégé</span>':`<button class="btn btn-sm btn-outline-danger" type="button" data-delete-user="${i}" aria-label="Supprimer ${escapeHtml(u.username)}">Supprimer</button>`}`}</td></tr>`).join('');
      }
      // Réinitialise le formulaire avant une nouvelle création ou modification.
      function resetUserForm(){
        editingUserIndex=null;editingRoleOverride=null;editingPrimaryPin=false;document.querySelector('#userForm').reset();document.querySelector('#userNameField').classList.remove('d-none');document.querySelector('#userRoleField').classList.remove('d-none');document.querySelector('#oldPinField').classList.add('d-none');document.querySelector('#oldPin').required=false;document.querySelector('#newPin').required=true;document.querySelector('#newPin').placeholder='4 à 12 chiffres';document.querySelector('#pinHelp').textContent='Uniquement des chiffres.';document.querySelector('#saveUser').textContent='＋ Créer l’utilisateur';document.querySelector('#cancelUserEdit').classList.add('d-none');
      }
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#cancelUserEdit').addEventListener('click',resetUserForm);
      renderUsers();
      // Valide les devises et les nombres avant d’enregistrer les préférences générales.
      document.querySelector('#saveConfig').addEventListener('click',event=>{
        if(!/^(FC|[A-Z]{3})$/.test(normalizeCode(baseCodeInput.value))||normalizeCode(baseCodeInput.value)!==baseCurrency){baseCodeInput.focus();return;}
        try{new Intl.NumberFormat(numberLocaleInput.value.trim()||'fr-FR');}catch{numberLocaleInput.focus();return;}
        const defaultTaxRate=Number(defaultTaxInput.value);if(!Number.isFinite(defaultTaxRate)||defaultTaxRate<0||defaultTaxRate>100){defaultTaxInput.focus();return;}
        const oldBase=normalizeCode(config.baseCurrency||'');if(oldBase&&baseCurrency!==oldBase&&['helpstoreProducts','helpstoreServices','helpstoreSales','helpstoreExpenses'].some(key=>{try{return JSON.parse(localStorage.getItem(key)||'[]').length>0;}catch{return false;}})){baseCodeInput.focus();const status=document.querySelector('#configStatus');status.classList.remove('text-success');status.classList.add('text-danger');status.textContent='La monnaie principale ne peut être changée après la saisie de données. Exportez vos données et créez une boutique vide pour changer de base.';return;}
        const enabled=[...enabledCurrencies].filter(code=>code===baseCurrency||currencyRates[code]>0);
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!enabled.length){document.querySelector('#configStatus').classList.remove('text-success');document.querySelector('#configStatus').classList.add('text-danger');document.querySelector('#configStatus').textContent='Activez au moins une monnaie.';return;}
        const invalidRate=[...document.querySelectorAll('.currency-rate')].find(input=>!Number.isFinite(Number(input.value))||Number(input.value)<=0);if(invalidRate){invalidRate.focus();return;}const discountPercent=Number(discountInput.value);if(!Number.isFinite(discountPercent)||discountPercent<0||discountPercent>100){discountInput.focus();discountInput.reportValidity();return;}
        const selected=enabled.includes(base.value)?base.value:enabled[0];
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        const saved={...config,soundsEnabled:config.soundsEnabled!==false,baseCurrency,numberLocale:numberLocaleInput.value.trim()||'fr-FR',defaultTaxRate,exchangeRate:Number(currencyRates[selected!==baseCurrency?selected:(Object.keys(currencyRates)[0]||'USD')])||2300,secondaryCurrency:Object.keys(currencyRates).find(code=>enabled.includes(code))||'USD',currencyRates:{...currencyRates},currency:selected,currencies:enabled,discountPercent,seller:{name:document.querySelector('#sellerName').value.trim(),nif:document.querySelector('#sellerNif').value.trim(),rccm:document.querySelector('#sellerRccm').value.trim(),address:document.querySelector('#sellerAddress').value.trim(),phone:document.querySelector('#sellerPhone').value.trim(),email:document.querySelector('#sellerEmail').value.trim()},ticket:{companyName:document.querySelector('#receiptCompanyName').value.trim(),paperWidth:document.querySelector('#receiptPaperWidth').value,footer:document.querySelector('#receiptFooter').value.trim(),autoPrint:document.querySelector('#receiptAutoPrint').checked,previewBeforePrint:document.querySelector('#receiptPreview').checked,showClientContacts:document.querySelector('#receiptClientContacts').checked}};localStorage.setItem(CONFIG_KEY,JSON.stringify(saved));base.value=selected;Object.assign(config,saved);renderSoundToggle();
        const status=document.querySelector('#configStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Paramètres enregistrés.';
        animateFormPulse(event.currentTarget);
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#saveFiscalProfile').addEventListener('click',event=>{
        const saved={...config,seller:{name:document.querySelector('#sellerName').value.trim(),nif:document.querySelector('#sellerNif').value.trim(),rccm:document.querySelector('#sellerRccm').value.trim(),address:document.querySelector('#sellerAddress').value.trim(),phone:document.querySelector('#sellerPhone').value.trim(),email:document.querySelector('#sellerEmail').value.trim()},ticket:{companyName:document.querySelector('#receiptCompanyName').value.trim(),paperWidth:document.querySelector('#receiptPaperWidth').value,footer:document.querySelector('#receiptFooter').value.trim(),autoPrint:document.querySelector('#receiptAutoPrint').checked,previewBeforePrint:document.querySelector('#receiptPreview').checked,showClientContacts:document.querySelector('#receiptClientContacts').checked}};
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        localStorage.setItem(CONFIG_KEY,JSON.stringify(saved));Object.assign(config,saved);
        const status=document.querySelector('#fiscalProfileStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Identité fiscale et options du ticket enregistrées pour la boutique.';
        animateFormPulse(event.currentTarget);
      });
      // Traite la soumission du formulaire et valide les informations saisies.
      document.querySelector('#userForm').addEventListener('submit',async event=>{
        event.preventDefault();const name=document.querySelector('#newName').value.trim(),pin=document.querySelector('#newPin').value.trim(),oldPin=document.querySelector('#oldPin').value.trim(),role=document.querySelector('#newRole').value,status=document.querySelector('#userStatus');
        status.classList.remove('text-success');status.classList.add('text-danger');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(name.length<2){status.textContent='Saisissez un nom d’utilisateur valide.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(pin&&!/^\d{4,12}$/.test(pin)){status.textContent='Le code PIN doit contenir de 4 à 12 chiffres.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(editingPrimaryPin&&!pin){status.textContent='Saisissez le nouveau PIN administrateur.';document.querySelector('#newPin').focus();return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(editingPrimaryPin&&!/^\d{4,12}$/.test(oldPin)){status.textContent='Retapez l’ancien PIN administrateur.';document.querySelector('#oldPin').focus();return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(editingUserIndex===null){
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(!/^\d{4,12}$/.test(pin)){status.textContent='Le code PIN doit contenir de 4 à 12 chiffres.';return;}
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(users.some(u=>u.username.toLowerCase()===name.toLowerCase())){status.textContent='Ce nom d’utilisateur existe déjà.';return;}
          const saveButton=document.querySelector('#saveUser');saveButton.disabled=true;status.className='small text-secondary';status.textContent='Création du compte…';
          // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
          try{
            // Envoie une requête au serveur et récupère sa réponse.
            const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create',username:name,role,pin}),cache:'no-store'}),result=await response.json();
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if(!response.ok)throw new Error(result.error||'Création refusée.');
            users.push(result.user);renderUsers();saveButton.disabled=false;resetUserForm();status.className='small text-success';status.textContent='Utilisateur créé. Il peut se connecter avec le PIN choisi.';
          }catch(error){status.className='small text-danger';status.textContent=error.message||'Échec de la création.';saveButton.disabled=false;}
          // Renvoie le résultat au code qui a appelé cette fonction.
          return;
        }
        const previous=users[editingUserIndex];if(!previous){resetUserForm();return;}const selectedRole=editingRoleOverride||role;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(users.some((u,i)=>i!==editingUserIndex&&u.username.toLowerCase()===name.toLowerCase())){status.textContent='Ce nom d’utilisateur existe déjà.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(name.toLowerCase()!==previous.username.toLowerCase()&&!pin){status.textContent='Saisissez un nouveau PIN pour valider le changement de nom.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(previous.role==='Administrateur'&&selectedRole!=='Administrateur'&&!users.some((u,i)=>i!==editingUserIndex&&u.role==='Administrateur')){status.textContent='Conservez au moins un compte administrateur.';return;}
        const saveButton=document.querySelector('#saveUser');saveButton.disabled=true;
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try{
          // Envoie une requête au serveur et récupère sa réponse.
          const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update',username:previous.username,newUsername:name,role:selectedRole,...(pin?{pin}:{}),...(editingPrimaryPin?{currentPin:oldPin}:{})}),cache:'no-store'}),result=await response.json();
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(!response.ok)throw new Error(result.error||'Modification refusée.');
          status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Compte modifié.';
          // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
          if(previous.username===operator.username&&result.user)localStorage.setItem('helpstoreSession',JSON.stringify(result.user));
          setTimeout(()=>{location.href=previous.username===operator.username&&name!==previous.username?'/pulse-login-touch.html':previous.username===operator.username&&selectedRole==='Caissier'?'/pulse-pos.html':location.href;},500);
        }catch(error){status.textContent=error.message||'Échec de la modification.';saveButton.disabled=false;}
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#usersList').addEventListener('click',async event=>{
        const editButton=event.target.closest('[data-edit-user]');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(editButton){const index=Number(editButton.dataset.editUser),user=users[index];if(!user)return;editingUserIndex=index;editingPrimaryPin=user.isPrimaryAdmin===true;editingRoleOverride=user.role==='Administrateur'?'Administrateur':null;document.querySelector('#userRoleField').classList.toggle('d-none',editingRoleOverride==='Administrateur');document.querySelector('#userNameField').classList.toggle('d-none',editingPrimaryPin);document.querySelector('#oldPinField').classList.toggle('d-none',!editingPrimaryPin);document.querySelector('#oldPin').value='';document.querySelector('#oldPin').required=editingPrimaryPin;document.querySelector('#newName').value=user.username;document.querySelector('#newRole').value=user.role==='Administrateur'?'Responsable':user.role;document.querySelector('#newPin').value='';document.querySelector('#newPin').required=editingPrimaryPin;document.querySelector('#newPin').placeholder=editingPrimaryPin?'Nouveau code PIN':'Laisser vide pour conserver le PIN';document.querySelector('#pinHelp').textContent=editingPrimaryPin?'Le compte administrateur reste protégé contre la suppression.':'Facultatif : saisissez un nouveau PIN pour le remplacer.';document.querySelector('#saveUser').textContent=editingPrimaryPin?'Enregistrer le nouveau PIN':'Enregistrer les modifications';document.querySelector('#cancelUserEdit').classList.remove('d-none');document.querySelector('#userStatus').textContent='';document.querySelector(editingPrimaryPin?'#oldPin':'#newName').focus();return;}
        const deleteButton=event.target.closest('[data-delete-user]');if(!deleteButton)return;const index=Number(deleteButton.dataset.deleteUser),user=users[index];if(!user||user.role==='Administrateur')return;
        if(!confirm(`Voulez-vous vraiment supprimer le compte « ${user.username} » ? Cette action est irréversible.`))return;
        deleteButton.disabled=true;const status=document.querySelector('#userStatus');status.className='small text-secondary';status.textContent='Suppression du compte…';
        // Envoie une requête au serveur et récupère sa réponse.
        try{const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',username:user.username}),cache:'no-store'}),result=await response.json();if(!response.ok)throw new Error(result.error||'Suppression refusée.');status.className='small text-success';status.textContent='Compte supprimé.';setTimeout(()=>location.reload(),500);}catch(error){status.className='small text-danger';status.textContent=error.message||'Échec de la suppression.';deleteButton.disabled=false;}
      });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if(operator.role!=='Administrateur')document.querySelector('#userForm').classList.add('d-none');if(operator.role!=='Administrateur')document.querySelector('#backupSection').classList.add('d-none');if(operator.role!=='Administrateur')document.querySelector('#productionResetSection').classList.add('d-none');
      // Réagit aux données changées par une autre page ou un autre onglet.
      window.addEventListener('storage',event=>{
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(event.key===CONFIG_KEY){try{const next=JSON.parse(event.newValue||'{}');Object.assign(config,next);baseCurrency=normalizeCode(config.baseCurrency||'');const set=(id,value)=>{const input=document.getElementById(id);if(document.activeElement!==input)input.value=value;};set('baseCurrencyCode',baseCurrency);set('numberLocale',config.numberLocale||'fr-FR');set('defaultTaxRate',Number.isFinite(Number(config.defaultTaxRate))?config.defaultTaxRate:16);set('discountPercent',Number.isFinite(Number(config.discountPercent))?config.discountPercent:defaults.discountPercent);enabledCurrencies=new Set(config.currencies||defaults.currencies);Object.keys(currencyRates).forEach(code=>delete currencyRates[code]);Object.assign(currencyRates,config.currencyRates||{[config.secondaryCurrency||'USD']:Number(config.exchangeRate)||2300});renderCurrencies();const seller=config.seller||{};for(const [id,key] of [['sellerName','name'],['sellerNif','nif'],['sellerRccm','rccm'],['sellerAddress','address'],['sellerPhone','phone'],['sellerEmail','email']])set(id,seller[key]||'');const ticket=config.ticket||{};set('receiptCompanyName',ticket.companyName||seller.name||'');set('receiptPaperWidth',ticket.paperWidth==='58'?'58':'80');set('receiptFooter',ticket.footer||'');document.querySelector('#receiptPreview').checked=ticket.previewBeforePrint===true;document.querySelector('#receiptAutoPrint').checked=ticket.previewBeforePrint!==true&&ticket.autoPrint!==false;document.querySelector('#receiptClientContacts').checked=ticket.showClientContacts!==false;}catch{}}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(event.key===USERS_KEY){try{const value=JSON.parse(event.newValue||'[]');if(Array.isArray(value)){users.splice(0,users.length,...value.map(({username,role,isPrimaryAdmin})=>({username,role,isPrimaryAdmin:isPrimaryAdmin===true})));renderUsers();}}catch{}}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(event.key===CATEGORIES_KEY){try{const value=JSON.parse(event.newValue||'[]');if(Array.isArray(value)){categories=value;renderCategories();}}catch{}}
      });
      const backupStatus=document.querySelector('#backupStatus'),backupFile=document.querySelector('#backupFile'),restoreButton=document.querySelector('#restoreBackup');
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#resetTestData').addEventListener('click',async event=>{
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!confirm('La réinitialisation va effacer les produits, services, stocks, ventes, dépenses et catégories de toute la boutique. Une sauvegarde complète sera téléchargée au préalable. Les paramètres et les comptes utilisateurs seront conservés. Continuer ?'))return;
        const button=event.currentTarget,status=document.querySelector('#resetStatus');button.disabled=true;status.className='small mt-3 text-secondary';status.textContent='Sauvegarde et suppression des données de test…';
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try{
          await window.HelpStoreStorageReady;
          // Envoie une requête au serveur et récupère sa réponse.
          const backupResponse=await fetch('/api/backup',{cache:'no-store'});
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(!backupResponse.ok){let reason='';try{reason=(await backupResponse.json()).error||'';}catch{}throw new Error((reason?'Sauvegarde impossible : '+reason:'La sauvegarde préalable a échoué.')+' Les données n’ont pas été effacées.');}
          const backupBlob=await backupResponse.blob(),backupUrl=URL.createObjectURL(backupBlob),backupLink=document.createElement('a');
          backupLink.href=backupUrl;backupLink.download=backupResponse.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1]||'helpstore-backup-avant-production.json';backupLink.click();setTimeout(()=>URL.revokeObjectURL(backupUrl),1000);
          // Envoie une requête au serveur et récupère sa réponse.
          const response=await fetch('/api/data/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store'}),result=await response.json();
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(!response.ok)throw new Error(result.error||'Réinitialisation refusée.');
          // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
          for(const [key,value] of Object.entries({helpstoreProducts:'[]',helpstoreServices:'[]',helpstoreInventory:'{}',helpstoreSales:'[]',helpstoreExpenses:'[]',helpstoreCategories:'[]'}))localStorage.setItem(key,value);
          const synchronized=await window.HelpStoreFlush?.(20000);
          status.className='small mt-3 '+(synchronized===false?'text-warning':'text-success');
          status.textContent=synchronized===false?'Données supprimées du serveur. Synchronisation locale en attente ; gardez cette page ouverte et réessayez.':'Données de test effacées. La sauvegarde complète a été téléchargée et est conservée sur le serveur. La boutique est prête pour ses vraies données.';
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if(synchronized!==false)setTimeout(()=>location.href='pulse-pos.html',1200);
        }catch(error){status.className='small mt-3 text-danger';status.textContent=error.message||'Échec de la réinitialisation. Aucune donnée n’a été supprimée si la sauvegarde n’a pas abouti.';button.disabled=false;}
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#downloadBackup').addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;backupStatus.className='small mt-2 text-secondary';backupStatus.textContent='Création de la sauvegarde…';try{const response=await fetch('/api/backup',{cache:'no-store'});if(!response.ok)throw new Error((await response.json()).error||'Téléchargement refusé.');const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1]||'helpstore-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);backupStatus.className='small mt-2 text-success';backupStatus.textContent='Sauvegarde téléchargée.';}catch(error){backupStatus.className='small mt-2 text-danger';backupStatus.textContent=error.message||'Échec de la sauvegarde.';}finally{button.disabled=false;}});
      // Recalcule l’affichage quand la valeur du sélecteur change.
      backupFile.addEventListener('change',()=>{restoreButton.disabled=!backupFile.files?.length;});
      // Relie le clic de l’utilisateur à l’action correspondante.
      restoreButton.addEventListener('click',async()=>{const file=backupFile.files?.[0];if(!file)return;if(!confirm('Cette restauration remplacera les ventes, produits, dépenses et paramètres de la boutique. Continuer ?'))return;restoreButton.disabled=true;backupStatus.className='small mt-2 text-secondary';backupStatus.textContent='Vérification et restauration…';try{const response=await fetch('/api/backup/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:file,cache:'no-store'}),result=await response.json();if(!response.ok)throw new Error(result.error||'Restauration refusée.');backupStatus.className='small mt-2 text-success';backupStatus.textContent='Restauration terminée. Reconnexion requise…';setTimeout(()=>location.href='/pulse-login-touch.html',900);}catch(error){backupStatus.className='small mt-2 text-danger';backupStatus.textContent=error.message||'Échec de la restauration.';restoreButton.disabled=false;}});
    })();
