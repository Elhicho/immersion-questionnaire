export const QUESTIONNAIRE_VERSION = "1.0" as const;

export type Family = "led" | "headsets" | "projectors" | "other";
export type AnswerStatus = "confirmed" | "to_confirm" | "unknown" | "not_applicable";
export type Priority = "essential" | "desired" | "unknown";
export type RespondentRole = "commercial" | "bureau_etudes" | "achats" | "direction" | "autre";
export type DocumentKey = "specification" | "bill_of_materials" | "emission_factors" | "supplier_carbon";
export type DocumentStatus = "available" | "requested" | "unavailable" | "unknown";
export type Answer = { text: string; status: AnswerStatus; source: string; priority?: Priority };
export type Question = {
  id: string;
  label: string;
  hint: string;
  section: "common" | "led" | "headsets" | "projectors";
  hasPriority: boolean;
};

export type SurveyPayload = {
  schemaVersion: typeof QUESTIONNAIRE_VERSION;
  submissionId: string;
  projectCode: string;
  respondentRole: RespondentRole;
  families: Family[];
  answers: Record<string, Answer>;
  metrics: {
    simultaneousUsers: number | null;
    headsetCount: number | null;
    hoursPerYear: number | null;
    lifetimeYears: number | null;
  };
  documents: Record<DocumentKey, DocumentStatus>;
  comments: string;
  consent: boolean;
  website?: string;
};

export type ResponseRecord = {
  id: string;
  createdAt: string;
  projectCode: string;
  respondentRole: RespondentRole;
  families: Family[];
  payload: SurveyPayload;
  reviewStatus: "new" | "reviewed";
  note: string;
};

export const ROLE_LABELS: Record<RespondentRole, string> = {
  commercial: "Technico-commercial",
  bureau_etudes: "Bureau d’études",
  achats: "Achats",
  direction: "Direction / pilotage",
  autre: "Autre fonction",
};
export const FAMILY_LABELS: Record<Family, string> = {
  led: "Tuiles LED",
  headsets: "Casques immersifs",
  projectors: "Vidéoprojecteurs",
  other: "Autre matériel / famille à préciser",
};
export const DOCUMENT_LABELS: Record<DocumentKey, string> = {
  specification: "Cahier des charges / critères techniques",
  bill_of_materials: "Nomenclature / configuration matérielle",
  emission_factors: "Fichier de calcul / facteurs d’émission",
  supplier_carbon: "Fiches carbone fournisseurs",
};
export const ANSWER_STATUS_LABELS: Record<AnswerStatus, string> = {
  confirmed: "Confirmé",
  to_confirm: "À confirmer",
  unknown: "Inconnu à ce stade",
  not_applicable: "Non applicable (à justifier)",
};
export const PRIORITY_LABELS: Record<Priority, string> = {
  essential: "Indispensable",
  desired: "Souhaité / option",
  unknown: "À arbitrer",
};
export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  available: "Disponible",
  requested: "Demandé / en attente",
  unavailable: "Indisponible",
  unknown: "À vérifier",
};
export const ROLE_KEYS = Object.keys(ROLE_LABELS) as RespondentRole[];
export const FAMILY_KEYS = Object.keys(FAMILY_LABELS) as Family[];
export const DOCUMENT_KEYS = Object.keys(DOCUMENT_LABELS) as DocumentKey[];
export const ANSWER_STATUSES = Object.keys(ANSWER_STATUS_LABELS) as AnswerStatus[];
export const DOCUMENT_STATUSES = Object.keys(DOCUMENT_STATUS_LABELS) as DocumentStatus[];
export const PRIORITIES = Object.keys(PRIORITY_LABELS) as Priority[];
export const ROLES = ROLE_KEYS.map((id) => ({ id, value: id, label: ROLE_LABELS[id] }));
export const FAMILIES = FAMILY_KEYS.map((id) => ({ id, value: id, label: FAMILY_LABELS[id] }));

