/**
 * Google Apps Script — Backend complet QJB IMMERSION (SGSE)
 * Gère : comptes clients (e-mail + mot de passe salé/haché), projets, espace commercial,
 * statuts, bilans, suivi après lancement et messages visibles côté client.
 * Aucun mot de passe n'est stocké en dur dans ce script : les comptes commerciaux
 * sont configurés dans l'onglet privé « ComptesCommerciaux » de votre Google Sheet.
 */

const SHEET_PROJECTS = "Projets";
const SHEET_CLIENTS = "ComptesClients";
const SHEET_COMMERCIALS = "ComptesCommerciaux";
const SHEET_SESSIONS = "Sessions";

const CLIENT_LIFETIME_SEC = 7 * 86400;
const COMMERCIAL_LIFETIME_SEC = 8 * 3600;
const TRACKING_STATES = ["pending", "progress", "validated"];
const PRIORITIES = ["Indispensable", "Souhaitable", "Non nécessaire"];
const BILAN_ACTIONS = ["", "Garder", "Réduire", "Supprimer"];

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

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fail_(msg, status) {
  return jsonOut_({
    ok: false,
    status: status || 400,
    error: msg,
  });
}

function safeCell_(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : "";
  var text = String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) {
    return "'" + text;
  }
  return text;
}

function asIsoString_(val) {
  if (val instanceof Date) return val.toISOString();
  return String(val || "");
}

function sha256Hex_(text) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text),
    Utilities.Charset.UTF_8
  );
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    out.push(("0" + (bytes[i] & 0xff).toString(16)).slice(-2));
  }
  return out.join("");
}

function hashPassword_(password, salt) {
  var current = salt + ":" + password;
  for (var i = 0; i < 300; i++) {
    current = sha256Hex_(current);
  }
  return current;
}

function randomToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
}

function safeEqual_(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isValidEmail_(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function buildProjectHeaders_() {
  var headers = [
    "id",
    "client_id",
    "client_email",
    "created_at",
    "project",
    "company",
    "contact",
    "status",
    "revision",
    "client_message",
    "constraints",
    "sizing_criteria",
  ];
  for (var i = 0; i < QJB_QUESTION_TITLES.length; i++) {
    headers.push(QJB_QUESTION_TITLES[i] + " — Réponse");
    headers.push(QJB_QUESTION_TITLES[i] + " — Importance");
  }
  headers.push("bilan_summary");
  headers.push("comment");
  headers.push("followup_date");
  headers.push("followup_project");
  headers.push("followup_unexpected");
  headers.push("form_json");
  headers.push("review_json");
  return headers;
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sheet;
}

function ensureAllSheets_(ss) {
  ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  ensureSheet_(ss, SHEET_CLIENTS, ["id", "email", "salt", "password_hash", "created_at"]);
  ensureSheet_(ss, SHEET_COMMERCIALS, ["email", "salt", "password_hash", "mot_de_passe_temporaire"]);
  ensureSheet_(ss, SHEET_SESSIONS, ["token_hash", "role", "account_id", "email", "expires_at"]);
}

/** Fonction utilitaire exécutable manuellement depuis l'éditeur Apps Script. */
function initialiserFeuilles() {
  ensureAllSheets_(SpreadsheetApp.getActiveSpreadsheet());
}

function createSession_(ss, role, accountId, email, lifetimeSec) {
  var sheet = ensureSheet_(ss, SHEET_SESSIONS, ["token_hash", "role", "account_id", "email", "expires_at"]);
  var now = Math.floor(Date.now() / 1000);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (var i = rows.length - 1; i >= 0; i--) {
      if (Number(rows[i][4]) <= now) {
        sheet.deleteRow(i + 2);
      }
    }
  }
  var token = randomToken_();
  sheet.appendRow([sha256Hex_(token), role, accountId, email, now + lifetimeSec]);
  return token;
}

function verifySession_(ss, token, expectedRole) {
  if (!token || typeof token !== "string" || token.length < 32) return null;
  var sheet = ensureSheet_(ss, SHEET_SESSIONS, ["token_hash", "role", "account_id", "email", "expires_at"]);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;
  var target = sha256Hex_(token);
  var now = Math.floor(Date.now() / 1000);
  var rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === target && String(rows[i][1]) === expectedRole) {
      if (Number(rows[i][4]) > now) {
        return {
          accountId: String(rows[i][2]),
          email: String(rows[i][3]),
        };
      }
      return null;
    }
  }
  return null;
}

