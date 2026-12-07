    function showAlert(msg, ok = true) {
      const el = document.getElementById('statusAlert');
      el.className = `alert ${ok ? 'alert-success' : 'alert-danger'}`;
      el.textContent = msg;
      el.classList.remove('d-none');
    }

    let currentTenants = [];

    function makeCell(value, className = '') {
      const cell = document.createElement('td');
      if (className) cell.className = className;
      cell.textContent = value == null || value === '' ? '-' : String(value);
      return cell;
    }

    function makeAction(label, action, tenant, className, extra = {}) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.dataset.act = action;
      button.dataset.id = String(tenant.id);
      for (const [key, value] of Object.entries(extra)) {
        if (value != null) button.dataset[key] = String(value);
      }
      button.textContent = label;
      return button;
    }

    function renderTenants() {
      const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
      const sf = document.getElementById('statusFilter')?.value || 'all';
      const filtered = currentTenants.filter(t => {
        const matchQ = !q || [t.name, t.ownerEmail, t.slug].some(value => String(value || '').toLowerCase().includes(q));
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
        tr.append(nameCell, ownerCell, makeCell(t.subscriptionStart), makeCell(t.subscriptionEnd || 'Illimité'), makeCell(t.plan || 'starter'), statusCell, actionsCell);
        tbody.appendChild(tr);
      }
      if (window.HelpStoreAnimateRows) window.HelpStoreAnimateRows(tbody);
    }

    async function loadTenants() {
      let res;
      try {
        res = await fetch('/api/superadmin/tenants', { cache: 'no-store' });
      } catch {
        showAlert('Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.', false);
        return;
      }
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
      
      let data;
      try {
        data = await res.json();
      } catch {
        showAlert('Réponse serveur invalide. Réessayez dans un instant.', false);
        return;
      }
      if (!res.ok || !Array.isArray(data.tenants)) {
        showAlert(data.error || 'Impossible de charger les entreprises.', false);
        return;
      }
      currentTenants = data.tenants;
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
        document.getElementById('cPlan').value = t.plan || 'starter';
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
      document.getElementById('cPlan').value = 'starter';
      document.getElementById('cEnd').required = true;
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
          plan: document.getElementById('cPlan').value,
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
          plan: document.getElementById('cPlan').value,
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
      try {
        await fetch('/api/superadmin/logout', { method: 'POST' });
      } finally {
        location.replace('/saas-superadmin.html');
      }
    });
    document.getElementById('refreshBtn').addEventListener('click', loadTenants);
    loadTenants();
  
