/**
 * Google Apps Script — Réception des réponses du questionnaire QJB IMMERSION (SGSE)
 * Prend en charge le format QJB (schemaVersion "qjb-2.0") ainsi que le format antérieur ("1.0").
 */

const QJB_SHEET_NAME = "Réponses QJB";
const LEGACY_SHEET_NAME = "Réponses";

const QJB_QUESTION_TITLES = [
  "Q1 Usage principal",
  "Q2 Utilisateurs",
  "Q3 Niveau de détail",
  "Q4 Conditions de la salle",
  "Q5 Disponibilité",
  "Q6 Intensité d’usage",
  "Q7 Matériel existant",
  "Q8 Compatibilité",
  "Q9 Maintenance",
  "Q10 Alternative",
];

const ROLE_LABELS = {
  commercial: "Technico-commercial",
  bureau_etudes: "Bureau d’études",
  achats: "Achats",
  direction: "Direction / pilotage",
  autre: "Autre fonction",
};

const FAMILY_LABELS = {
  led: "Tuiles LED",
  headsets: "Casques immersifs",
  projectors: "Vidéoprojecteurs",
  other: "Autre matériel / famille à préciser",
};

const DOCUMENT_KEYS = [
  "specification",
  "bill_of_materials",
  "emission_factors",
  "supplier_carbon",
];

const DOCUMENT_LABELS = {
  specification: "Cahier des charges / critères techniques",
  bill_of_materials: "Nomenclature / configuration matérielle",
  emission_factors: "Fichier de calcul / facteurs d’émission",
  supplier_carbon: "Fiches carbone fournisseurs",
};

const DOCUMENT_STATUS_LABELS = {
  available: "Disponible",
  requested: "Demandé / en attente",
  unavailable: "Indisponible",
  unknown: "À vérifier",
};

const ANSWER_STATUS_LABELS = {
  confirmed: "Confirmé",
  to_confirm: "À confirmer",
  unknown: "Inconnu à ce stade",
  not_applicable: "Non applicable (à justifier)",
};

const PRIORITY_LABELS = {
  essential: "Indispensable",
  desired: "Souhaité / option",
  unknown: "À arbitrer",
};

const ALL_LEGACY_QUESTION_IDS = [
  "usage",
  "users",
  "performance",
  "operating_time",
  "site_constraints",
  "reuse",
  "availability",
  "provenance",
  "options",
  "validation",
  "led_surface",
  "led_resolution",
  "led_brightness",
  "headset_quantity",
  "headset_constraints",
  "headset_capabilities",
  "projector_geometry",
  "projector_image",
  "projector_availability",
];

function safeCell_(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : "";
  var text = String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) {
    return "'" + text;
  }
  return text;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function buildQjbHeaders_() {
  var headers = [
    "Identifiant",
    "SubmissionId",
    "Date",
    "Projet",
    "Entreprise / organisation",
    "Contact",
    "E-mail",
    "Critère de bon dimensionnement",
  ];

  for (var i = 0; i < QJB_QUESTION_TITLES.length; i++) {
    var title = QJB_QUESTION_TITLES[i];
    headers.push(title + " — Réponse");
    headers.push(title + " — Importance");
  }

  headers.push("Bilan des équipements");
  headers.push("Suivi — Date");
  headers.push("Suivi — Projet");
  headers.push("Suivi — Ce qui n’avait pas été prévu");
  headers.push("JSON brut");
  return headers;
}

function buildLegacyHeaders_() {
  var headers = [
    "Identifiant",
    "SubmissionId",
    "Date (UTC)",
    "Code projet",
    "Fonction",
    "Familles",
    "Utilisateurs simultanés",
    "Nombre de casques",
    "Heures / an",
    "Durée (années)",
  ];

  for (var i = 0; i < DOCUMENT_KEYS.length; i++) {
    var docKey = DOCUMENT_KEYS[i];
    headers.push("Document : " + (DOCUMENT_LABELS[docKey] || docKey));
  }

  for (var j = 0; j < ALL_LEGACY_QUESTION_IDS.length; j++) {
    var qId = ALL_LEGACY_QUESTION_IDS[j];
    headers.push(qId + " réponse");
    headers.push(qId + " statut");
    headers.push(qId + " source");
    headers.push(qId + " priorité");
  }

  headers.push("Commentaires");
  headers.push("JSON brut");
  return headers;
}

