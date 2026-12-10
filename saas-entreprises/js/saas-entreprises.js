// Rôle du fichier : Logique de Administration des boutiques SaaS : données, événements et mise à jour de l’interface.
    function showAlert(msg, ok = true) {
      const el = document.getElementById('statusAlert');
      el.className = `alert ${ok ? 'alert-success' : 'alert-danger'}`;
      el.textContent = msg;
      el.classList.remove('d-none');
    }

    let currentTenants = [];

    // Crée une cellule HTML en échappant le texte affiché.
    function makeCell(value, className = '') {
      const cell = document.createElement('td');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (className) cell.className = className;
      cell.textContent = value == null || value === '' ? '-' : String(value);
      // Renvoie le résultat au code qui a appelé cette fonction.
      return cell;
    }

    // Construit un bouton d’action associé à une boutique.
    function makeAction(label, action, tenant, className, extra = {}) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.dataset.act = action;
      button.dataset.id = String(tenant.id);
      // Répète le traitement pour chaque élément parcouru.
      for (const [key, value] of Object.entries(extra)) {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (value != null) button.dataset[key] = String(value);
      }
      button.textContent = label;
      // Renvoie le résultat au code qui a appelé cette fonction.
      return button;
    }

    // Filtre et affiche la liste des boutiques administrées.
    function renderTenants() {
      const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
      const sf = document.getElementById('statusFilter')?.value || 'all';
      const filtered = currentTenants.filter(t => {
        const matchQ = !q || [t.name, t.ownerEmail, t.slug].some(value => String(value || '').toLowerCase().includes(q));
        const matchS = sf === 'all'
          || (sf === 'suspended' && t.status === 'suspended')
          || (sf === 'expired' && t.status !== 'suspended' && t.expired)
          || (sf === 'active' && t.status !== 'suspended' && !t.expired);
        // Renvoie le résultat au code qui a appelé cette fonction.
        return matchQ && matchS;
      });
      document.getElementById('tCount').textContent = filtered.length;
      const tbody = document.getElementById('tenantsBody');
      tbody.innerHTML = '';
      // Répète le traitement pour chaque élément parcouru.
      for (const t of filtered) {
        const tr = document.createElement('tr');
        const nameCell = makeCell(t.name, 'fw-semibold');
        const ownerCell = document.createElement('td');
        ownerCell.append(document.createTextNode(String(t.ownerEmail || '-')));
        ownerCell.appendChild(document.createElement('br'));
        const slug = document.createElement('code');
        slug.className = 'text-muted';
        slug.textContent = String(t.slug || '-');
        ownerCell.appendChild(slug);
        const statusCell = document.createElement('td');
        const statusBadge = document.createElement('span');
        statusBadge.className = t.status === 'suspended'
          ? 'badge bg-danger'
          : (t.expired ? 'badge bg-warning text-dark' : 'badge bg-success');
        statusBadge.textContent = t.status === 'suspended' ? 'Suspendu' : (t.expired ? 'Expiré' : 'Actif');
        statusCell.appendChild(statusBadge);
        const actionsCell = document.createElement('td');
        const actions = document.createElement('div');
        actions.className = 'd-flex gap-1 flex-wrap';
        actions.append(
          makeAction('Modifier', 'edit', t, 'btn btn-outline-primary btn-sm'),
          makeAction('+30j', 'extend30', t, 'btn btn-outline-success btn-sm', { end: t.subscriptionEnd }),
          makeAction(t.status === 'suspended' ? 'Réactiver' : 'Suspendre', 'toggle', t, 'btn btn-outline-dark btn-sm', { status: t.status }),
          makeAction('Supprimer', 'delete', t, 'btn btn-outline-danger btn-sm')
        );
        actionsCell.appendChild(actions);
        tr.append(nameCell, ownerCell, makeCell(t.subscriptionStart), makeCell(t.subscriptionEnd || 'Illimité'), statusCell, actionsCell);
        tbody.appendChild(tr);
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (window.HelpStoreAnimateRows) window.HelpStoreAnimateRows(tbody);
    }

    // Récupère depuis l’API les boutiques visibles par le super-administrateur.
    async function loadTenants() {
      let res;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        // Envoie une requête au serveur et récupère sa réponse.
        res = await fetch('/api/superadmin/tenants', { cache: 'no-store' });
      } catch {
        showAlert('Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.', false);
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      const nav = document.getElementById('topNavbar');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (res.status === 401) {
        document.getElementById('loginBox').classList.remove('d-none');
        document.getElementById('adminConsole').classList.add('d-none');
        document.getElementById('logoutBtn').classList.add('d-none');
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (nav) nav.classList.add('d-none');
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      document.getElementById('loginBox').classList.add('d-none');
      document.getElementById('adminConsole').classList.remove('d-none');
      document.getElementById('logoutBtn').classList.remove('d-none');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (nav) nav.classList.remove('d-none');
      
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await res.json();
      } catch {
        showAlert('Réponse serveur invalide. Réessayez dans un instant.', false);
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!res.ok || !Array.isArray(data.tenants)) {
        showAlert(data.error || 'Impossible de charger les entreprises.', false);
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      currentTenants = data.tenants;
      renderTenants();
    }

    // Met à jour le résultat pendant la saisie.
    document.getElementById('searchInput').addEventListener('input', renderTenants);
    // Recalcule l’affichage quand la valeur du sélecteur change.
    document.getElementById('statusFilter').addEventListener('change', renderTenants);

    // Relie le clic de l’utilisateur à l’action correspondante.
    document.getElementById('tenantsBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!btn) return;
      const id = btn.dataset.id;
      const t = currentTenants.find(x => x.id === id);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (btn.dataset.act === 'edit') {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!t) return;
        document.getElementById('cEditId').value = t.id;
        document.getElementById('cName').value = t.name;
        document.getElementById('cEmail').value = t.ownerEmail;
        document.getElementById('cPass').value = '';
        document.getElementById('cPass').required = false;
        document.getElementById('cPass').placeholder = 'Laisser vide pour garder';
        document.getElementById('cPin').value = '';
        document.getElementById('cPin').required = false;
        document.getElementById('cPin').placeholder = 'Laisser vide pour garder';
        document.getElementById('cStart').value = t.subscriptionStart || '';
        document.getElementById('cEnd').value = t.subscriptionEnd || '';
        document.getElementById('cEnd').required = false;
        document.getElementById('formTitle').textContent = `Modifier l'entreprise : ${t.name}`;
        document.getElementById('cSubmitBtn').textContent = 'Enregistrer les modifications';
        document.getElementById('cCancelEditBtn').classList.remove('d-none');
        document.getElementById('formCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (btn.dataset.act === 'delete') {
        const label = t ? t.name : id;
        if (!confirm(`Confirmer la suppression définitive du compte "${label}" et de toutes ses données ?`)) return;
        // Envoie une requête au serveur et récupère sa réponse.
        const r = await fetch('/api/superadmin/tenants?tenantId=' + encodeURIComponent(id), { method: 'DELETE' });
        if (r.ok) { showAlert(`Entreprise "${label}" supprimée.`); loadTenants(); }
        // Gère le cas qui ne correspond pas à la condition précédente.
        else showAlert('Erreur lors de la suppression.', false);
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      let payload = { tenantId: id };
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (btn.dataset.act === 'extend30') {
        const base = btn.dataset.end && Date.parse(btn.dataset.end) > Date.now() ? new Date(btn.dataset.end) : new Date();
        base.setDate(base.getDate() + 30);
        payload.subscriptionEnd = base.toISOString().slice(0, 10);
      } else {
        payload.status = btn.dataset.status === 'suspended' ? 'active' : 'suspended';
      }
      // Envoie une requête au serveur et récupère sa réponse.
      const r = await fetch('/api/superadmin/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (r.ok) { showAlert('Entreprise mise à jour.'); loadTenants(); }
      // Gère le cas qui ne correspond pas à la condition précédente.
      else showAlert('Erreur lors de la mise à jour.', false);
    });

    // Traite la soumission du formulaire et valide les informations saisies.
    document.getElementById('saLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('loginErr');
      err.classList.add('d-none');
      // Envoie une requête au serveur et récupère sa réponse.
      const r = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: document.getElementById('saKey').value })
      });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!r.ok) {
        const d = await r.json();
        err.textContent = d.error || 'Clé invalide.';
        err.classList.remove('d-none');
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      loadTenants();
    });

    // Vide le formulaire de création et enlève le mode modification.
    function resetCreateForm() {
      document.getElementById('createForm').reset();
      document.getElementById('cEditId').value = '';
      document.getElementById('cEnd').required = true;
      document.getElementById('cPass').required = true;
      document.getElementById('cPass').placeholder = '';
      document.getElementById('cPin').required = true;
      document.getElementById('cPin').placeholder = '4-12 chiffres';
      document.getElementById('formTitle').textContent = 'Créer un compte entreprise';
      document.getElementById('cSubmitBtn').textContent = "Créer l'entreprise";
      document.getElementById('cCancelEditBtn').classList.add('d-none');
    }

    // Relie le clic de l’utilisateur à l’action correspondante.
    document.getElementById('cCancelEditBtn').addEventListener('click', resetCreateForm);

    // Traite la soumission du formulaire et valide les informations saisies.
    document.getElementById('createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('cEditId').value;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (editId) {
        const payload = {
          tenantId: editId,
          storeName: document.getElementById('cName').value,
          email: document.getElementById('cEmail').value,
          subscriptionStart: document.getElementById('cStart').value,
          subscriptionEnd: document.getElementById('cEnd').value
        };
        const pass = document.getElementById('cPass').value;
        const pin = document.getElementById('cPin').value;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (pass) payload.password = pass;
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (pin) payload.adminPin = pin;
        // Envoie une requête au serveur et récupère sa réponse.
        const r = await fetch('/api/superadmin/tenants', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json();
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!r.ok) return showAlert(d.error || 'Erreur lors de la modification.', false);
        showAlert('Entreprise modifiée avec succès.');
        resetCreateForm();
        loadTenants();
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }

      // Envoie une requête au serveur et récupère sa réponse.
      const r = await fetch('/api/superadmin/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: document.getElementById('cName').value,
          email: document.getElementById('cEmail').value,
          password: document.getElementById('cPass').value,
          adminPin: document.getElementById('cPin').value,
          subscriptionStart: document.getElementById('cStart').value,
          subscriptionEnd: document.getElementById('cEnd').value
        })
      });
      const d = await r.json();
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!r.ok) return showAlert(d.error || 'Erreur lors de la création.', false);
      showAlert(`Entreprise "${d.tenant.name}" créée avec succès.`);
      resetCreateForm();
      loadTenants();
    });

    // Traite la soumission du formulaire et valide les informations saisies.
    document.getElementById('editForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        tenantId: document.getElementById('eId').value,
        storeName: document.getElementById('eName').value,
        email: document.getElementById('eEmail').value,
        subscriptionStart: document.getElementById('eStart').value,
        subscriptionEnd: document.getElementById('eEnd').value
      };
      const pass = document.getElementById('ePass').value;
      const pin = document.getElementById('ePin').value;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (pass) payload.password = pass;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (pin) payload.adminPin = pin;
      // Envoie une requête au serveur et récupère sa réponse.
      const r = await fetch('/api/superadmin/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      const modalInst = window.bootstrap ? bootstrap.Modal.getOrCreateInstance(document.getElementById('editModal')) : null;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (modalInst) modalInst.hide();
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (r.ok) { showAlert('Entreprise modifiée avec succès.'); loadTenants(); }
      // Gère le cas qui ne correspond pas à la condition précédente.
      else showAlert(d.error || 'Erreur lors de la modification.', false);
    });

    // Relie le clic de l’utilisateur à l’action correspondante.
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        // Envoie une requête au serveur et récupère sa réponse.
        await fetch('/api/superadmin/logout', { method: 'POST' });
      } finally {
        location.replace('/saas-superadmin.html');
      }
    });
    // Relie le clic de l’utilisateur à l’action correspondante.
    document.getElementById('refreshBtn').addEventListener('click', loadTenants);
    loadTenants();
  
