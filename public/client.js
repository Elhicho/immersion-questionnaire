'use strict';

window.addEventListener('DOMContentLoaded', () => {
  const labels = { pending: 'Demande reçue', progress: 'En cours d’étude', validated: 'Projet validé' };

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  if (!window.qjbApi.getClientSession()) {
    location.replace('./compte.html?mode=connexion');
    return;
  }

  document.getElementById('logoutButton').addEventListener('click', async () => {
    try { await window.qjbApi.call('client_logout', {}, 'client'); } catch {}
    window.qjbApi.clearClientSession();
    location.replace('./compte.html?mode=connexion');
  });

  async function loadProjects() {
    const data = await window.qjbApi.call('client_projects', {}, 'client');
    document.getElementById('account').textContent = 'Compte de ' + data.username;
    document.getElementById('info').textContent = data.items.length
      ? ''
      : 'Votre premier projet apparaîtra ici après l’envoi du questionnaire.';
    const container = document.getElementById('projects');
    container.innerHTML = '';
    for (const item of data.items) {
      const card = node('article', '', 'response-card');
      const status = node('span', labels[item.status] || labels.pending, 'client-state');
      status.dataset.state = item.status;
      card.append(
        node('h2', item.project),
        status,
        node('p', 'Demande du ' + new Date(item.created_at).toLocaleDateString('fr-FR'))
      );
      if (item.client_message) {
        card.append(node('h3', 'Message de l’équipe commerciale'), node('p', item.client_message, 'review-text'));
      }
      container.append(card);
    }
  }

  loadProjects().catch(error => {
    if (error.status === 401) {
      window.qjbApi.clearClientSession();
      location.replace('./compte.html?mode=connexion');
      return;
    }
    document.getElementById('info').textContent = error.message || 'Impossible de charger vos projets. Rechargez la page pour réessayer.';
  });
});
