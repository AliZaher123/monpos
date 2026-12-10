// Rôle du fichier : Logique de Connexion du propriétaire et choix du terminal : données, événements et mise à jour de l’interface.
    const alertBox = document.getElementById('alertBox');
    const forms = {
      login: document.getElementById('loginForm'),
      terminal: document.getElementById('terminalForm')
    };

    // Bascule entre les différents formulaires de connexion.
    function showTab(tab) {
      alertBox.classList.add('d-none');
      document.querySelectorAll('#authTabs .nav-link').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
      Object.entries(forms).forEach(([k, f]) => f.classList.toggle('d-none', k !== tab));
    }

    // Relie le clic de l’utilisateur à l’action correspondante.
    document.querySelectorAll('#authTabs .nav-link').forEach(btn => btn.addEventListener('click', () => { window.HelpStoreSound?.play('category'); showTab(btn.dataset.tab); }));

    // Affiche un message d’erreur renvoyé par le serveur ou la validation.
    function showError(msg) {
      window.HelpStoreSound?.play('error');
      alertBox.textContent = msg;
      alertBox.classList.remove('d-none');
    }

    // Traite la soumission du formulaire et valide les informations saisies.
    forms.login.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.HelpStoreSound?.prepare();
      alertBox.classList.add('d-none');
      let res, data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        // Envoie une requête au serveur et récupère sa réponse.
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
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!res.ok) return showError(data.error || 'Identifiants invalides.');
      // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
      if (data.user) localStorage.setItem('helpstoreSession', JSON.stringify(data.user));
      window.HelpStoreSound?.play('sale');
      location.href = '/pulse-pos.html';
    });

    // Traite la soumission du formulaire et valide les informations saisies.
    forms.terminal.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.HelpStoreSound?.prepare();
      alertBox.classList.add('d-none');
      let res, data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        // Envoie une requête au serveur et récupère sa réponse.
        res = await fetch('/api/saas/select-tenant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: document.getElementById('termId').value })
        });
        data = await res.json();
      } catch { return showError('Serveur inaccessible. Vérifiez votre connexion.'); }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!res.ok) return showError(data.error || 'Boutique introuvable.');
      window.HelpStoreSound?.play('success');
      location.href = '/pulse-login-touch.html';
    });
  
