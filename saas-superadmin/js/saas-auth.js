// Rôle du fichier : Logique de Connexion et console super-administrateur : données, événements et mise à jour de l’interface.
    const alertBox = document.getElementById('alertBox');
    // Traite la soumission du formulaire et valide les informations saisies.
    document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('d-none');
      // Envoie une requête au serveur et récupère sa réponse.
      const res = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: document.getElementById('saKey').value })
      });
      const data = await res.json();
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!res.ok) {
        alertBox.textContent = data.error || 'Clé d’administration incorrecte.';
        alertBox.classList.remove('d-none');
        // Renvoie le résultat au code qui a appelé cette fonction.
        return;
      }
      location.href = '/saas-entreprises.html';
    });
  
