// Rôle du fichier : Logique de Gestion du catalogue de produits : données, événements et mise à jour de l’interface.
    (() => {
      const KEY='helpstoreProducts',CATEGORY_KEY='helpstoreCategories';
      let currencyConfig={};try{currencyConfig=JSON.parse(localStorage.getItem('helpstoreConfig')||'{}');}catch{}let baseCurrency=currencyConfig.baseCurrency||'',defaultTaxRate=Number(currencyConfig.defaultTaxRate??16);
      const defaults=[
        {id:1,name:'Café signature',desc:'Torréfaction maison · 250 g',price:8500,category:'Épicerie',emoji:'☕',tone:'warning',vat:16},
        {id:2,name:'Bougie Ambre',desc:'Cire de soja · 40 h',price:12500,category:'Maison',emoji:'🕯️',tone:'danger',vat:16},
        {id:3,name:'Carnet Studio',desc:'Papier recyclé · A5',price:6200,category:'Papeterie',emoji:'📓',tone:'primary',vat:16},
        {id:4,name:'Thé Jardin',desc:'Mélange floral · 20 sachets',price:5700,category:'Épicerie',emoji:'🍵',tone:'success',vat:16},
        {id:5,name:'Vase Sable',desc:'Céramique artisanale',price:18900,category:'Maison',emoji:'🏺',tone:'info',vat:16},
        {id:6,name:'Stylo Nimbus',desc:'Encre noire · rechargeable',price:3500,category:'Papeterie',emoji:'🖊️',tone:'secondary',vat:16},
        {id:7,name:'Chocolat Noir',desc:'72 % cacao · 100 g',price:4200,category:'Épicerie',emoji:'🍫',tone:'dark',vat:16},
        {id:8,name:'Diffuseur Calme',desc:'Lavande & cèdre · 100 ml',price:15700,category:'Maison',emoji:'🪔',tone:'warning',vat:16}
      ];
      if(baseCurrency!=='FC')defaults.length=0;
      // Lit une valeur enregistrée dans le navigateur.
      let products=JSON.parse(localStorage.getItem(KEY)||'null');
      // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
      if(!Array.isArray(products)){products=defaults.map(product=>({...product,taxGroup:'B'}));localStorage.setItem(KEY,JSON.stringify(products));}
      // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
      // Lit une valeur enregistrée dans le navigateur.
      let categories=JSON.parse(localStorage.getItem(CATEGORY_KEY)||'null');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if(!Array.isArray(categories))categories=['Épicerie','Maison','Papeterie','Autre'];
      // Répète le traitement pour chaque élément parcouru.
      for(const p of products)if(p.category&&!categories.some(c=>c.toLowerCase()===String(p.category).toLowerCase()))categories.push(p.category);
      // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
      localStorage.setItem(CATEGORY_KEY,JSON.stringify(categories));
      const baseDigits=()=>{if(baseCurrency==='FC')return 0;try{return new Intl.NumberFormat('en',{style:'currency',currency:baseCurrency}).resolvedOptions().maximumFractionDigits;}catch{return 2;}};const fmt=n=>(baseCurrency?baseCurrency+' ':'')+Number(n).toLocaleString(currencyConfig.numberLocale||'fr-FR',{maximumFractionDigits:baseDigits()});document.querySelector('label[for="productPrice"]').textContent='Prix de vente'+(baseCurrency?' ('+baseCurrency+')':'');document.querySelectorAll('[data-base-currency]').forEach(node=>node.textContent=baseCurrency);
      const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
      const form=document.querySelector('#productForm'),name=document.querySelector('#productName'),barcode=document.querySelector('#productBarcode'),desc=document.querySelector('#productDesc'),price=document.querySelector('#productPrice'),vat=document.querySelector('#productVat'),taxGroup=document.querySelector('#productTaxGroup'),category=document.querySelector('#productCategory'),emoji=document.querySelector('#productEmoji'),status=document.querySelector('#formStatus');
      taxGroup.value='';vat.value=String(defaultTaxRate);
      // Reconstruit la liste de catégories visible dans la page.
      function renderCategories(selected){const previous=selected??category.value;category.innerHTML=categories.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');category.value=categories.includes(previous)?previous:(categories.includes('Autre')?'Autre':categories[0]||'');}
      renderCategories('Autre');
      // Actualise le calcul montré avant l’enregistrement.
      function updatePreview(){document.querySelector('#vatPreview').textContent=fmt((Number(price.value)||0)*(Number(vat.value)||0)/100);}
      // Met à jour le résultat pendant la saisie.
      price.addEventListener('input',updatePreview);vat.addEventListener('input',updatePreview);
      // Sauvegarde les données courantes dans le stockage local synchronisé.
      function persist(){localStorage.setItem(KEY,JSON.stringify(products));}
      // Reconstruit les éléments de la page à partir des données en mémoire.
      function render(){
        const q=document.querySelector('#productSearch').value.trim().toLowerCase();
        const list=products.filter(p=>(p.name+' '+p.desc+' '+p.category+' '+(p.barcode||'')).toLowerCase().includes(q));
        document.querySelector('#productCount').textContent=products.length+' produit'+(products.length>1?'s':'');
        document.querySelector('#emptyProducts').classList.toggle('d-none',list.length>0);
        document.querySelector('#productList').innerHTML=list.map(p=>`<tr><td><div class="d-flex align-items-center gap-2"><span class="bg-success-subtle rounded-3 p-2 fs-5">${escapeHtml(p.emoji||'📦')}</span><div><div class="fw-semibold">${escapeHtml(p.name)}</div><div class="small text-secondary">${escapeHtml(p.category)}${p.desc?' · '+escapeHtml(p.desc):''}</div>${p.barcode?`<div class="small font-monospace text-secondary">Code-barres : ${escapeHtml(p.barcode)}</div>`:''}</div></div></td><td class="text-nowrap">${fmt(p.price)}</td><td><span class="badge text-bg-light">Groupe ${escapeHtml(p.taxGroup||'À confirmer')}</span><div><span class="badge ${Number(p.vat)===0?'text-bg-secondary':'text-bg-success'}">${Number(p.vat)} %</span></div><div class="small text-secondary">${fmt(Number(p.price)*Number(p.vat)/100)}</div></td><td class="text-end text-nowrap"><button class="btn btn-sm btn-outline-primary me-1" type="button" data-edit="${p.id}">Modifier</button><button class="btn btn-sm btn-outline-danger" type="button" data-delete="${p.id}" aria-label="Supprimer ${escapeHtml(p.name)}">×</button></td></tr>`).join('');
      }
      // Vide les champs et remet le formulaire dans son état initial.
      function resetForm(){form.reset();document.querySelector('#productId').value='';renderCategories('Autre');emoji.value='📦';taxGroup.value='';vat.value=String(defaultTaxRate);document.querySelector('#formTitle').textContent='Ajouter un produit';document.querySelector('#saveProduct').textContent='＋ Enregistrer le produit';document.querySelector('#cancelEdit').classList.add('d-none');status.textContent='';status.classList.remove('text-danger','text-success');updatePreview();}
      // Recalcule l’affichage quand la valeur du sélecteur change.
      taxGroup.addEventListener('change',updatePreview);
      // Traite la soumission du formulaire et valide les informations saisies.
      form.addEventListener('submit',event=>{
        event.preventDefault();status.classList.remove('text-success');status.classList.add('text-danger');
        if(!baseCurrency){status.textContent='Choisissez d’abord la monnaie principale dans Configuration.';return;}
        const title=name.value.trim(),code=barcode.value.trim(),unitPrice=Number(price.value),tax=Number(vat.value),group=category.value.trim();
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(!title||!group||!Number.isFinite(unitPrice)||unitPrice<=0){status.textContent='Vérifiez le nom, la catégorie et le prix.';return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(vat.value.trim()===''||!Number.isFinite(tax)||tax<0||tax>100){status.textContent='Le taux de TVA doit être compris entre 0 et 100 %.';return;}
        const id=document.querySelector('#productId').value;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(code&&products.some(product=>product.barcode&&product.barcode.trim().toLowerCase()===code.toLowerCase()&&product.id!==Number(id))){status.textContent='Ce code-barres est déjà attribué à un autre produit.';barcode.focus();return;}
        const record={id:id?Number(id):Date.now(),name:title,barcode:code,desc:desc.value.trim(),price:unitPrice,category:group,emoji:emoji.value.trim()||'📦',tone:'success',vat:tax,taxGroup:taxGroup.value||''};
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(id){const index=products.findIndex(p=>p.id===Number(id));if(index>=0)products[index]=record;}else products.unshift(record);
        persist();render();resetForm();status.textContent=id?'Produit modifié.':'Produit ajouté au catalogue.';status.classList.remove('text-danger');status.classList.add('text-success');
        animateListFade(document.querySelector('#productList'));
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#productList').addEventListener('click',event=>{
        const edit=event.target.closest('[data-edit]'),remove=event.target.closest('[data-delete]');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(edit){const p=products.find(item=>item.id===Number(edit.dataset.edit));if(!p)return;document.querySelector('#productId').value=p.id;name.value=p.name;barcode.value=p.barcode||'';desc.value=p.desc||'';price.value=p.price;vat.value=p.vat??16;taxGroup.value=p.taxGroup||'';renderCategories(p.category);emoji.value=p.emoji||'📦';document.querySelector('#formTitle').textContent='Modifier le produit';document.querySelector('#saveProduct').textContent='Enregistrer les modifications';document.querySelector('#cancelEdit').classList.remove('d-none');updatePreview();name.focus();return;}
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if(remove){const p=products.find(item=>item.id===Number(remove.dataset.delete));if(!p||!confirm('Supprimer « '+p.name+' » du catalogue ?'))return;products=products.filter(item=>item.id!==p.id);persist();render();if(document.querySelector('#productId').value===String(p.id))resetForm();}
      });
      // Relie le clic de l’utilisateur à l’action correspondante.
      document.querySelector('#cancelEdit').addEventListener('click',resetForm);
      // Met à jour le résultat pendant la saisie.
      document.querySelector('#productSearch').addEventListener('input',render);
      // Réagit aux données changées par une autre page ou un autre onglet.
      window.addEventListener('storage',event=>{if(event.key==='helpstoreConfig'){try{currencyConfig=JSON.parse(event.newValue||'{}');}catch{currencyConfig={};}baseCurrency=currencyConfig.baseCurrency||'';defaultTaxRate=Number(currencyConfig.defaultTaxRate??16);vat.value=String(defaultTaxRate);document.querySelector('label[for="productPrice"]').textContent='Prix de vente'+(baseCurrency?' ('+baseCurrency+')':'');render();updatePreview();}if(event.key===CATEGORY_KEY){categories=JSON.parse(event.newValue||'[]');const current=category.value;renderCategories(current);}if(event.key===KEY){try{const data=JSON.parse(event.newValue||'[]');if(Array.isArray(data))products=data;}catch{}render();}});
      updatePreview();render();
    })();
