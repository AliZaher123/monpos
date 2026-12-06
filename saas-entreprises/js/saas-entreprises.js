    function showAlert(msg, ok = true) {
      const el = document.getElementById('statusAlert');
      el.className = `alert ${ok ? 'alert-success' : 'alert-danger'}`;
      el.textContent = msg;
      el.classList.remove('d-none');
    }

    let currentTenants = [];

    function renderTenants() {
      const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
      const sf = document.getElementById('statusFilter')?.value || 'all';
      const filtered = currentTenants.filter(t => {
        const matchQ = !q || t.name.toLowerCase().includes(q) || t.ownerEmail.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q);
        const matchS = sf === 'all'
          || (sf === 'suspended' && t.status === 'suspended')
          || (sf === 'expired' && t.status !== 'suspended' && t.expired)
          || (sf === 'active' && t.status !== 'suspended' && !t.expired);
        return matchQ && matchS;
      });
      document.getElementById('tCount').textContent = filtered.length;
      const tbody = document.getElementById('tenantsBody');
      tbody.innerHTML = '';
      for (const t of filtered) {
        const tr = document.createElement('tr');
        const badge = t.status === 'suspended'
          ? '<span class="badge bg-danger">Suspendu</span>'
          : (t.expired ? '<span class="badge bg-warning text-dark">Expiré</span>' : '<span class="badge bg-success">Actif</span>');
        tr.innerHTML = `
          <td class="fw-semibold">${t.name}</td>
          <td>${t.ownerEmail}<br><code class="text-muted">${t.slug}</code></td>
          <td>${t.subscriptionStart || '-'}</td>
          <td>${t.subscriptionEnd || 'Illimité'}</td>
          <td>${badge}</td>
          <td>
            <div class="d-flex gap-1 flex-wrap">
              <button type="button" class="btn btn-outline-primary btn-sm" data-act="edit" data-id="${t.id}">Modifier</button>
              <button type="button" class="btn btn-outline-success btn-sm" data-act="extend30" data-id="${t.id}" data-end="${t.subscriptionEnd}">+30j</button>
              <button type="button" class="btn btn-outline-dark btn-sm" data-act="toggle" data-id="${t.id}" data-status="${t.status}">
                ${t.status === 'suspended' ? 'Réactiver' : 'Suspendre'}
              </button>
              <button type="button" class="btn btn-outline-danger btn-sm" data-act="delete" data-id="${t.id}">Supprimer</button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      }
      if (window.HelpStoreAnimateRows) window.HelpStoreAnimateRows(tbody);
    }

    async function loadTenants() {
      const res = await fetch('/api/superadmin/tenants', { cache: 'no-store' });
      const nav = document.getElementById('topNavbar');
      if (res.status === 401) {
        document.getElementById('loginBox').classList.remove('d-none');
        document.getElementById('adminConsole').classList.add('d-none');
        document.getElementById('logoutBtn').classList.add('d-none');
        if (nav) nav.classList.add('d-none');
        return;
      }
      document.getElementById('loginBox').classList.add('d-none');
      document.getElementById('adminConsole').classList.remove('d-none');
      document.getElementById('logoutBtn').classList.remove('d-none');
      if (nav) nav.classList.remove('d-none');
      
      const { tenants } = await res.json();
      currentTenants = tenants;
      renderTenants();
    }

    document.getElementById('searchInput').addEventListener('input', renderTenants);
    document.getElementById('statusFilter').addEventListener('change', renderTenants);

    document.getElementById('tenantsBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      const t = currentTenants.find(x => x.id === id);
      if (btn.dataset.act === 'edit') {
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
        document.getElementById('formTitle').textContent = `Modifier l'entreprise : ${t.name}`;
        document.getElementById('cSubmitBtn').textContent = 'Enregistrer les modifications';
        document.getElementById('cCancelEditBtn').classList.remove('d-none');
        document.getElementById('formCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (btn.dataset.act === 'delete') {
        const label = t ? t.name : id;
        if (!confirm(`Confirmer la suppression définitive du compte "${label}" et de toutes ses données ?`)) return;
        const r = await fetch('/api/superadmin/tenants?tenantId=' + encodeURIComponent(id), { method: 'DELETE' });
        if (r.ok) { showAlert(`Entreprise "${label}" supprimée.`); loadTenants(); }
        else showAlert('Erreur lors de la suppression.', false);
        return;
      }
      let payload = { tenantId: id };
      if (btn.dataset.act === 'extend30') {
        const base = btn.dataset.end && Date.parse(btn.dataset.end) > Date.now() ? new Date(btn.dataset.end) : new Date();
        base.setDate(base.getDate() + 30);
        payload.subscriptionEnd = base.toISOString().slice(0, 10);
      } else {
        payload.status = btn.dataset.status === 'suspended' ? 'active' : 'suspended';
      }
      const r = await fetch('/api/superadmin/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (r.ok) { showAlert('Entreprise mise à jour.'); loadTenants(); }
      else showAlert('Erreur lors de la mise à jour.', false);
    });

    document.getElementById('saLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('loginErr');
      err.classList.add('d-none');
      const r = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: document.getElementById('saKey').value })
      });
      if (!r.ok) {
        const d = await r.json();
        err.textContent = d.error || 'Clé invalide.';
        err.classList.remove('d-none');
        return;
      }
      loadTenants();
    });

    function resetCreateForm() {
      document.getElementById('createForm').reset();
      document.getElementById('cEditId').value = '';
      document.getElementById('cPass').required = true;
      document.getElementById('cPass').placeholder = '';
      document.getElementById('cPin').required = true;
      document.getElementById('cPin').placeholder = '4-12 chiffres';
      document.getElementById('formTitle').textContent = 'Créer un compte entreprise';
      document.getElementById('cSubmitBtn').textContent = "Créer l'entreprise";
      document.getElementById('cCancelEditBtn').classList.add('d-none');
    }

    document.getElementById('cCancelEditBtn').addEventListener('click', resetCreateForm);

    document.getElementById('createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('cEditId').value;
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
        if (pass) payload.password = pass;
        if (pin) payload.adminPin = pin;
        const r = await fetch('/api/superadmin/tenants', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json();
        if (!r.ok) return showAlert(d.error || 'Erreur lors de la modification.', false);
        showAlert('Entreprise modifiée avec succès.');
        resetCreateForm();
        loadTenants();
        return;
      }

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
      if (!r.ok) return showAlert(d.error || 'Erreur lors de la création.', false);
      showAlert(`Entreprise "${d.tenant.name}" créée avec succès.`);
      resetCreateForm();
      loadTenants();
    });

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
      if (pass) payload.password = pass;
      if (pin) payload.adminPin = pin;
      const r = await fetch('/api/superadmin/tenants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      const modalInst = window.bootstrap ? bootstrap.Modal.getOrCreateInstance(document.getElementById('editModal')) : null;
      if (modalInst) modalInst.hide();
      if (r.ok) { showAlert('Entreprise modifiée avec succès.'); loadTenants(); }
      else showAlert(d.error || 'Erreur lors de la modification.', false);
    });

    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await fetch('/api/superadmin/logout', { method: 'POST' });
      loadTenants();
    });
    document.getElementById('refreshBtn').addEventListener('click', loadTenants);
    loadTenants();
  
