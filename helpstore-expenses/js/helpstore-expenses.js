// Rôle du fichier : Logique de Saisie et suivi des dépenses : données, événements et mise à jour de l’interface.
    (()=>{
      const KEY='helpstoreExpenses';
      // Lit une valeur enregistrée dans le navigateur.
      let config=JSON.parse(localStorage.getItem('helpstoreConfig')||'{}');
      let baseCurrency=config.baseCurrency||'FC',exchangeRate=Number(config.exchangeRate)>0?Number(config.exchangeRate):2300;
      const rateFor=code=>code===baseCurrency?1:(Number(config.currencyRates?.[code])||(Number(config.exchangeRate)||2300));document.querySelector('#rateLabel').textContent='Taux par devise configuré dans les paramètres.';
      // Lit une valeur enregistrée dans le navigateur.
      let expenses=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(expenses))expenses=[];
      const byId=id=>document.getElementById(id),description=byId('description'),amount=byId('amount'),currency=byId('currency'),date=byId('expenseDate'),category=byId('expenseCategory'),method=byId('paymentMethod'),notes=byId('notes'),form=byId('expenseForm'),status=byId('formStatus');
      const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
      let enabledCurrencies=Array.isArray(config.currencies)&&config.currencies.length?config.currencies:[baseCurrency,'USD'];currency.innerHTML=enabledCurrencies.map(code=>`<option value="${esc(code)}">${esc(code)}</option>`).join('');document.querySelector('#totalBaseLabel').textContent='TOTAL EN '+baseCurrency;document.querySelector('#totalSecondaryLabel').textContent='TOTAL EN '+(config.currency||baseCurrency);
      const fractionDigits=code=>{if(code==='FC')return 0;try{return new Intl.NumberFormat('en',{style:'currency',currency:code}).resolvedOptions().maximumFractionDigits;}catch{return 2;}};
      const moneyFC=value=>baseCurrency+' '+Number(value||0).toLocaleString(config.numberLocale||'fr-FR',{maximumFractionDigits:fractionDigits(baseCurrency)});
      const moneyUSD=value=>(config.currency||baseCurrency)+' '+Number(value).toLocaleString(config.numberLocale||'fr-FR',{minimumFractionDigits:Math.min(2,fractionDigits(config.currency||baseCurrency)),maximumFractionDigits:fractionDigits(config.currency||baseCurrency)});
      // Produit la date du jour au format utilisé par les filtres.
      function localToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
      date.value=localToday();
      // Convertit un montant vers les francs de la boutique.
      function convertFC(row){const rate=Number(row.rateAtEntry)>0?Number(row.rateAtEntry):rateFor(row.currency);return row.currency!==baseCurrency?Number(row.amount)*rate:Number(row.amount);}
      // Convertit un montant vers les dollars selon le taux courant.
      function convertUSD(row){return convertFC(row)/rateFor(config.currency||baseCurrency);}
      // Retourne uniquement les dépenses correspondant aux filtres.
      function filtered(){const q=byId('search').value.trim().toLowerCase(),from=byId('fromDate').value,to=byId('toDate').value,cat=byId('categoryFilter').value;return expenses.filter(row=>(!q||(row.description+' '+row.notes+' '+row.method).toLowerCase().includes(q))&&(!from||row.date>=from)&&(!to||row.date<=to)&&(!cat||row.category===cat)).sort((a,b)=>b.date.localeCompare(a.date)||Number(b.id)-Number(a.id));}
      // Reconstruit les éléments de la page à partir des données en mémoire.
      function render(){
        const rows=filtered(),totalFC=rows.reduce((s,r)=>s+convertFC(r),0),totalUSD=rows.reduce((s,r)=>s+convertUSD(r),0);
        byId('sumFC').textContent=moneyFC(totalFC);byId('sumUSD').textContent=moneyUSD(totalUSD);byId('expenseCount').textContent=rows.length;
        byId('emptyState').classList.toggle('d-none',rows.length>0);
        byId('expenseList').innerHTML=rows.map(r=>`<tr><td class="text-nowrap">${new Date(r.date+'T12:00:00').toLocaleDateString(config.numberLocale||'fr-FR')}</td><td><div class="fw-semibold">${esc(r.description)}</div><div class="small text-secondary">${esc(r.method)}${r.notes?' · '+esc(r.notes):''}</div></td><td><span class="badge text-bg-light">${esc(r.category)}</span></td><td class="text-nowrap fw-semibold">${esc(r.currency)} ${Number(r.amount).toLocaleString(config.numberLocale||'fr-FR',{maximumFractionDigits:fractionDigits(r.currency)})}</td><td class="text-nowrap small">${moneyFC(convertFC(r))}<br><span class="text-secondary">${esc(config.currency||baseCurrency)} ${convertUSD(r).toLocaleString(config.numberLocale||'fr-FR',{maximumFractionDigits:fractionDigits(config.currency||baseCurrency)})}</span></td><td class="text-end text-nowrap"><button class="btn btn-sm btn-outline-primary me-1" type="button" data-edit="${Number(r.id)}">Modifier</button><button class="btn btn-sm btn-outline-danger" type="button" data-delete="${Number(r.id)}" aria-label="Supprimer ${esc(r.description)}">×</button></td></tr>`).join('');
      }
      // Vide les champs et remet le formulaire dans son état initial.
      function resetForm(){form.reset();byId('expenseId').value='';date.value=localToday();currency.value=baseCurrency;category.value='Achat de stock';method.value='Espèces';byId('formTitle').textContent='Ajouter une dépense';byId('saveExpense').textContent='＋ Enregistrer la dépense';byId('cancelEdit').classList.add('d-none');status.textContent='';status.classList.remove('text-danger','text-success');}
      // Traite la soumission du formulaire et valide les informations saisies.
      form.addEventListener('submit',event=>{
        event.preventDefault();status.classList.remove('text-success');status.classList.add('text-danger');
        const title=description.value.trim(),value=Number(amount.value),entryDate=date.value;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!title||!entryDate||!Number.isFinite(value)||value<=0){status.textContent='Vérifiez le libellé, la date et le montant.';return;}
        const id=byId('expenseId').value;
        const record={id:id?Number(id):Date.now(),description:title,amount:value,currency:currency.value,date:entryDate,category:category.value,method:method.value,notes:notes.value.trim(),rateAtEntry:rateFor(currency.value),createdAt:new Date().toISOString()};
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(id){const i=expenses.findIndex(row=>row.id===Number(id));if(i>=0)expenses[i]=record;}else expenses.push(record);
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        localStorage.setItem(KEY,JSON.stringify(expenses));render();resetForm();status.textContent=id?'Dépense modifiée.':'Dépense enregistrée.';status.classList.remove('text-danger');status.classList.add('text-success');
        animateListFade(byId('expenseList'));
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      byId('expenseList').addEventListener('click',event=>{
        const edit=event.target.closest('[data-edit]'),remove=event.target.closest('[data-delete]');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(edit){const row=expenses.find(item=>item.id===Number(edit.dataset.edit));if(!row)return;byId('expenseId').value=row.id;description.value=row.description;amount.value=row.amount;currency.value=row.currency;date.value=row.date;category.value=row.category;method.value=row.method;notes.value=row.notes||'';byId('formTitle').textContent='Modifier la dépense';byId('saveExpense').textContent='Enregistrer les modifications';byId('cancelEdit').classList.remove('d-none');description.focus();return;}
        // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
        if(remove){const row=expenses.find(item=>item.id===Number(remove.dataset.delete));if(!row||!confirm('Supprimer cette dépense ?'))return;expenses=expenses.filter(item=>item.id!==row.id);localStorage.setItem(KEY,JSON.stringify(expenses));render();if(byId('expenseId').value===String(row.id))resetForm();}
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      byId('cancelEdit').addEventListener('click',resetForm);
      // Met à jour le résultat pendant la saisie.
      ['search','fromDate','toDate','categoryFilter'].forEach(id=>byId(id).addEventListener(id==='search'?'input':'change',render));
      // Relie le clic de l’utilisateur à l’action correspondante.
      byId('resetFilters').addEventListener('click',()=>{byId('search').value='';byId('fromDate').value='';byId('toDate').value='';byId('categoryFilter').value='';render();});
      // Réagit aux données changées par une autre page ou un autre onglet.
      window.addEventListener('storage',event=>{if(event.key===KEY){try{const data=JSON.parse(event.newValue||'[]');if(Array.isArray(data))expenses=data;}catch{}render();}if(event.key==='helpstoreConfig'){try{config=JSON.parse(event.newValue||'{}');}catch{config={};}baseCurrency=config.baseCurrency||'FC';exchangeRate=Number(config.exchangeRate)>0?Number(config.exchangeRate):2300;enabledCurrencies=Array.isArray(config.currencies)&&config.currencies.length?config.currencies:[baseCurrency,'USD'];currency.innerHTML='';enabledCurrencies.forEach(code=>currency.add(new Option(code,code)));byId('totalBaseLabel').textContent='TOTAL EN '+baseCurrency;byId('totalSecondaryLabel').textContent='TOTAL EN '+(config.currency||baseCurrency);byId('rateLabel').textContent='Taux par devise défini dans les paramètres.';render();}});
      render();
    })();