function deleteSession_(ss, token) {
  if (!token || typeof token !== "string") return;
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  if (!sheet || sheet.getLastRow() <= 1) return;
  var target = sha256Hex_(token);
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) === target) {
      sheet.deleteRow(i + 2);
    }
  }
}

function handleClientRegister_(data, ss) {
  var email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  var password = typeof data.password === "string" ? data.password : "";
  if (!isValidEmail_(email) || password.length < 12 || password.length > 128) {
    return fail_("Saisissez une adresse e-mail valide et un mot de passe de 12 caractères minimum.", 400);
  }
  var sheet = ensureSheet_(ss, SHEET_CLIENTS, ["id", "email", "salt", "password_hash", "created_at"]);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var existing = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
    for (var i = 0; i < existing.length; i++) {
      if (String(existing[i][0]).trim().toLowerCase() === email) {
        return fail_("Cette adresse e-mail est déjà associée à un compte.", 409);
      }
    }
  }
  var id = Utilities.getUuid();
  var salt = Utilities.getUuid().replace(/-/g, "");
  var hash = hashPassword_(password, salt);
  sheet.appendRow([id, safeCell_(email), salt, hash, new Date().toISOString()]);
  var token = createSession_(ss, "client", id, email, CLIENT_LIFETIME_SEC);
  return jsonOut_({ ok: true, token: token, email: email });
}

function handleClientLogin_(data, ss) {
  var email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  var password = typeof data.password === "string" ? data.password : "";
  if (!isValidEmail_(email) || password.length < 12 || password.length > 128) {
    return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
  }
  var sheet = ensureSheet_(ss, SHEET_CLIENTS, ["id", "email", "salt", "password_hash", "created_at"]);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
  }
  var rows = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).trim().toLowerCase() === email) {
      var salt = String(rows[i][2]);
      var expectedHash = String(rows[i][3]);
      var actualHash = hashPassword_(password, salt);
      if (safeEqual_(actualHash, expectedHash)) {
        var id = String(rows[i][0]);
        var token = createSession_(ss, "client", id, email, CLIENT_LIFETIME_SEC);
        return jsonOut_({ ok: true, token: token, email: email });
      }
      return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
    }
  }
  return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
}

function handleClientProjects_(data, ss) {
  var session = verifySession_(ss, data.token, "client");
  if (!session) return fail_("Connectez-vous à votre espace client.", 401);

  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var items = [];
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var rows = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
    for (var i = rows.length - 1; i >= 0; i--) {
      if (String(rows[i][1]) === session.accountId) {
        items.push({
          project: String(rows[i][4]),
          created_at: asIsoString_(rows[i][3]),
          status: String(rows[i][7] || "pending"),
          client_message: String(rows[i][9] || ""),
        });
      }
    }
  }
  return jsonOut_({ ok: true, username: session.email, items: items });
}

