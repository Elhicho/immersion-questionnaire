'use strict';

window.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const dossier = params.get('id') || '';
  let currentClient;

  function redirectLogin() {
    window.qjbApi.clearCommercialToken();
    const next = dossier ? `./commercial.html?id=${encodeURIComponent(dossier)}` : './commercial.html';
    location.replace('./connexion.html?next=' + encodeURIComponent(next));
  }

  if (!window.qjbApi.getCommercialToken()) {
    redirectLogin();
    return;
  }

  $('logoutButton').addEventListener('click', async () => {
    try { await window.qjbApi.call('commercial_logout', {}, 'commercial'); } catch {}
    window.qjbApi.clearCommercialToken();
    location.replace('./connexion.html');
  });

  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  function submissionDate(item) {
    if (item.createdAt) return new Date(item.createdAt).toLocaleString('fr-FR');
    if (item.created_at) return new Date(item.created_at).toLocaleString('fr-FR');
    return item.date || 'Non renseignée';
  }

  const statusLabels = {
    pending: '○ Non validé',
    progress: '◐ En cours',
    validated: '✓ Validé'
  };

  function statusCell(item) {
    const cell = element('td');
    const control = element('select', undefined, 'project-status');
    control.setAttribute('aria-label', 'Statut du projet ' + item.project);
    for (const [value, label] of Object.entries(statusLabels)) {
      control.add(new Option(label, value));
    }
    let saved = Object.hasOwn(statusLabels, item.status) ? item.status : 'pending';
    control.value = saved;
    control.dataset.state = saved;
    control.addEventListener('change', async () => {
      const chosen = control.value;
      control.disabled = true;
      try {
        await window.qjbApi.call('commercial_status', { id: item.id, status: chosen, previous: saved }, 'commercial');
        saved = chosen;
        control.dataset.state = saved;
        $('status').textContent = 'Statut enregistré pour ' + item.project + '.';
      } catch (error) {
        if (error.status === 401) { redirectLogin(); return; }
        control.value = saved;
        $('status').textContent = error.message || 'Impossible d’enregistrer le statut.';
      } finally {
        control.disabled = false;
      }
    });
    cell.append(control);
    return cell;
  }

  function appendRecord(item) {
    const row = element('tr');
    row.append(statusCell(item));
    for (const value of [item.contact, item.company, item.project, submissionDate(item)]) {
      row.append(element('td', value || 'Non renseigné'));
    }
    const baseHref = './commercial.html?id=' + encodeURIComponent(item.id);
    const editCell = element('td');
    const edit = element('a', 'Réponses, bilan et suivi', 'btn btn-light');
    edit.href = baseHref;
    editCell.append(edit);

    const resultsCell = element('td');
    const saved = item.revision > 0;
    const results = element(saved ? 'a' : 'button', 'Afficher les résultats', 'btn btn-light');
    if (saved) {
      results.href = baseHref + '&lecture=1';
    } else {
      results.disabled = true;
      results.title = 'Disponible après enregistrement du bilan et du suivi.';
    }
    resultsCell.append(results);
    row.append(editCell, resultsCell);
    $('records').append(row);
  }

  async function list() {
    const data = await window.qjbApi.call('commercial_list', {}, 'commercial');
    $('list').hidden = false;
    $('records').innerHTML = '';
    data.items.forEach(appendRecord);
    $('status').textContent = data.items.length ? '' : 'Aucune demande reçue.';
    if (params.get('enregistre') === '1') {
      $('status').textContent = 'Bilan et suivi enregistrés.';
      history.replaceState(null, '', './commercial.html');
    }
  }

  function answer(title, text, priority) {
    const box = element('article', undefined, 'response-card');
    box.append(element('h3', title));
    if (priority) box.append(element('span', priority, 'tag'));
    box.append(element('p', text || 'Non renseigné', 'review-text'));
    $('answers').append(box);
  }

  function select(label, values, current) {
    const s = element('select');
    s.setAttribute('aria-label', label);
    s.add(new Option('Choisir…', ''));
    values.forEach(v => s.add(new Option(v, v)));
    s.value = current || '';
    return s;
  }

  function equipmentRow(row, index, count) {
    const tr = element('tr');
    const name = element('input');
    name.setAttribute('aria-label', 'Équipement ' + index);
    name.maxLength = 250;
    name.value = row.equipment || '';
    const fields = [
      name,
      select('Question concernée ' + index, Array.from({ length: count }, (_, i) => String(i + 1)), row.question),
      select('Décision ' + index, ['Garder', 'Réduire', 'Supprimer'], row.action)
    ];
    for (const field of fields) {
      const td = element('td');
      td.append(field);
      tr.append(td);
    }
    $('equipment').append(tr);
  }

  function showSavedReview(review) {
    const summary = $('reviewSummary');
    summary.innerHTML = '';
    summary.append(element('h3', 'Bilan des équipements'));
    if (!review.bilan || !review.bilan.length) {
      summary.append(element('p', 'Aucun équipement renseigné.'));
    } else {
      for (const entry of review.bilan) {
        const question = entry.question ? 'Question ' + entry.question : '';
        summary.append(element('p', [entry.equipment, question, entry.action].filter(Boolean).join(' · ')));
      }
    }
    summary.append(element('p', review.comment || 'Aucun commentaire sur le bilan.', 'review-text'));
    summary.append(element('h3', 'Suivi après le lancement'));
    const followup = review.followup || {};
    const context = [followup.date, followup.project].filter(Boolean).join(' · ');
    if (context) summary.append(element('p', context));
    summary.append(element('p', followup.unexpected || 'Aucune observation enregistrée.', 'review-text'));
    if (currentClient.clientMessage) {
      summary.append(element('h3', 'Message visible par le client'));
      summary.append(element('p', currentClient.clientMessage, 'review-text'));
    }
    $('savedReviewPanel').hidden = false;
  }

  async function detail() {
    const client = await window.qjbApi.call('commercial_detail', { id: dossier }, 'commercial');
    currentClient = client;
    const date = submissionDate(client);
    const review = { bilan: client.bilan || [], comment: client.comment || '', followup: client.followup || {} };
    document.title = client.project + ' · Espace commercial';
    $('projectTitle').textContent = client.project;
    $('identity').textContent = [client.company, client.contact, client.clientEmail, date].filter(Boolean).join(' · ');
    const answers = client.answers || [];
    $('answers').innerHTML = '';
    answers.forEach((a, i) => answer((i + 1) + '. ' + a.title, a.answer, a.priority));
    answer('Contraintes à respecter : sécurité, budget, délai, conditions du site.', client.constraints);
    answer('Critères de bon dimensionnement', client.sizingCriteria);
    $('detail').hidden = false;
    $('status').textContent = '';
    if (params.get('lecture') === '1') {
      if (client.revision > 0) showSavedReview(review);
      else $('status').textContent = 'Le bilan et le suivi de ce projet n’ont pas encore été enregistrés.';
      return;
    }
    $('review').hidden = false;
    $('clientMessage').value = client.clientMessage || '';
    const bilan = review.bilan || [];
    $('equipment').innerHTML = '';
    for (let i = 0; i < Math.max(3, bilan.length); i++) equipmentRow(bilan[i] || {}, i + 1, answers.length);
    $('comment').value = review.comment || '';
    $('date').value = review.followup?.date || '';
    $('project').value = review.followup?.project ?? client.project;
    $('unexpected').value = review.followup?.unexpected || '';
  }

  $('review').addEventListener('input', () => { $('saveStatus').textContent = 'Modifications en attente.'; });
  $('review').addEventListener('submit', async e => {
    e.preventDefault();
    const button = e.submitter || $('review').querySelector('button[type="submit"]');
    const bilan = Array.from($('equipment').rows, tr => {
      const [equipment, question, action] = Array.from(tr.querySelectorAll('input,select'), v => v.value.trim());
      return { equipment, question, action };
    }).filter(r => r.equipment || r.question || r.action);
    const review = {
      bilan,
      comment: $('comment').value.trim(),
      followup: {
        date: $('date').value,
        project: $('project').value.trim(),
        unexpected: $('unexpected').value.trim()
      }
    };
    button.disabled = true;
    $('saveStatus').textContent = 'Enregistrement…';
    try {
      await window.qjbApi.call('commercial_review', {
        id: dossier,
        revision: currentClient.revision,
        ...review,
        clientMessage: $('clientMessage').value.trim()
      }, 'commercial');
      location.replace('./commercial.html?enregistre=1');
    } catch (error) {
      if (error.status === 401) { redirectLogin(); return; }
      $('saveStatus').textContent = error.message || 'Enregistrement impossible. Réessayez.';
    } finally {
      button.disabled = false;
    }
  });

  (dossier ? detail() : list()).catch(error => {
    if (error.status === 401) {
      redirectLogin();
      return;
    }
    $('status').textContent = error.message || 'Impossible de charger les dossiers.';
  });
});
