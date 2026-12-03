/**
 * Google Apps Script — Réception des réponses du questionnaire IMMERSION (SGSE)
 * À coller dans Extensions -> Apps Script depuis votre Google Sheet.
 */

const SHEET_NAME = "Réponses";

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

const COMMON_QUESTIONS = [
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
];

const LED_QUESTIONS = ["led_surface", "led_resolution", "led_brightness"];

const HEADSET_QUESTIONS = [
  "headset_quantity",
  "headset_constraints",
  "headset_capabilities",
];

const PROJECTOR_QUESTIONS = [
  "projector_geometry",
  "projector_image",
  "projector_availability",
];

const ALL_QUESTION_IDS = COMMON_QUESTIONS
  .concat(LED_QUESTIONS)
  .concat(HEADSET_QUESTIONS)
  .concat(PROJECTOR_QUESTIONS);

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

function buildHeaders_() {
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

  for (var j = 0; j < ALL_QUESTION_IDS.length; j++) {
    var qId = ALL_QUESTION_IDS[j];
    headers.push(qId + " réponse");
    headers.push(qId + " statut");
    headers.push(qId + " source");
    headers.push(qId + " priorité");
  }

  headers.push("Commentaires");
  headers.push("JSON brut");
  return headers;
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

    // Champ piège anti-robot (honeypot)
    if (data.website && String(data.website).trim()) {
      return jsonOut_({ ok: false, error: "La demande n’a pas pu être acceptée." });
    }

    if (data.schemaVersion !== "1.0") {
      return jsonOut_({ ok: false, error: "Version du questionnaire non prise en charge." });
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

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
    }

    if (sheet.getLastRow() === 0) {
      var headers = buildHeaders_();
      sheet.appendRow(headers);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }

    // Contrôle d'unicité sur la colonne B (SubmissionId)
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var existing = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
      for (var r = 0; r < existing.length; r++) {
        if (String(existing[r][1]).trim().toLowerCase() === submissionId.toLowerCase()) {
          return jsonOut_({
            ok: true,
            id: String(existing[r][0]),
            createdAt: existing[r][2] instanceof Date ? existing[r][2].toISOString() : String(existing[r][2]),
            alreadyRecorded: true,
          });
        }
      }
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

    for (var q = 0; q < ALL_QUESTION_IDS.length; q++) {
      var qId = ALL_QUESTION_IDS[q];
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
