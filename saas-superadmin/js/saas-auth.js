    const alertBox = document.getElementById('alertBox');
    document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('d-none');
      const res = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: document.getElementById('saKey').value })
      });
      const data = await res.json();
      if (!res.ok) {
        alertBox.textContent = data.error || 'Clé d’administration incorrecte.';
        alertBox.classList.remove('d-none');
        return;
      }
      location.href = '/saas-entreprises.html';
    });
  
