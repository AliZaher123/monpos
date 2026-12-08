    const alertBox = document.getElementById('alertBox');
    const forms = {
      login: document.getElementById('loginForm'),
      terminal: document.getElementById('terminalForm')
    };

    function showTab(tab) {
      alertBox.classList.add('d-none');
      document.querySelectorAll('#authTabs .nav-link').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
      Object.entries(forms).forEach(([k, f]) => f.classList.toggle('d-none', k !== tab));
    }

    document.querySelectorAll('#authTabs .nav-link').forEach(btn => btn.addEventListener('click', () => { window.HelpStoreSound?.play('category'); showTab(btn.dataset.tab); }));

    function showError(msg) {
      window.HelpStoreSound?.play('error');
      alertBox.textContent = msg;
      alertBox.classList.remove('d-none');
    }

    forms.login.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.HelpStoreSound?.prepare();
      alertBox.classList.add('d-none');
      let res, data;
      try {
        res = await fetch('/api/saas/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: document.getElementById('liEmail').value,
            password: document.getElementById('liPassword').value
          })
        });
        data = await res.json();
      } catch { return showError('Serveur inaccessible. Vérifiez votre connexion.'); }
      if (!res.ok) return showError(data.error || 'Identifiants invalides.');
      if (data.user) localStorage.setItem('helpstoreSession', JSON.stringify(data.user));
      window.HelpStoreSound?.play('sale');
      location.href = '/pulse-pos.html';
    });

    forms.terminal.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.HelpStoreSound?.prepare();
      alertBox.classList.add('d-none');
      let res, data;
      try {
        res = await fetch('/api/saas/select-tenant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: document.getElementById('termId').value })
        });
        data = await res.json();
      } catch { return showError('Serveur inaccessible. Vérifiez votre connexion.'); }
      if (!res.ok) return showError(data.error || 'Boutique introuvable.');
      window.HelpStoreSound?.play('success');
      location.href = '/pulse-login-touch.html';
    });
  