function findDuplicateSubmission_(sheet, submissionId) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;
  var existing = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  var target = submissionId.toLowerCase();
  for (var r = 0; r < existing.length; r++) {
    if (String(existing[r][1]).trim().toLowerCase() === target) {
      return {
        ok: true,
        id: String(existing[r][0]),
        createdAt: existing[r][2] instanceof Date ? existing[r][2].toISOString() : String(existing[r][2]),
        alreadyRecorded: true,
      };
    }
  }
  return null;
}

function handleQjbPost_(data, ss) {
  var submissionId = typeof data.submissionId === "string" && data.submissionId.trim()
    ? data.submissionId.trim()
    : (data.id !== undefined ? String(data.id) : Utilities.getUuid());

  var project = typeof data.project === "string" ? data.project.trim() : "";
  var company = typeof data.company === "string" ? data.company.trim() : "";
  var contact = typeof data.contact === "string" ? data.contact.trim() : "";
  var email = typeof data.email === "string" ? data.email.trim() : "";
  var sizingCriteria = typeof data.sizingCriteria === "string" ? data.sizingCriteria.trim() : "";

  if (!project || !company || !contact || !email || !sizingCriteria) {
    return jsonOut_({ ok: false, error: "Informations obligatoires du projet manquantes." });
  }

  if (!Array.isArray(data.answers) || data.answers.length !== 10) {
    return jsonOut_({ ok: false, error: "Les 10 réponses au questionnaire sont requises." });
  }

  var sheet = ss.getSheetByName(QJB_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(QJB_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    var headers = buildQjbHeaders_();
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }

  var duplicate = findDuplicateSubmission_(sheet, submissionId);
  if (duplicate) {
    return jsonOut_(duplicate);
  }

  var id = Utilities.getUuid();
  var createdAt = new Date().toISOString();
  var displayDate = typeof data.date === "string" && data.date.trim() ? data.date.trim() : createdAt;

  var row = [
    id,
    safeCell_(submissionId),
    safeCell_(displayDate),
    safeCell_(project),
    safeCell_(company),
    safeCell_(contact),
    safeCell_(email),
    safeCell_(sizingCriteria),
  ];

  for (var i = 0; i < 10; i++) {
    var item = data.answers[i] && typeof data.answers[i] === "object" ? data.answers[i] : {};
    row.push(safeCell_(item.answer || ""));
    row.push(safeCell_(item.priority || ""));
  }

  var bilanText = "";
  if (Array.isArray(data.bilan) && data.bilan.length > 0) {
    bilanText = data.bilan
      .map(function (b) {
        if (!b || typeof b !== "object") return "";
        var eq = b.equipment ? String(b.equipment).trim() : "Équipement non précisé";
        var qn = b.question ? "Q" + String(b.question).trim() : "Q—";
        var act = b.action ? String(b.action).trim() : "Action non choisie";
        return eq + " (" + qn + " : " + act + ")";
      })
      .filter(Boolean)
      .join("\n");
  }
  row.push(safeCell_(bilanText));

  var followup = data.followup && typeof data.followup === "object" ? data.followup : {};
  row.push(safeCell_(followup.date || ""));
  row.push(safeCell_(followup.project || ""));
  row.push(safeCell_(followup.unexpected || ""));
  row.push(safeCell_(JSON.stringify(data)));

  sheet.appendRow(row);

  return jsonOut_({
    ok: true,
    id: id,
    createdAt: createdAt,
  });
}

function handleLegacyPost_(data, ss) {
  if (data.website && String(data.website).trim()) {
    return jsonOut_({ ok: false, error: "La demande n’a pas pu être acceptée." });
  }

  var submissionId = typeof data.submissionId === "string" ? data.submissionId.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)) {
    return jsonOut_({ ok: false, error: "Identifiant d’envoi invalide." });
  }

  var projectCode = typeof data.projectCode === "string" ? data.projectCode.trim() : "";
  if (projectCode.length < 3 || projectCode.length > 80) {
    return jsonOut_({ ok: false, error: "Code projet invalide (3 à 80 caractères requis)." });
  }

  var respondentRole = typeof data.respondentRole === "string" ? data.respondentRole : "";
  if (!Object.prototype.hasOwnProperty.call(ROLE_LABELS, respondentRole)) {
    return jsonOut_({ ok: false, error: "Fonction du répondant invalide." });
  }

  if (!Array.isArray(data.families) || data.families.length === 0) {
    return jsonOut_({ ok: false, error: "Sélectionnez au moins une famille de matériel." });
  }
  var validFamilies = [];
  for (var f = 0; f < data.families.length; f++) {
    var fam = data.families[f];
    if (!Object.prototype.hasOwnProperty.call(FAMILY_LABELS, fam)) {
      return jsonOut_({ ok: false, error: "Famille de matériel invalide." });
    }
    validFamilies.push(fam);
  }

  if (data.consent !== true) {
    return jsonOut_({ ok: false, error: "La confirmation de lecture et d’envoi est requise." });
  }

  var sheet = ss.getSheetByName(LEGACY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LEGACY_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    var headers = buildLegacyHeaders_();
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }

  var duplicate = findDuplicateSubmission_(sheet, submissionId);
  if (duplicate) {
    return jsonOut_(duplicate);
  }

  var id = Utilities.getUuid();
  var createdAt = new Date().toISOString();
  var familiesText = validFamilies
    .map(function (key) { return FAMILY_LABELS[key] || key; })
    .join(", ");

  var metrics = data.metrics && typeof data.metrics === "object" ? data.metrics : {};
  var docs = data.documents && typeof data.documents === "object" ? data.documents : {};
  var answers = data.answers && typeof data.answers === "object" ? data.answers : {};

  var row = [
    id,
    submissionId,
    createdAt,
    safeCell_(projectCode),
    safeCell_(ROLE_LABELS[respondentRole] || respondentRole),
    safeCell_(familiesText),
    safeCell_(metrics.simultaneousUsers),
    safeCell_(metrics.headsetCount),
    safeCell_(metrics.hoursPerYear),
    safeCell_(metrics.lifetimeYears),
  ];

  for (var d = 0; d < DOCUMENT_KEYS.length; d++) {
    var docKey = DOCUMENT_KEYS[d];
    var docStatus = docs[docKey] || "unknown";
    row.push(safeCell_(DOCUMENT_STATUS_LABELS[docStatus] || docStatus));
  }

  for (var q = 0; q < ALL_LEGACY_QUESTION_IDS.length; q++) {
    var qId = ALL_LEGACY_QUESTION_IDS[q];
    var ans = answers[qId] && typeof answers[qId] === "object" ? answers[qId] : null;
    if (!ans) {
      row.push("", "", "", "");
    } else {
      var ansStatus = ans.status || "unknown";
      var ansPriority = ans.priority || "";
      row.push(safeCell_(ans.text || ""));
      row.push(safeCell_(ANSWER_STATUS_LABELS[ansStatus] || ansStatus));
      row.push(safeCell_(ans.source || ""));
      row.push(safeCell_(ansPriority ? (PRIORITY_LABELS[ansPriority] || ansPriority) : ""));
    }
  }

  row.push(safeCell_(data.comments || ""));

  var cleanPayload = {};
  for (var k in data) {
    if (Object.prototype.hasOwnProperty.call(data, k) && k !== "website") {
      cleanPayload[k] = data[k];
    }
  }
  row.push(safeCell_(JSON.stringify(cleanPayload)));

  sheet.appendRow(row);

  return jsonOut_({
    ok: true,
    id: id,
    createdAt: createdAt,
  });
}

function doGet() {
  return jsonOut_({
    ok: true,
    service: "immersion-questionnaire",
    status: "ready",
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: "Corps de requête manquant." });
    }

    var data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonOut_({ ok: false, error: "Format JSON invalide." });
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonOut_({ ok: false, error: "Données de questionnaire invalides." });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (data.schemaVersion === "qjb-2.0") {
      return handleQjbPost_(data, ss);
    }

    if (data.schemaVersion === "1.0") {
      return handleLegacyPost_(data, ss);
    }

    return jsonOut_({ ok: false, error: "Version du questionnaire non prise en charge." });
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: "Erreur interne lors de l’enregistrement (" + (err && err.message ? err.message : String(err)) + ").",
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // Ignoré si le verrou n'était pas détenu
    }
  }
}
