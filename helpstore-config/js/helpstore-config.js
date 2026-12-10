    (() => {
      const CONFIG_KEY='helpstoreConfig', USERS_KEY='helpstoreUsers', CATEGORIES_KEY='helpstoreCategories';
      const defaults={exchangeRate:2300,currency:'FC',currencies:['FC','USD'],discountPercent:10};
      const config=Object.assign({},defaults,JSON.parse(localStorage.getItem(CONFIG_KEY)||'{}'));
      // Affiche une seule rubrique et synchronise l’état accessible des boutons.
      const configNavButtons=[...document.querySelectorAll('[data-config-target]')],configPanels=[...document.querySelectorAll('[data-config-panel]')];
      function showConfigPanel(name){configPanels.forEach(panel=>{panel.hidden=panel.dataset.configPanel!==name;});configNavButtons.forEach(button=>{const active=button.dataset.configTarget===name;button.setAttribute('aria-pressed',String(active));button.classList.toggle('btn-success',active&&button.dataset.configTarget!=='production');button.classList.toggle('btn-outline-success',!active&&button.dataset.configTarget!=='production');button.classList.toggle('btn-danger',active&&button.dataset.configTarget==='production');button.classList.toggle('btn-outline-danger',!active&&button.dataset.configTarget==='production');});}
      configNavButtons.forEach(button=>button.addEventListener('click',()=>showConfigPanel(button.dataset.configTarget)));
      showConfigPanel('general');
      const soundToggle=document.querySelector('#toggleSounds');
      function renderSoundToggle(){const enabled=config.soundsEnabled!==false;soundToggle.textContent=enabled?'Sons activés':'Sons désactivés';soundToggle.classList.toggle('btn-success',enabled);soundToggle.classList.toggle('btn-outline-secondary',!enabled);soundToggle.setAttribute('aria-checked',String(enabled));}
      renderSoundToggle();
      soundToggle.addEventListener('click',()=>{config.soundsEnabled=config.soundsEnabled===false;localStorage.setItem(CONFIG_KEY,JSON.stringify(config));renderSoundToggle();const status=document.querySelector('#soundStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent=config.soundsEnabled?'Sons activés pour la caisse.':'Sons désactivés pour la caisse.';});
      document.querySelector('#testSounds').addEventListener('click',()=>{const status=document.querySelector('#soundStatus');status.classList.remove('text-danger','text-success');if(config.soundsEnabled===false){status.classList.add('text-danger');status.textContent='Activez les sons avant de lancer le test.';return;}window.HelpStoreSound?.play('sale');status.classList.add('text-success');status.textContent='Signal de test lancé.';});
      const seller=config.seller&&typeof config.seller==='object'?config.seller:{};
      for(const [id,key] of [['sellerName','name'],['sellerNif','nif'],['sellerRccm','rccm'],['sellerAddress','address'],['sellerPhone','phone'],['sellerEmail','email']])document.getElementById(id).value=seller[key]||'';
      const ticket=config.ticket&&typeof config.ticket==='object'?config.ticket:{};
      document.querySelector('#receiptCompanyName').value=ticket.companyName||seller.name||'';
      document.querySelector('#receiptPaperWidth').value=ticket.paperWidth==='58'?'58':'80';
      document.querySelector('#receiptFooter').value=ticket.footer||'';
      document.querySelector('#receiptPreview').checked=ticket.previewBeforePrint===true;
      document.querySelector('#receiptAutoPrint').checked=ticket.previewBeforePrint!==true&&ticket.autoPrint!==false;
      document.querySelector('#receiptClientContacts').checked=ticket.showClientContacts!==false;
      const rate=document.querySelector('#exchangeRate'),base=document.querySelector('#defaultCurrency'),fc=document.querySelector('#currencyFC'),usd=document.querySelector('#currencyUSD'),discountInput=document.querySelector('#discountPercent');
      rate.value=config.exchangeRate;base.value=config.currency;discountInput.value=Number.isFinite(Number(config.discountPercent))?config.discountPercent:10;fc.checked=config.currencies.includes('FC');usd.checked=config.currencies.includes('USD');
      function preview(){const value=Math.max(1,Number(rate.value)||2300);document.querySelector('#ratePreview').textContent='1 $ = '+value.toLocaleString('fr-FR')+' FC';}
      rate.addEventListener('input',preview);preview();
      const users=JSON.parse(localStorage.getItem(USERS_KEY)||'[]');
      const operator=JSON.parse(localStorage.getItem('helpstoreSession')||'{}');
      let editingUserIndex=null,editingRoleOverride=null,editingPrimaryPin=false;
      const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
      const baseCategories=['Épicerie','Maison','Papeterie','Autre'];
      const storedProducts=JSON.parse(localStorage.getItem('helpstoreProducts')||'null');
      let categories=JSON.parse(localStorage.getItem(CATEGORIES_KEY)||'null');
      if(!Array.isArray(categories))categories=[...baseCategories];
      const usedCategories=Array.isArray(storedProducts)?storedProducts.map(p=>p.category):['Épicerie','Maison','Papeterie'];
      for(const value of usedCategories)if(value&&!categories.some(c=>c.toLowerCase()===String(value).toLowerCase()))categories.push(value);
      localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));
      function renderCategories(){
        document.querySelector('#categoryCount').textContent=categories.length+' catégorie'+(categories.length>1?'s':'');
        document.querySelector('#categoryList').innerHTML=categories.map((name,index)=>`<span class="badge rounded-pill text-bg-success d-inline-flex align-items-center gap-2 px-3 py-2 fs-6">${escapeHtml(name)}<button class="btn-close btn-close-white" type="button" data-remove-category="${index}" aria-label="Supprimer la catégorie ${escapeHtml(name)}"></button></span>`).join('');
      }
      renderCategories();
      document.querySelector('#categoryForm').addEventListener('submit',event=>{
        event.preventDefault();const input=document.querySelector('#newCategory'),name=input.value.trim(),status=document.querySelector('#categoryStatus');
        status.classList.remove('text-success');status.classList.add('text-danger');
        if(!name){status.textContent='Saisissez un nom de catégorie.';return;}
        if(categories.some(value=>value.toLowerCase()===name.toLowerCase())){status.textContent='Cette catégorie existe déjà.';return;}
        categories.push(name);localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));input.value='';status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Catégorie ajoutée.';renderCategories();
      });
      document.querySelector('#categoryList').addEventListener('click',event=>{
        const button=event.target.closest('[data-remove-category]');if(!button)return;const index=Number(button.dataset.removeCategory),name=categories[index];if(name===undefined)return;
        const catalog=JSON.parse(localStorage.getItem('helpstoreProducts')||'null');
        const used=Array.isArray(catalog)?catalog.some(p=>String(p.category).toLowerCase()===name.toLowerCase()):['Épicerie','Maison','Papeterie'].some(c=>c.toLowerCase()===name.toLowerCase());
        const status=document.querySelector('#categoryStatus');status.classList.remove('text-success');status.classList.add('text-danger');
        if(used){status.textContent='Cette catégorie est utilisée par un produit. Reclassez-le dans la page Produits avant de la supprimer.';return;}
        categories.splice(index,1);localStorage.setItem(CATEGORIES_KEY,JSON.stringify(categories));status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Catégorie supprimée.';renderCategories();
      });
      const exportChoices=[...document.querySelectorAll('.export-choice')];
      document.querySelector('#selectAllExport').addEventListener('click',()=>exportChoices.forEach(choice=>choice.checked=true));
      document.querySelector('#clearExport').addEventListener('click',()=>exportChoices.forEach(choice=>choice.checked=false));
      document.querySelector('#exportCsv').addEventListener('click',()=>{
        const selected=new Set(exportChoices.filter(choice=>choice.checked).map(choice=>choice.value));
        const rows=[];
        const add=(type,records)=>records.forEach(record=>rows.push({type,...record}));
        const readArray=(key)=>{try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[];}catch{return [];}};
        if(selected.has('products'))add('Produits',readArray('helpstoreProducts'));
        if(selected.has('services'))add('Services',readArray('helpstoreServices'));
        if(selected.has('categories'))add('Catégories',readArray(CATEGORIES_KEY).map(name=>({nom:name})));
        if(selected.has('expenses'))add('Dépenses',readArray('helpstoreExpenses'));
        if(selected.has('sales'))add('Ventes',readArray('helpstoreSales'));
        if(selected.has('stock')){let inventory={};try{const saved=JSON.parse(localStorage.getItem('helpstoreInventory')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))inventory=saved;}catch{}const names=new Map(readArray('helpstoreProducts').map(product=>[String(product.id),product.name]));add('Stock',Object.entries(inventory).map(([id,row])=>({produit:names.get(id)||id,quantite:row.quantity??'',seuilAlerte:row.lowStockAt??5,dateMiseAJour:row.updatedAt||''})));}
        if(selected.has('users'))add('Utilisateurs',readArray(USERS_KEY).map(({username,role})=>({username,role})));
        if(selected.has('config'))add('Configuration',Object.entries(config).map(([cle,valeur])=>({cle,valeur:Array.isArray(valeur)?valeur.join(', '):valeur})));
        const status=document.querySelector('#exportStatus');status.classList.remove('text-danger','text-success');
        if(!selected.size){status.classList.add('text-danger');status.textContent='Cochez au moins une catégorie de données.';return;}
        if(!rows.length){status.classList.add('text-danger');status.textContent='Aucune donnée à exporter pour les catégories choisies.';return;}
        const columns=[...new Set(rows.flatMap(row=>Object.keys(row)))];
        const cell=value=>{let text=typeof value==='string'?value:JSON.stringify(value??'');if(/^[\s]*[=+@\-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
        const csv='\uFEFF'+[columns.map(cell).join(';'),...rows.map(row=>columns.map(column=>cell(row[column]??'')).join(';'))].join('\r\n');
        const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),link=document.createElement('a'),url=URL.createObjectURL(blob);
        link.href=url;link.download='helpstore-export-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
        status.classList.add('text-success');status.textContent=rows.length+' ligne'+(rows.length>1?'s':'')+' exportée'+(rows.length>1?'s':'')+' en CSV.';
      });
      function renderUsers(){
        document.querySelector('#userCount').textContent=users.length+' compte'+(users.length>1?'s':'');
        document.querySelector('#usersList').innerHTML=users.map((u,i)=>`<tr><td class="fw-semibold">${escapeHtml(u.username)}${u.isPrimaryAdmin?'<span class="badge text-bg-success ms-2">Compte principal</span>':''}</td><td><span class="badge ${u.role==='Administrateur'?'text-bg-success':'text-bg-light'}">${escapeHtml(u.role)}</span></td><td class="text-end text-nowrap">${u.isPrimaryAdmin?`<button class="btn btn-sm btn-outline-primary" type="button" data-edit-user="${i}" aria-label="Modifier le PIN administrateur">Modifier le PIN</button>`:`<button class="btn btn-sm btn-outline-primary me-1" type="button" data-edit-user="${i}" aria-label="Modifier ${escapeHtml(u.username)}">Modifier</button>${u.role==='Administrateur'?'<span class="small text-secondary" title="Le compte administrateur est protégé">Protégé</span>':`<button class="btn btn-sm btn-outline-danger" type="button" data-delete-user="${i}" aria-label="Supprimer ${escapeHtml(u.username)}">Supprimer</button>`}`}</td></tr>`).join('');
      }
      function resetUserForm(){
        editingUserIndex=null;editingRoleOverride=null;editingPrimaryPin=false;document.querySelector('#userForm').reset();document.querySelector('#userNameField').classList.remove('d-none');document.querySelector('#userRoleField').classList.remove('d-none');document.querySelector('#oldPinField').classList.add('d-none');document.querySelector('#oldPin').required=false;document.querySelector('#newPin').required=true;document.querySelector('#newPin').placeholder='4 à 12 chiffres';document.querySelector('#pinHelp').textContent='Uniquement des chiffres.';document.querySelector('#saveUser').textContent='＋ Créer l’utilisateur';document.querySelector('#cancelUserEdit').classList.add('d-none');
      }
      document.querySelector('#cancelUserEdit').addEventListener('click',resetUserForm);
      renderUsers();
      document.querySelector('#saveConfig').addEventListener('click',event=>{
        const enabled=[];if(fc.checked)enabled.push('FC');if(usd.checked)enabled.push('USD');
        if(!enabled.length){document.querySelector('#configStatus').classList.remove('text-success');document.querySelector('#configStatus').classList.add('text-danger');document.querySelector('#configStatus').textContent='Activez au moins une monnaie.';return;}
        const value=Number(rate.value);if(!Number.isFinite(value)||value<=0){rate.focus();return;}const discountPercent=Number(discountInput.value);if(!Number.isFinite(discountPercent)||discountPercent<0||discountPercent>100){discountInput.focus();discountInput.reportValidity();return;}
        const selected=enabled.includes(base.value)?base.value:enabled[0];
        const saved={...config,soundsEnabled:config.soundsEnabled!==false,exchangeRate:value,currency:selected,currencies:enabled,discountPercent,seller:{name:document.querySelector('#sellerName').value.trim(),nif:document.querySelector('#sellerNif').value.trim(),rccm:document.querySelector('#sellerRccm').value.trim(),address:document.querySelector('#sellerAddress').value.trim(),phone:document.querySelector('#sellerPhone').value.trim(),email:document.querySelector('#sellerEmail').value.trim()},ticket:{companyName:document.querySelector('#receiptCompanyName').value.trim(),paperWidth:document.querySelector('#receiptPaperWidth').value,footer:document.querySelector('#receiptFooter').value.trim(),autoPrint:document.querySelector('#receiptAutoPrint').checked,previewBeforePrint:document.querySelector('#receiptPreview').checked,showClientContacts:document.querySelector('#receiptClientContacts').checked}};localStorage.setItem(CONFIG_KEY,JSON.stringify(saved));base.value=selected;Object.assign(config,saved);renderSoundToggle();
        const status=document.querySelector('#configStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Paramètres enregistrés.';
        animateFormPulse(event.currentTarget);
      });
      document.querySelector('#saveFiscalProfile').addEventListener('click',event=>{
        const saved={...config,seller:{name:document.querySelector('#sellerName').value.trim(),nif:document.querySelector('#sellerNif').value.trim(),rccm:document.querySelector('#sellerRccm').value.trim(),address:document.querySelector('#sellerAddress').value.trim(),phone:document.querySelector('#sellerPhone').value.trim(),email:document.querySelector('#sellerEmail').value.trim()},ticket:{companyName:document.querySelector('#receiptCompanyName').value.trim(),paperWidth:document.querySelector('#receiptPaperWidth').value,footer:document.querySelector('#receiptFooter').value.trim(),autoPrint:document.querySelector('#receiptAutoPrint').checked,previewBeforePrint:document.querySelector('#receiptPreview').checked,showClientContacts:document.querySelector('#receiptClientContacts').checked}};
        localStorage.setItem(CONFIG_KEY,JSON.stringify(saved));Object.assign(config,saved);
        const status=document.querySelector('#fiscalProfileStatus');status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Identité fiscale et options du ticket enregistrées pour la boutique.';
        animateFormPulse(event.currentTarget);
      });
      document.querySelector('#userForm').addEventListener('submit',async event=>{
        event.preventDefault();const name=document.querySelector('#newName').value.trim(),pin=document.querySelector('#newPin').value.trim(),oldPin=document.querySelector('#oldPin').value.trim(),role=document.querySelector('#newRole').value,status=document.querySelector('#userStatus');
        status.classList.remove('text-success');status.classList.add('text-danger');
        if(name.length<2){status.textContent='Saisissez un nom d’utilisateur valide.';return;}
        if(pin&&!/^\d{4,12}$/.test(pin)){status.textContent='Le code PIN doit contenir de 4 à 12 chiffres.';return;}
        if(editingPrimaryPin&&!pin){status.textContent='Saisissez le nouveau PIN administrateur.';document.querySelector('#newPin').focus();return;}
        if(editingPrimaryPin&&!/^\d{4,12}$/.test(oldPin)){status.textContent='Retapez l’ancien PIN administrateur.';document.querySelector('#oldPin').focus();return;}
        if(editingUserIndex===null){
          if(!/^\d{4,12}$/.test(pin)){status.textContent='Le code PIN doit contenir de 4 à 12 chiffres.';return;}
          if(users.some(u=>u.username.toLowerCase()===name.toLowerCase())){status.textContent='Ce nom d’utilisateur existe déjà.';return;}
          const saveButton=document.querySelector('#saveUser');saveButton.disabled=true;status.className='small text-secondary';status.textContent='Création du compte…';
          try{
            const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create',username:name,role,pin}),cache:'no-store'}),result=await response.json();
            if(!response.ok)throw new Error(result.error||'Création refusée.');
            users.push(result.user);renderUsers();saveButton.disabled=false;resetUserForm();status.className='small text-success';status.textContent='Utilisateur créé. Il peut se connecter avec le PIN choisi.';
          }catch(error){status.className='small text-danger';status.textContent=error.message||'Échec de la création.';saveButton.disabled=false;}
          return;
        }
        const previous=users[editingUserIndex];if(!previous){resetUserForm();return;}const selectedRole=editingRoleOverride||role;
        if(users.some((u,i)=>i!==editingUserIndex&&u.username.toLowerCase()===name.toLowerCase())){status.textContent='Ce nom d’utilisateur existe déjà.';return;}
        if(name.toLowerCase()!==previous.username.toLowerCase()&&!pin){status.textContent='Saisissez un nouveau PIN pour valider le changement de nom.';return;}
        if(previous.role==='Administrateur'&&selectedRole!=='Administrateur'&&!users.some((u,i)=>i!==editingUserIndex&&u.role==='Administrateur')){status.textContent='Conservez au moins un compte administrateur.';return;}
        const saveButton=document.querySelector('#saveUser');saveButton.disabled=true;
        try{
          const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update',username:previous.username,newUsername:name,role:selectedRole,...(pin?{pin}:{}),...(editingPrimaryPin?{currentPin:oldPin}:{})}),cache:'no-store'}),result=await response.json();
          if(!response.ok)throw new Error(result.error||'Modification refusée.');
          status.classList.remove('text-danger');status.classList.add('text-success');status.textContent='Compte modifié.';
          if(previous.username===operator.username&&result.user)localStorage.setItem('helpstoreSession',JSON.stringify(result.user));
          setTimeout(()=>{location.href=previous.username===operator.username&&name!==previous.username?'/pulse-login-touch.html':previous.username===operator.username&&selectedRole==='Caissier'?'/pulse-pos.html':location.href;},500);
        }catch(error){status.textContent=error.message||'Échec de la modification.';saveButton.disabled=false;}
      });
      document.querySelector('#usersList').addEventListener('click',async event=>{
        const editButton=event.target.closest('[data-edit-user]');
        if(editButton){const index=Number(editButton.dataset.editUser),user=users[index];if(!user)return;editingUserIndex=index;editingPrimaryPin=user.isPrimaryAdmin===true;editingRoleOverride=user.role==='Administrateur'?'Administrateur':null;document.querySelector('#userRoleField').classList.toggle('d-none',editingRoleOverride==='Administrateur');document.querySelector('#userNameField').classList.toggle('d-none',editingPrimaryPin);document.querySelector('#oldPinField').classList.toggle('d-none',!editingPrimaryPin);document.querySelector('#oldPin').value='';document.querySelector('#oldPin').required=editingPrimaryPin;document.querySelector('#newName').value=user.username;document.querySelector('#newRole').value=user.role==='Administrateur'?'Responsable':user.role;document.querySelector('#newPin').value='';document.querySelector('#newPin').required=editingPrimaryPin;document.querySelector('#newPin').placeholder=editingPrimaryPin?'Nouveau code PIN':'Laisser vide pour conserver le PIN';document.querySelector('#pinHelp').textContent=editingPrimaryPin?'Le compte administrateur reste protégé contre la suppression.':'Facultatif : saisissez un nouveau PIN pour le remplacer.';document.querySelector('#saveUser').textContent=editingPrimaryPin?'Enregistrer le nouveau PIN':'Enregistrer les modifications';document.querySelector('#cancelUserEdit').classList.remove('d-none');document.querySelector('#userStatus').textContent='';document.querySelector(editingPrimaryPin?'#oldPin':'#newName').focus();return;}
        const deleteButton=event.target.closest('[data-delete-user]');if(!deleteButton)return;const index=Number(deleteButton.dataset.deleteUser),user=users[index];if(!user||user.role==='Administrateur')return;
        if(!confirm(`Voulez-vous vraiment supprimer le compte « ${user.username} » ? Cette action est irréversible.`))return;
        deleteButton.disabled=true;const status=document.querySelector('#userStatus');status.className='small text-secondary';status.textContent='Suppression du compte…';
        try{const response=await fetch('/api/user/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',username:user.username}),cache:'no-store'}),result=await response.json();if(!response.ok)throw new Error(result.error||'Suppression refusée.');status.className='small text-success';status.textContent='Compte supprimé.';setTimeout(()=>location.reload(),500);}catch(error){status.className='small text-danger';status.textContent=error.message||'Échec de la suppression.';deleteButton.disabled=false;}
      });
      if(operator.role!=='Administrateur')document.querySelector('#userForm').classList.add('d-none');if(operator.role!=='Administrateur')document.querySelector('#backupSection').classList.add('d-none');if(operator.role!=='Administrateur')document.querySelector('#productionResetSection').classList.add('d-none');
      window.addEventListener('storage',event=>{
        if(event.key===CONFIG_KEY){try{const next=JSON.parse(event.newValue||'{}');Object.assign(config,next);const set=(id,value)=>{const input=document.getElementById(id);if(document.activeElement!==input)input.value=value;};set('exchangeRate',config.exchangeRate||defaults.exchangeRate);set('defaultCurrency',config.currency||defaults.currency);set('discountPercent',Number.isFinite(Number(config.discountPercent))?config.discountPercent:defaults.discountPercent);document.querySelector('#currencyFC').checked=(config.currencies||defaults.currencies).includes('FC');document.querySelector('#currencyUSD').checked=(config.currencies||defaults.currencies).includes('USD');const seller=config.seller||{};for(const [id,key] of [['sellerName','name'],['sellerNif','nif'],['sellerRccm','rccm'],['sellerAddress','address'],['sellerPhone','phone'],['sellerEmail','email']])set(id,seller[key]||'');const ticket=config.ticket||{};set('receiptCompanyName',ticket.companyName||seller.name||'');set('receiptPaperWidth',ticket.paperWidth==='58'?'58':'80');set('receiptFooter',ticket.footer||'');document.querySelector('#receiptPreview').checked=ticket.previewBeforePrint===true;document.querySelector('#receiptAutoPrint').checked=ticket.previewBeforePrint!==true&&ticket.autoPrint!==false;document.querySelector('#receiptClientContacts').checked=ticket.showClientContacts!==false;preview();}catch{}}
        if(event.key===USERS_KEY){try{const value=JSON.parse(event.newValue||'[]');if(Array.isArray(value)){users.splice(0,users.length,...value.map(({username,role,isPrimaryAdmin})=>({username,role,isPrimaryAdmin:isPrimaryAdmin===true})));renderUsers();}}catch{}}
        if(event.key===CATEGORIES_KEY){try{const value=JSON.parse(event.newValue||'[]');if(Array.isArray(value)){categories=value;renderCategories();}}catch{}}
      });
      const backupStatus=document.querySelector('#backupStatus'),backupFile=document.querySelector('#backupFile'),restoreButton=document.querySelector('#restoreBackup');
      document.querySelector('#resetTestData').addEventListener('click',async event=>{
        if(!confirm('La réinitialisation va effacer les produits, services, stocks, ventes, dépenses et catégories de toute la boutique. Une sauvegarde complète sera téléchargée au préalable. Les paramètres et les comptes utilisateurs seront conservés. Continuer ?'))return;
        const button=event.currentTarget,status=document.querySelector('#resetStatus');button.disabled=true;status.className='small mt-3 text-secondary';status.textContent='Sauvegarde et suppression des données de test…';
        try{
          await window.HelpStoreStorageReady;
          const backupResponse=await fetch('/api/backup',{cache:'no-store'});
          if(!backupResponse.ok)throw new Error('La sauvegarde préalable a échoué. Les données n’ont pas été effacées.');
          const backupBlob=await backupResponse.blob(),backupUrl=URL.createObjectURL(backupBlob),backupLink=document.createElement('a');
          backupLink.href=backupUrl;backupLink.download=backupResponse.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1]||'helpstore-backup-avant-production.json';backupLink.click();setTimeout(()=>URL.revokeObjectURL(backupUrl),1000);
          const response=await fetch('/api/data/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store'}),result=await response.json();
          if(!response.ok)throw new Error(result.error||'Réinitialisation refusée.');
          for(const [key,value] of Object.entries({helpstoreProducts:'[]',helpstoreServices:'[]',helpstoreInventory:'{}',helpstoreSales:'[]',helpstoreExpenses:'[]',helpstoreCategories:'[]'}))localStorage.setItem(key,value);
          const synchronized=await window.HelpStoreFlush?.(20000);
          status.className='small mt-3 '+(synchronized===false?'text-warning':'text-success');
          status.textContent=synchronized===false?'Données supprimées du serveur. Synchronisation locale en attente ; gardez cette page ouverte et réessayez.':'Données de test effacées. La sauvegarde complète a été téléchargée et est conservée sur le serveur. La boutique est prête pour ses vraies données.';
          if(synchronized!==false)setTimeout(()=>location.href='pulse-pos.html',1200);
        }catch(error){status.className='small mt-3 text-danger';status.textContent=error.message||'Échec de la réinitialisation. Aucune donnée n’a été supprimée si la sauvegarde n’a pas abouti.';button.disabled=false;}
      });
      document.querySelector('#downloadBackup').addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;backupStatus.className='small mt-2 text-secondary';backupStatus.textContent='Création de la sauvegarde…';try{const response=await fetch('/api/backup',{cache:'no-store'});if(!response.ok)throw new Error((await response.json()).error||'Téléchargement refusé.');const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1]||'helpstore-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);backupStatus.className='small mt-2 text-success';backupStatus.textContent='Sauvegarde téléchargée.';}catch(error){backupStatus.className='small mt-2 text-danger';backupStatus.textContent=error.message||'Échec de la sauvegarde.';}finally{button.disabled=false;}});
      backupFile.addEventListener('change',()=>{restoreButton.disabled=!backupFile.files?.length;});
      restoreButton.addEventListener('click',async()=>{const file=backupFile.files?.[0];if(!file)return;if(!confirm('Cette restauration remplacera les ventes, produits, dépenses et paramètres de la boutique. Continuer ?'))return;restoreButton.disabled=true;backupStatus.className='small mt-2 text-secondary';backupStatus.textContent='Vérification et restauration…';try{const response=await fetch('/api/backup/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:file,cache:'no-store'}),result=await response.json();if(!response.ok)throw new Error(result.error||'Restauration refusée.');backupStatus.className='small mt-2 text-success';backupStatus.textContent='Restauration terminée. Reconnexion requise…';setTimeout(()=>location.href='/pulse-login-touch.html',900);}catch(error){backupStatus.className='small mt-2 text-danger';backupStatus.textContent=error.message||'Échec de la restauration.';restoreButton.disabled=false;}});
    })();
  