export const COMMON_QUESTIONS: Question[] = [
  { id: "usage", section: "common", hasPriority: false, label: "Quel service le dispositif doit-il rendre ?", hint: "Décrivez une situation d’usage et ce qui permettra de constater sa réussite : tâche, public et résultat attendu." },
  { id: "users", section: "common", hasPriority: false, label: "Qui utilisera le dispositif, et combien de personnes en même temps ?", hint: "Distinguez utilisateurs simultanés, taille d’un groupe et rotations. Indiquez les besoins d’accompagnement ou d’accessibilité." },
  { id: "performance", section: "common", hasPriority: true, label: "Quelles performances sont réellement nécessaires ?", hint: "Précisez les seuils justifiés par l’usage : détail à voir, interaction, précision, latence ou qualité visuelle. Séparez minimum requis et préférence." },
  { id: "operating_time", section: "common", hasPriority: false, label: "À quelle fréquence et pendant combien de temps le dispositif sera-t-il utilisé ?", hint: "Précisez séances, heures, jours, veille et durée de service envisagée. Une durée inconnue reste inconnue, elle ne vaut pas zéro." },
  { id: "site_constraints", section: "common", hasPriority: true, label: "Quelles contraintes du site doivent être respectées ?", hint: "Dimensions, lumière ambiante, implantation, alimentation, ventilation, sécurité, bruit et contraintes d’installation : indiquez celles qui sont établies." },
  { id: "reuse", section: "common", hasPriority: false, label: "Quels équipements peuvent être conservés, réemployés ou mis à niveau ?", hint: "Identifiez les matériels existants et leur état, les compatibilités à vérifier et les limites. Le réemploi ne se décide pas sans vérification technique." },
  { id: "availability", section: "common", hasPriority: true, label: "Quel niveau de disponibilité et de maintenance est attendu ?", hint: "Précisez les interruptions acceptables, délais d’intervention, pièces de secours, recharge et continuité de service à justifier." },
  { id: "provenance", section: "common", hasPriority: true, label: "Quelles exigences de provenance, de traçabilité ou de souveraineté sont formulées ?", hint: "Citez l’exigence et sa source. Distinguez pays de la marque, fournisseur, lieu de fabrication et traitement des données ; aucun de ces éléments ne constitue seul un facteur carbone." },
  { id: "options", section: "common", hasPriority: true, label: "Quelles options peuvent être distinguées du socle indispensable ?", hint: "Expliquez ce qui serait ajouté et pour quel usage. Signalez les variantes à examiner en conservant le même service attendu." },
  { id: "validation", section: "common", hasPriority: false, label: "Quelle fonction valide le besoin et les arbitrages ?", hint: "Indiquez une fonction ou une instance, sans coordonnées personnelles, et les points restant à valider entre client, commerce et bureau d’études." },
];

export const LED_QUESTIONS: Question[] = [
  { id: "led_surface", section: "led", hasPriority: true, label: "Quelle surface d’image utile et quelle distance de vision sont nécessaires ?", hint: "Décrivez dimensions utiles, positions du public et recul. Justifiez la surface par l’usage plutôt que par l’espace disponible seulement." },
  { id: "led_resolution", section: "led", hasPriority: true, label: "Quels détails doivent être lisibles sur le mur LED ?", hint: "Précisez les contenus, textes, détails, résolution et pas de pixel à justifier en fonction de la distance et des tâches." },
  { id: "led_brightness", section: "led", hasPriority: true, label: "Quelles conditions lumineuses et quelle luminosité sont requises ?", hint: "Décrivez lumière ambiante, possibilités d’occultation, modes d’exploitation et contraintes de confort visuel. Aucun seuil universel n’est imposé." },
];
export const HEADSET_QUESTIONS: Question[] = [
  { id: "headset_quantity", section: "headsets", hasPriority: true, label: "Comment le nombre de casques est-il justifié ?", hint: "Distinguez simultanéité, rotation, recharge, hygiène et secours. Un écart avec les utilisateurs simultanés appelle une justification, pas une conclusion de surdimensionnement." },
  { id: "headset_constraints", section: "headsets", hasPriority: true, label: "Quelles contraintes de confort, de sécurité et d’accessibilité faut-il traiter ?", hint: "Précisez durée des séances, lunettes, mobilité, accompagnement, espace de déplacement, nettoyage et profils d’utilisateurs." },
  { id: "headset_capabilities", section: "headsets", hasPriority: true, label: "Quelles capacités des casques sont indispensables à l’application ?", hint: "Précisez autonomie, suivi, contrôleurs, résolution, calcul déporté ou embarqué, réseau et compatibilité logicielle. Distinguez requis et souhaité." },
];
export const PROJECTOR_QUESTIONS: Question[] = [
  { id: "projector_geometry", section: "projectors", hasPriority: true, label: "Quelle géométrie de projection et quelle implantation sont nécessaires ?", hint: "Dimensions d’image, recul, optiques, surfaces, positions des utilisateurs et zones d’ombre doivent guider le nombre et l’implantation des projecteurs." },
  { id: "projector_image", section: "projectors", hasPriority: true, label: "Quelle qualité d’image est nécessaire dans les conditions réelles ?", hint: "Précisez résolution, lumière ambiante, luminosité, contraste, stéréoscopie et synchronisation selon le contenu et l’usage." },
  { id: "projector_availability", section: "projectors", hasPriority: true, label: "Quelles exigences d’exploitation et de maintenance concernent les projecteurs ?", hint: "Précisez heures d’emploi, accès pour maintenance, calibration, ventilation, bruit, durée et interruptions acceptables." },
];
export const HEADSETS_QUESTIONS = HEADSET_QUESTIONS;
export const PROJECTORS_QUESTIONS = PROJECTOR_QUESTIONS;
export const ALL_QUESTIONS = [...COMMON_QUESTIONS, ...LED_QUESTIONS, ...HEADSET_QUESTIONS, ...PROJECTOR_QUESTIONS];