function handleSubmitProject_(data, ss) {
  var session = verifySession_(ss, data.token, "client");
  if (!session) return fail_("Connectez-vous à votre espace client.", 401);

  var projectId = typeof data.id === "string" ? data.id.trim() : "";
  var project = typeof data.project === "string" ? data.project.trim() : "";
  var company = typeof data.company === "string" ? data.company.trim() : "";
  var contact = typeof data.contact === "string" ? data.contact.trim() : "";
  var constraints = typeof data.constraints === "string" ? data.constraints.trim() : "";
  var sizingCriteria = typeof data.sizingCriteria === "string" ? data.sizingCriteria.trim() : "";

  if (!projectId || projectId.length > 64 || data.consent !== true ||
      !project || project.length > 250 ||
      !company || company.length > 250 ||
      !contact || contact.length > 250 ||
      !constraints || constraints.length > 4000 ||
      !sizingCriteria || sizingCriteria.length > 4000) {
    return fail_("Veuillez vérifier les champs du questionnaire.", 400);
  }

  if (!Array.isArray(data.answers) || data.answers.length !== 10) {
    return fail_("Les 10 réponses au questionnaire sont requises.", 400);
  }

  var cleanAnswers = [];
  for (var a = 0; a < 10; a++) {
    var item = data.answers[a];
    if (!item || typeof item !== "object" ||
        typeof item.title !== "string" || !item.title.trim() || item.title.length > 120 ||
        typeof item.answer !== "string" || !item.answer.trim() || item.answer.length > 4000 ||
        PRIORITIES.indexOf(item.priority) === -1) {
      return fail_("Veuillez compléter toutes les questions et leur importance.", 400);
    }
    cleanAnswers.push({
      title: item.title.trim(),
      answer: item.answer.trim(),
      priority: item.priority,
    });
  }

  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var r = 0; r < existing.length; r++) {
      if (String(existing[r][0]) === projectId) {
        if (String(existing[r][1]) === session.accountId) {
          return jsonOut_({ ok: true, saved: true });
        }
        return fail_("Veuillez ouvrir un nouveau questionnaire.", 409);
      }
    }
  }

  var createdAt = new Date().toISOString();
  var formJson = JSON.stringify({
    constraints: constraints,
    sizingCriteria: sizingCriteria,
    answers: cleanAnswers,
    consent: true,
  });

  var row = [
    projectId,
    session.accountId,
    safeCell_(session.email),
    createdAt,
    safeCell_(project),
    safeCell_(company),
    safeCell_(contact),
    "pending",
    0,
    "",
    safeCell_(constraints),
    safeCell_(sizingCriteria),
  ];

  for (var q = 0; q < 10; q++) {
    row.push(safeCell_(cleanAnswers[q].answer));
    row.push(safeCell_(cleanAnswers[q].priority));
  }

  row.push("", "", "", "", "", formJson, "{}");
  sheet.appendRow(row);
  return jsonOut_({ ok: true, saved: true });
}

function handleCommercialLogin_(data, ss) {
  var email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  var password = typeof data.password === "string" ? data.password : "";
  if (!email || !password) {
    return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
  }

  var sheet = ensureSheet_(ss, SHEET_COMMERCIALS, ["email", "salt", "password_hash", "mot_de_passe_temporaire"]);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return fail_("Aucun compte commercial configuré dans l’onglet ComptesCommerciaux.", 401);
  }

  var rows = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === email) {
      var salt = String(rows[i][1] || "");
      var storedHash = String(rows[i][2] || "");
      var tempPlain = String(rows[i][3] || "");

      var authenticated = false;
      if (tempPlain && safeEqual_(password, tempPlain)) {
        // Premier login ou réinitialisation : hachage automatique puis effacement du mot de passe en clair.
        var newSalt = Utilities.getUuid().replace(/-/g, "");
        var newHash = hashPassword_(password, newSalt);
        sheet.getRange(i + 2, 2, 1, 3).setValues([[newSalt, newHash, ""]]);
        authenticated = true;
      } else if (salt && storedHash && safeEqual_(hashPassword_(password, salt), storedHash)) {
        authenticated = true;
      }

      if (authenticated) {
        var token = createSession_(ss, "commercial", "staff:" + email, email, COMMERCIAL_LIFETIME_SEC);
        return jsonOut_({ ok: true, token: token });
      }
      return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
    }
  }
  return fail_("Adresse e-mail ou mot de passe incorrect.", 401);
}