export function getActiveQuestions(families: readonly Family[]): Question[] {
  return ALL_QUESTIONS.filter((question) => question.section === "common" || families.includes(question.section));
}

function makeSubmissionId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  // This identifier prevents accidental duplicate submissions; it is not an access token.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const digit = Math.floor(Math.random() * 16);
    return (character === "x" ? digit : (digit & 3) | 8).toString(16);
  });
}

export function getEmptyPayload(): SurveyPayload {
  return {
    schemaVersion: QUESTIONNAIRE_VERSION,
    submissionId: makeSubmissionId(),
    projectCode: "",
    respondentRole: "autre",
    families: [],
    answers: Object.fromEntries(ALL_QUESTIONS.map(({ id, hasPriority }) => [id, { text: "", status: "unknown", source: "", ...(hasPriority ? { priority: "unknown" } : {}) }])) as Record<string, Answer>,
    metrics: { simultaneousUsers: null, headsetCount: null, hoursPerYear: null, lifetimeYears: null },
    documents: { specification: "unknown", bill_of_materials: "unknown", emission_factors: "unknown", supplier_carbon: "unknown" },
    comments: "",
    consent: false,
    website: "",
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const enumValue = <T extends string>(value: unknown, choices: readonly T[]): value is T => typeof value === "string" && choices.includes(value as T);
const cleanText = (value: string) => value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();

export type ValidationResult = { success: true; data: SurveyPayload } | { success: false; errors: Record<string, string> };

export function normalizeAndValidatePayload(input: unknown): ValidationResult {
  const errors: Record<string, string> = {};
  if (!isRecord(input)) return { success: false, errors: { form: "Le questionnaire doit être un objet valide." } };
  const result = getEmptyPayload();
  const text = (value: unknown, key: string, limit: number, optional = false): string => {
    if (value === undefined && optional) return "";
    if (typeof value !== "string") { errors[key] = "Saisissez un texte valide."; return ""; }
    const normalized = cleanText(value);
    if (normalized.length > limit) errors[key] = `Limitez ce champ à ${limit} caractères.`;
    return normalized;
  };

  if (input.schemaVersion !== QUESTIONNAIRE_VERSION) errors.schemaVersion = "Cette version du questionnaire n’est pas prise en charge. Rechargez la page.";
  result.submissionId = text(input.submissionId, "submissionId", 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.submissionId)) errors.submissionId = "Identifiant d’envoi invalide. Rechargez la page.";
  result.projectCode = text(input.projectCode, "projectCode", 80);
  if (result.projectCode.length < 3) errors.projectCode = "Indiquez un code projet d’au moins 3 caractères, sans nom de client ni donnée personnelle.";
  if (enumValue(input.respondentRole, ROLE_KEYS)) result.respondentRole = input.respondentRole;
  else errors.respondentRole = "Sélectionnez votre fonction.";
  if (!Array.isArray(input.families) || input.families.length < 1 || input.families.length > FAMILY_KEYS.length || input.families.some((family) => !enumValue(family, FAMILY_KEYS))) {
    errors.families = "Sélectionnez au moins une famille de matériel valide.";
  } else result.families = FAMILY_KEYS.filter((family) => input.families instanceof Array && input.families.includes(family));

  const rawAnswers = isRecord(input.answers) ? input.answers : {};
  if (!isRecord(input.answers)) errors.answers = "Le groupe de réponses est invalide.";
  const knownIds = new Set(ALL_QUESTIONS.map(({ id }) => id));
  if (Object.keys(rawAnswers).some((id) => !knownIds.has(id))) errors.answers = "Une question inconnue a été transmise. Rechargez le questionnaire.";
  result.answers = {};
  for (const question of getActiveQuestions(result.families)) {
    const prefix = `answers.${question.id}`;
    if (!own(rawAnswers, question.id)) {
      result.answers[question.id] = { text: "", status: "unknown", source: "", ...(question.hasPriority ? { priority: "unknown" } : {}) };
      continue;
    }
    const raw = rawAnswers[question.id];
    if (!isRecord(raw)) { errors[prefix] = "Cette réponse est invalide."; continue; }
    const answer: Answer = {
      text: text(raw.text, `${prefix}.text`, 4000),
      source: text(raw.source, `${prefix}.source`, 500, true),
      status: enumValue(raw.status, ANSWER_STATUSES) ? raw.status : "unknown",
    };
    if (!enumValue(raw.status, ANSWER_STATUSES)) errors[`${prefix}.status`] = "Sélectionnez un statut valide.";
    if (answer.status !== "unknown" && answer.text.length < 3) errors[`${prefix}.text`] = answer.status === "not_applicable" ? "Expliquez pourquoi cette question ne s’applique pas (au moins 3 caractères)." : "Décrivez la réponse (au moins 3 caractères), ou choisissez « Inconnu à ce stade ».";
    if (question.hasPriority) {
      if (raw.priority !== undefined && !enumValue(raw.priority, PRIORITIES)) errors[`${prefix}.priority`] = "Sélectionnez une priorité valide.";
      answer.priority = answer.status === "not_applicable" ? "unknown" : enumValue(raw.priority, PRIORITIES) ? raw.priority : "unknown";
    }
    result.answers[question.id] = answer;
  }

  const rawMetrics = isRecord(input.metrics) ? input.metrics : {};
  if (!isRecord(input.metrics)) errors.metrics = "Les repères chiffrés sont invalides.";
  const limits = {
    simultaneousUsers: { max: 100000, integer: true, zero: true },
    headsetCount: { max: 100000, integer: true, zero: true },
    hoursPerYear: { max: 8784, integer: false, zero: true },
    lifetimeYears: { max: 50, integer: false, zero: false },
  } as const;
  for (const key of Object.keys(limits) as (keyof SurveyPayload["metrics"])[]) {
    if (key === "headsetCount" && !result.families.includes("headsets")) { result.metrics.headsetCount = null; continue; }
    const value = rawMetrics[key];
    if (value === null || value === undefined) { result.metrics[key] = null; continue; }
    const limit = limits[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (!limit.zero && value === 0) || value > limit.max || (limit.integer && !Number.isInteger(value))) {
      errors[`metrics.${key}`] = limit.integer ? `Saisissez un nombre entier de 0 à ${limit.max}, ou laissez vide si inconnu.` : `Saisissez une valeur ${limit.zero ? "de 0" : "supérieure à 0 et"} jusqu’à ${limit.max}, ou laissez vide si inconnue.`;
    } else result.metrics[key] = value;
  }

  const rawDocuments = isRecord(input.documents) ? input.documents : {};
  if (!isRecord(input.documents)) errors.documents = "Le statut des documents est invalide.";
  for (const key of DOCUMENT_KEYS) {
    if (rawDocuments[key] === undefined) result.documents[key] = "unknown";
    else if (enumValue(rawDocuments[key], DOCUMENT_STATUSES)) result.documents[key] = rawDocuments[key];
    else errors[`documents.${key}`] = "Sélectionnez un statut de disponibilité valide.";
  }
  result.comments = text(input.comments, "comments", 4000, true);
  result.website = text(input.website, "website", 500, true);
  result.consent = input.consent === true;
  if (input.consent !== true) errors.consent = "Confirmez avoir lu les informations de collecte avant l’envoi.";
  return Object.keys(errors).length ? { success: false, errors } : { success: true, data: result };
}