function handleCommercialList_(data, ss) {
  var session = verifySession_(ss, data.token, "commercial");
  if (!session) return fail_("Reconnectez-vous à l’espace commercial.", 401);

  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var items = [];
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var rows = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
    for (var i = rows.length - 1; i >= 0; i--) {
      items.push({
        id: String(rows[i][0]),
        created_at: asIsoString_(rows[i][3]),
        project: String(rows[i][4]),
        company: String(rows[i][5]),
        contact: String(rows[i][6]),
        status: String(rows[i][7] || "pending"),
        revision: Number(rows[i][8]) || 0,
      });
    }
  }
  return jsonOut_({ ok: true, items: items });
}

function findProjectRow_(sheet, projectId) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === projectId) return i + 2;
  }
  return -1;
}

function handleCommercialDetail_(data, ss) {
  var session = verifySession_(ss, data.token, "commercial");
  if (!session) return fail_("Reconnectez-vous à l’espace commercial.", 401);

  var projectId = typeof data.id === "string" ? data.id.trim() : "";
  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var rowNum = findProjectRow_(sheet, projectId);
  if (rowNum === -1) return fail_("Fiche introuvable.", 404);

  var r = sheet.getRange(rowNum, 1, 1, 39).getValues()[0];
  var formObj = {};
  var reviewObj = {};
  try { formObj = JSON.parse(String(r[37] || "{}")); } catch (e) {}
  try { reviewObj = JSON.parse(String(r[38] || "{}")); } catch (e) {}

  return jsonOut_({
    ok: true,
    id: String(r[0]),
    clientEmail: String(r[2] || ""),
    createdAt: asIsoString_(r[3]),
    project: String(r[4]),
    company: String(r[5]),
    contact: String(r[6]),
    commercialStatus: String(r[7] || "pending"),
    revision: Number(r[8]) || 0,
    clientMessage: String(r[9] || ""),
    constraints: formObj.constraints || String(r[10] || ""),
    sizingCriteria: formObj.sizingCriteria || String(r[11] || ""),
    answers: Array.isArray(formObj.answers) ? formObj.answers : [],
    bilan: Array.isArray(reviewObj.bilan) ? reviewObj.bilan : [],
    comment: reviewObj.comment || "",
    followup: reviewObj.followup || {},
  });
}

function handleCommercialStatus_(data, ss) {
  var session = verifySession_(ss, data.token, "commercial");
  if (!session) return fail_("Reconnectez-vous à l’espace commercial.", 401);

  var projectId = typeof data.id === "string" ? data.id.trim() : "";
  var nextStatus = data.status;
  var prevStatus = data.previous;
  if (TRACKING_STATES.indexOf(nextStatus) === -1 || TRACKING_STATES.indexOf(prevStatus) === -1) {
    return fail_("Données invalides.", 400);
  }

  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var rowNum = findProjectRow_(sheet, projectId);
  if (rowNum === -1) return fail_("Fiche introuvable.", 404);

  var currentStatus = String(sheet.getRange(rowNum, 8).getValue() || "pending");
  if (currentStatus !== prevStatus) {
    return fail_("Le statut a changé. Rechargez la liste.", 409);
  }
  sheet.getRange(rowNum, 8).setValue(nextStatus);
  return jsonOut_({ ok: true, saved: true });
}

function handleCommercialReview_(data, ss) {
  var session = verifySession_(ss, data.token, "commercial");
  if (!session) return fail_("Reconnectez-vous à l’espace commercial.", 401);

  var projectId = typeof data.id === "string" ? data.id.trim() : "";
  var revision = data.revision;
  var comment = typeof data.comment === "string" ? data.comment : "";
  var clientMessage = typeof data.clientMessage === "string" ? data.clientMessage : "";
  var followup = data.followup && typeof data.followup === "object" ? data.followup : null;
  var bilan = Array.isArray(data.bilan) ? data.bilan : null;

  if (!Number.isSafeInteger(revision) || revision < 0 || !bilan || bilan.length > 100 ||
      comment.length > 4000 || clientMessage.length > 4000 || !followup ||
      typeof followup.project !== "string" || followup.project.length > 250 ||
      typeof followup.unexpected !== "string" || followup.unexpected.length > 4000 ||
      typeof followup.date !== "string" || !/^(?:\d{4}-\d{2}-\d{2})?$/.test(followup.date)) {
    return fail_("Données invalides.", 400);
  }

  var cleanBilan = [];
  for (var i = 0; i < bilan.length; i++) {
    var b = bilan[i];
    if (!b || typeof b !== "object" ||
        typeof b.equipment !== "string" || b.equipment.length > 250 ||
        typeof b.question !== "string" || !/^(?:[1-9]|10)?$/.test(b.question) ||
        BILAN_ACTIONS.indexOf(b.action) === -1) {
      return fail_("Bilan des équipements invalide.", 400);
    }
    cleanBilan.push({
      equipment: b.equipment.trim(),
      question: b.question.trim(),
      action: b.action,
    });
  }

  var sheet = ensureSheet_(ss, SHEET_PROJECTS, buildProjectHeaders_());
  var rowNum = findProjectRow_(sheet, projectId);
  if (rowNum === -1) return fail_("Fiche introuvable.", 404);

  var currentRev = Number(sheet.getRange(rowNum, 9).getValue()) || 0;
  if (currentRev !== revision) {
    return fail_("Cette fiche a été modifiée. Rechargez-la.", 409);
  }

  var reviewObj = {
    bilan: cleanBilan,
    comment: comment,
    followup: {
      date: followup.date,
      project: followup.project.trim(),
      unexpected: followup.unexpected.trim(),
    },
    reviewSavedAt: new Date().toISOString(),
  };

  var bilanSummary = cleanBilan
    .map(function (item) {
      return (item.equipment || "Équipement") +
        (item.question ? " (Q" + item.question + ")" : "") +
        (item.action ? " : " + item.action : "");
    })
    .join("\n");

  sheet.getRange(rowNum, 9, 1, 2).setValues([[revision + 1, safeCell_(clientMessage)]]);
  sheet.getRange(rowNum, 33, 1, 5).setValues([[
    safeCell_(bilanSummary),
    safeCell_(comment),
    safeCell_(reviewObj.followup.date),
    safeCell_(reviewObj.followup.project),
    safeCell_(reviewObj.followup.unexpected),
  ]]);
  sheet.getRange(rowNum, 39).setValue(JSON.stringify(reviewObj));

  return jsonOut_({ ok: true, saved: true });
}

function doGet() {
  return jsonOut_({
    ok: true,
    service: "immersion-questionnaire",
    version: "3.0-full",
    status: "ready",
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return fail_("Corps de requête manquant.", 400);
    }

    var data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return fail_("Format JSON invalide.", 400);
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return fail_("Requête invalide.", 400);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = typeof data.action === "string" ? data.action : "";

    if (action === "client_register") return handleClientRegister_(data, ss);
    if (action === "client_login") return handleClientLogin_(data, ss);
    if (action === "client_logout") { deleteSession_(ss, data.token); return jsonOut_({ ok: true }); }
    if (action === "client_projects") return handleClientProjects_(data, ss);
    if (action === "submit_project") return handleSubmitProject_(data, ss);

    if (action === "commercial_login") return handleCommercialLogin_(data, ss);
    if (action === "commercial_logout") { deleteSession_(ss, data.token); return jsonOut_({ ok: true }); }
    if (action === "commercial_list") return handleCommercialList_(data, ss);
    if (action === "commercial_detail") return handleCommercialDetail_(data, ss);
    if (action === "commercial_status") return handleCommercialStatus_(data, ss);
    if (action === "commercial_review") return handleCommercialReview_(data, ss);

    return fail_("Action inconnue.", 404);
  } catch (err) {
    return fail_("Erreur interne (" + (err && err.message ? err.message : String(err)) + ").", 500);
  } finally {
    SpreadsheetApp.flush();
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // Ignoré si le verrou n'était pas détenu
    }
  }
}
