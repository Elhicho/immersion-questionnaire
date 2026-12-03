import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowLeft, ArrowRight, Calculator, Check, CheckCircle2, ChevronDown, ClipboardList, ExternalLink, FileCheck2, Layers3, LoaderCircle, LockKeyhole, Monitor, Projector, RotateCcw, Save, ShieldCheck, Trash2, Users, Glasses, AlertCircle } from "lucide-react";
import Brand from "./Brand";
import type { SiteConfig } from "@/config";
import {
  ALL_QUESTIONS, ANSWER_STATUSES, ANSWER_STATUS_LABELS, COMMON_QUESTIONS, DOCUMENT_KEYS,
  DOCUMENT_LABELS, DOCUMENT_STATUSES, DOCUMENT_STATUS_LABELS, FAMILIES, FAMILY_KEYS,
  FAMILY_LABELS, PRIORITIES, PRIORITY_LABELS, QUESTIONNAIRE_VERSION, ROLE_KEYS, ROLE_LABELS,
  getActiveQuestions, getEmptyPayload, normalizeAndValidatePayload,
  type Answer, type AnswerStatus, type DocumentKey, type DocumentStatus, type Family,
  type Priority, type Question, type RespondentRole, type SurveyPayload,
} from "@/lib/questionnaire";

const STEPS = [
  { label: "Le contexte", short: "Contexte", title: "Commençons par le projet", description: "Un code anonyme et votre fonction suffisent. Aucun nom de client ni aucune coordonnée personnelle n’est nécessaire." },
  { label: "Le juste besoin", short: "Besoin", title: "Quel service faut-il rendre ?", description: "Décrivez ce que vous savez aujourd’hui. Une réponse inconnue peut rester inconnue : l’objectif est de rendre les points à clarifier visibles." },
  { label: "Le matériel", short: "Matériel", title: "Précisons les choix matériels", description: "Ces questions s’adaptent aux familles sélectionnées. Elles aident à justifier les équipements sans présumer un surdimensionnement." },
  { label: "Les documents", short: "Documents", title: "Sur quelles pièces s’appuyer ?", description: "Indiquez leur disponibilité. Ce formulaire ne demande aucun fichier ni aucun prix confidentiel." },
  { label: "La vérification", short: "Envoi", title: "Une dernière lecture avant l’envoi", description: "Vérifiez votre réponse. Elle sera enregistrée pour l’équipe projet uniquement lorsque vous confirmerez l’envoi." },
] as const;

const FAMILY_ICONS = { led: Monitor, headsets: Glasses, projectors: Projector, other: Layers3 };
const FAMILY_HINTS: Record<Family, string> = { led: "Surface, recul et qualité d’image", headsets: "Simultanéité, usages et confort", projectors: "Implantation et conditions réelles", other: "Une autre configuration matérielle" };
const METRIC_DEFINITIONS = [
  { key: "simultaneousUsers", label: "Utilisateurs simultanés", unit: "personnes", max: 100000, step: "1", hint: "Un nombre entier, si connu." },
  { key: "headsetCount", label: "Nombre de casques envisagé", unit: "casques", max: 100000, step: "1", hint: "Incluez les éventuels casques de secours." },
  { key: "hoursPerYear", label: "Utilisation prévue par an", unit: "heures / an", max: 8784, step: "any", hint: "Une estimation à confirmer est possible." },
  { key: "lifetimeYears", label: "Durée de service envisagée", unit: "années", max: 50, step: "any", hint: "Une durée supérieure à zéro, si connue." },
] as const;

type Errors = Record<string, string>;
type SavedDraft = { schemaVersion: string; updatedAt: string; step: number; payload: SurveyPayload };
type SubmissionReceipt = { id: string; createdAt: string; alreadyRecorded?: boolean };
const fieldId = (key: string) => `survey-${key.replace(/\./g, "-")}`;
const answerKey = (question: Question, suffix = "text") => `answers.${question.id}.${suffix}`;

function restorePayload(value: unknown): SurveyPayload | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.schemaVersion !== QUESTIONNAIRE_VERSION) return null;
  const empty = getEmptyPayload();
  const rawAnswers = raw.answers && typeof raw.answers === "object" ? raw.answers as Record<string, Partial<Answer>> : {};
  const rawDocuments = raw.documents && typeof raw.documents === "object" ? raw.documents as Record<string, unknown> : {};
  const rawMetrics = raw.metrics && typeof raw.metrics === "object" ? raw.metrics as Record<string, unknown> : {};
  const metrics = { ...empty.metrics };
  for (const key of Object.keys(metrics) as (keyof typeof metrics)[]) {
    const value = rawMetrics[key];
    metrics[key] = typeof value === "number" && Number.isFinite(value) ? value : null;
  }
  return {
    ...empty,
    submissionId: typeof raw.submissionId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.submissionId) ? raw.submissionId : empty.submissionId,
    projectCode: typeof raw.projectCode === "string" ? raw.projectCode.slice(0, 80) : "",
    respondentRole: ROLE_KEYS.includes(raw.respondentRole as RespondentRole) ? raw.respondentRole as RespondentRole : "autre",
    families: FAMILY_KEYS.filter((family) => Array.isArray(raw.families) && raw.families.includes(family)),
    answers: Object.fromEntries(ALL_QUESTIONS.map((question) => {
      const answer = rawAnswers[question.id];
      return [question.id, {
        text: typeof answer?.text === "string" ? answer.text.slice(0, 4000) : "",
        status: ANSWER_STATUSES.includes(answer?.status as AnswerStatus) ? answer!.status : "unknown",
        source: typeof answer?.source === "string" ? answer.source.slice(0, 300) : "",
        ...(question.hasPriority ? { priority: PRIORITIES.includes(answer?.priority as Priority) ? answer!.priority : "unknown" } : {}),
      }];
    })) as Record<string, Answer>,
    metrics,
    documents: Object.fromEntries(DOCUMENT_KEYS.map((key) => [key, DOCUMENT_STATUSES.includes(rawDocuments[key] as DocumentStatus) ? rawDocuments[key] : "unknown"])) as SurveyPayload["documents"],
    comments: typeof raw.comments === "string" ? raw.comments.slice(0, 4000) : "",
    consent: false,
    website: "",
  };
}

function QuestionField({ question, number, answer, errors, onChange }: { question: Question; number: number; answer: Answer; errors: Errors; onChange: (answer: Answer) => void }) {
  const key = answerKey(question);
  const error = errors[key] || errors[`answers.${question.id}`];
  return <fieldset className="question-block">
    <legend className="question-legend"><span className="question-number">{String(number).padStart(2, "0")}</span><span>{question.label}</span></legend>
    <p className="question-hint" id={`${question.id}-hint`}>{question.hint}</p>
    <label className="sr-only" htmlFor={fieldId(key)}>Votre réponse — {question.label}</label>
    <textarea id={fieldId(key)} className={`text-input answer-input${error ? " input-error" : ""}`} rows={3} maxLength={4000} value={answer.text} onChange={(event) => onChange({ ...answer, text: event.target.value, status: answer.status === "unknown" && event.target.value.trim() ? "to_confirm" : answer.status })} placeholder={answer.status === "not_applicable" ? "Expliquez pourquoi cette question ne s’applique pas…" : "Votre réponse, ou laissez vide si elle est inconnue…"} aria-describedby={`${question.id}-hint${error ? ` ${fieldId(key)}-error` : ""}`} aria-invalid={!!error} />
    {error && <p className="field-error" id={`${fieldId(key)}-error`}>{error}</p>}
    <div className="answer-controls">
      <div className="field-group"><label htmlFor={fieldId(answerKey(question, "status"))}>État de la réponse</label><div className="select-wrap"><select id={fieldId(answerKey(question, "status"))} value={answer.status} onChange={(event) => onChange({ ...answer, status: event.target.value as AnswerStatus })}>{ANSWER_STATUSES.map((status) => <option key={status} value={status}>{ANSWER_STATUS_LABELS[status]}</option>)}</select><ChevronDown aria-hidden="true" size={15} /></div></div>
      {question.hasPriority && <div className="field-group"><label htmlFor={fieldId(answerKey(question, "priority"))}>Niveau d’exigence</label><div className="select-wrap"><select id={fieldId(answerKey(question, "priority"))} value={answer.priority || "unknown"} onChange={(event) => onChange({ ...answer, priority: event.target.value as Priority })} disabled={answer.status === "not_applicable"}>{PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}</select><ChevronDown aria-hidden="true" size={15} /></div></div>}
    </div>
    <details className="source-details" open={errors[answerKey(question, "source")] ? true : undefined}><summary>Ajouter une source ou une justification <span>facultatif</span><ChevronDown size={14} aria-hidden="true" /></summary><label htmlFor={fieldId(answerKey(question, "source"))}>Pièce ou origine de l’information</label><input className="text-input" id={fieldId(answerKey(question, "source"))} value={answer.source} maxLength={300} onChange={(event) => onChange({ ...answer, source: event.target.value })} placeholder="Ex. cahier des charges, échange avec le bureau d’études…" aria-invalid={!!errors[answerKey(question, "source")]} /><p className="field-hint">Indiquez une référence de pièce ou une fonction, sans nom de personne. 300 caractères maximum.</p>{errors[answerKey(question, "source")] && <p className="field-error">{errors[answerKey(question, "source")]}</p>}</details>
  </fieldset>;
}

function ErrorSummary({ errors, message, onFocus, summaryRef }: { errors: Errors; message: string; onFocus: (key: string) => void; summaryRef: React.RefObject<HTMLDivElement | null> }) {
  if (!message && !Object.keys(errors).length) return null;
  return <div className="error-summary" role="alert" tabIndex={-1} ref={summaryRef}><AlertCircle size={20} aria-hidden="true" /><div><p>{message || "Quelques informations sont à vérifier avant de continuer."}</p>{Object.keys(errors).length > 0 && <ul>{Object.entries(errors).map(([key, value]) => <li key={key}><button type="button" onClick={() => onFocus(key)}>{value}</button></li>)}</ul>}</div></div>;
}

const STORAGE_KEY = `immersion-juste-besoin:${QUESTIONNAIRE_VERSION}:github-pages`;

/** Télécharge une copie locale de la réponse (sauvegarde ou envoi manuel à l'équipe). */
function downloadCopy(payload: SurveyPayload) {
  const data = { ...payload, website: undefined, exportedAt: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const code = (payload.projectCode || "projet").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 40);
  link.href = url; link.download = `reponse-juste-besoin-${code}.json`;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CalculatorCard({ url, variant = "intro" }: { url: string; variant?: "intro" | "success" }) {
  return <section className={`calculator-card calculator-card-${variant}`} aria-labelledby={`calculator-title-${variant}`}>
    <span className="calculator-icon"><Calculator size={24} aria-hidden="true" /></span>
    <div className="calculator-copy">
      <p className="eyebrow">CARBON STUDIO · CALCULATEUR</p>
      <h2 id={`calculator-title-${variant}`}>{variant === "intro" ? "Besoin d’une estimation carbone du projet ?" : "Passez maintenant à l’estimation carbone."}</h2>
      <p>{variant === "intro" ? "Le calculateur estime la fabrication, l’usage et la livraison des équipements d’un projet immersif. Vous pouvez y accéder directement, avant ou après le questionnaire." : "Avec le juste besoin clarifié, le calculateur permet de comparer les configurations matérielles et leur empreinte."}</p>
    </div>
    <a className="primary-button calculator-button" href={url} target="_blank" rel="noopener">Ouvrir le calculateur<ExternalLink size={16} aria-hidden="true" /></a>
  </section>;
}

export default function Survey({ config }: { config: SiteConfig }) {
  const isOpen = config.collectionOpen;
  const [payload, setPayload] = useState<SurveyPayload>(getEmptyPayload);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [existingDraft, setExistingDraft] = useState<SavedDraft | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [offerDownload, setOfferDownload] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const activeQuestions = getActiveQuestions(payload.families);
  const familyQuestions = activeQuestions.filter((question) => question.section !== "common");

  useEffect(() => {
    let cancelled = false;
    if (!isOpen) return;
    async function prepareStorage() {
      try {
        const key = STORAGE_KEY;
        const raw = localStorage.getItem(key);
        let draft: SavedDraft | null = null;
        if (raw && raw.length < 180000) {
          try {
            const candidate = JSON.parse(raw) as Partial<SavedDraft>;
            const restored = restorePayload(candidate.payload);
            if (candidate.schemaVersion === QUESTIONNAIRE_VERSION && restored && typeof candidate.updatedAt === "string") {
              draft = { schemaVersion: QUESTIONNAIRE_VERSION, updatedAt: candidate.updatedAt, step: typeof candidate.step === "number" ? Math.max(0, Math.min(4, Math.floor(candidate.step))) : 0, payload: restored };
            } else localStorage.removeItem(key);
          } catch { localStorage.removeItem(key); }
        }
        if (!cancelled) { setStorageKey(key); setExistingDraft(draft); setStorageReady(true); }
      } catch { if (!cancelled) { setStorageUnavailable(true); setStorageReady(true); } }
    }
    void prepareStorage();
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!storageReady || !storageKey || !dirty || existingDraft || receipt || !isOpen) return;
    const timer = window.setTimeout(() => {
      try {
        const timestamp = new Date().toISOString();
        const draft = { schemaVersion: QUESTIONNAIRE_VERSION, updatedAt: timestamp, step, payload: { ...payload, website: "", consent: false } };
        localStorage.setItem(storageKey, JSON.stringify(draft));
        setSavedAt(timestamp);
      } catch { setStorageUnavailable(true); }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [payload, step, storageReady, storageKey, dirty, existingDraft, receipt, isOpen]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const updatePayload = (update: Partial<SurveyPayload>) => { setPayload((previous) => ({ ...previous, ...update })); setDirty(true); setMessage(""); };
  const updateAnswer = (question: Question, answer: Answer) => { setPayload((previous) => ({ ...previous, answers: { ...previous.answers, [question.id]: answer } })); setDirty(true); setErrors((previous) => { const next = { ...previous }; delete next[answerKey(question)]; return next; }); };
  const changeStep = (next: number) => { setStep(next); setErrors({}); setMessage(""); window.requestAnimationFrame(() => { headingRef.current?.focus(); headingRef.current?.scrollIntoView({ behavior: "instant", block: "start" }); }); };

  const stepForKey = (key: string) => {
    if (key === "projectCode" || key === "respondentRole" || key === "families") return 0;
    if (key.startsWith("metrics.")) return 2;
    if (key.startsWith("documents.") || key === "comments") return 3;
    const question = ALL_QUESTIONS.find((item) => key.startsWith(`answers.${item.id}`));
    return question ? question.section === "common" ? 1 : 2 : 4;
  };
  const focusField = (key: string) => {
    setStep(stepForKey(key));
    window.setTimeout(() => {
      const field = document.getElementById(fieldId(key)) || headingRef.current;
      if (field) { field.focus(); field.scrollIntoView({ behavior: "instant", block: "center" }); }
    }, 50);
  };
  const validateStep = () => {
    const validation = normalizeAndValidatePayload({ ...payload, consent: step === 4 ? payload.consent : true });
    if (validation.success) return true;
    const relevant = Object.fromEntries(Object.entries(validation.errors).filter(([key]) => step === 4 || stepForKey(key) === step));
    if (!Object.keys(relevant).length) return true;
    setErrors(relevant); setMessage(""); window.requestAnimationFrame(() => errorRef.current?.focus());
    return false;
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOpen || inFlight.current || existingDraft) return;
    if (!validateStep()) return;
    if (step < 4) { changeStep(step + 1); return; }
    const normalized = normalizeAndValidatePayload(payload);
    if (!normalized.success) { setErrors(normalized.errors); return; }
    if (!config.sheetsEndpoint) {
      setMessage("L’envoi en ligne n’est pas encore activé. Téléchargez une copie de votre réponse (bouton ci-dessous) et transmettez-la à l’équipe projet ; votre brouillon reste conservé.");
      setOfferDownload(true);
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    inFlight.current = true; setSubmitting(true); setMessage(""); setErrors({});
    const controller = new AbortController(); controllerRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      // text/plain évite la requête préalable CORS, non gérée par Google Apps Script.
      const response = await fetch(config.sheetsEndpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...normalized.data, website: payload.website || "", source: "github-pages" }), signal: controller.signal, redirect: "follow" });
      const data = await response.json() as { ok?: boolean; id?: string; createdAt?: string; alreadyRecorded?: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error || "L’enregistrement n’a pas abouti. Votre brouillon est conservé, vous pouvez réessayer.");
      if (typeof data.id !== "string" || typeof data.createdAt !== "string") throw new Error("La confirmation n’a pas pu être lue. Votre brouillon est conservé : réessayez pour vérifier l’enregistrement sans créer de doublon.");
      setReceipt({ id: data.id, createdAt: data.createdAt, alreadyRecorded: data.alreadyRecorded });
      setDirty(false);
      setOfferDownload(false);
      if (storageKey) { try { localStorage.removeItem(storageKey); } catch { /* Confirmation is authoritative even when local storage is unavailable. */ } }
      setSavedAt(null);
      window.requestAnimationFrame(() => { headingRef.current?.focus(); window.scrollTo({ top: 0, behavior: "instant" }); });
    } catch (error) {
      setOfferDownload(true);
      setMessage(error instanceof Error && error.name !== "AbortError" && error.message !== "Failed to fetch" ? error.message : "La connexion n’a pas permis de confirmer l’enregistrement. Votre brouillon reste disponible. Réessayez : le même identifiant évite un double envoi.");
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally { window.clearTimeout(timeout); inFlight.current = false; controllerRef.current = null; setSubmitting(false); }
  }

  function clearDraft() {
    if (storageKey) { try { localStorage.removeItem(storageKey); } catch { setStorageUnavailable(true); } }
    setPayload(getEmptyPayload()); setStep(0); setExistingDraft(null); setDirty(false); setSavedAt(null); setErrors({}); setMessage(""); setConfirmClear(false); setOfferDownload(false);
    window.requestAnimationFrame(() => headingRef.current?.focus());
  }

  const displayDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(date);
  };

  return <div className="survey-app">
    <header className="site-header"><Brand /><nav className="header-nav" aria-label="Outils du projet"><a className="header-calculator-link" href={config.calculatorUrl} target="_blank" rel="noopener"><Calculator size={15} aria-hidden="true" />Calculateur Carbon Studio<ExternalLink size={13} aria-hidden="true" /></a><span className="header-meta">ÉTUDE SGSE <span>2026 — 2027</span></span></nav></header>
    <main className="survey-shell" id="main-content">
      {!isOpen ? <section className="standalone-state"><span className="state-icon"><LockKeyhole size={30} /></span><p className="eyebrow">COLLECTE FERMÉE</p><h1>Ce questionnaire n’accepte plus de réponses.</h1><p>Le lien est toujours consultable, mais aucun nouvel envoi n’est possible. Vous pouvez vous rapprocher de votre interlocuteur dans l’équipe projet.</p></section> : receipt ? <section className="standalone-state success-state"><span className="state-icon success-icon"><CheckCircle2 size={34} /></span><p className="eyebrow">RÉPONSE ENREGISTRÉE</p><h1 tabIndex={-1} ref={headingRef}>Merci pour votre contribution.</h1><p>Votre réponse a bien été transmise à l’équipe projet. Elle permettra de mieux relier les besoins, les choix matériels et les données disponibles.</p>{receipt.alreadyRecorded && <p className="receipt-note">Cet envoi avait déjà été reçu. Aucun doublon n’a été créé.</p>}<dl className="receipt"><div><dt>Projet</dt><dd>{payload.projectCode}</dd></div><div><dt>Enregistrement</dt><dd>{displayDate(receipt.createdAt)}</dd></div><div><dt>Référence de votre réponse</dt><dd className="receipt-id">{receipt.id}</dd></div></dl><p className="state-footnote"><ShieldCheck size={16} aria-hidden="true" />La réception est confirmée. Vous pouvez fermer cet onglet.</p><button type="button" className="text-button download-copy" onClick={() => downloadCopy(payload)}><ArrowDownToLine size={15} aria-hidden="true" />Télécharger une copie de ma réponse</button><CalculatorCard url={config.calculatorUrl} variant="success" /></section> : <>
        <section className="survey-intro"><div><p className="eyebrow"><span /> QUESTIONNAIRE DE JUSTE BESOIN</p><h1>Définir le juste besoin.</h1><p className="intro-text">Des usages clairs pour des choix matériels justifiés.<br className="desktop-break" /> Partagez les informations de votre projet, à votre rythme.</p><div className="intro-meta"><span><ClipboardList size={15} aria-hidden="true" />5 étapes</span><span><ShieldCheck size={15} aria-hidden="true" />Sans compte</span><span><Save size={15} aria-hidden="true" />Brouillon sur cet appareil</span></div></div><aside className="privacy-aside"><span className="privacy-icon"><LockKeyhole size={21} aria-hidden="true" /></span><strong>Un projet, pas de données personnelles</strong><p>Utilisez un code anonyme, sans nom de client, prix confidentiel ou coordonnées.</p></aside></section>
        <CalculatorCard url={config.calculatorUrl} />
        {!storageReady ? <div className="draft-loading" role="status"><LoaderCircle size={17} className="spin" />Préparation de votre questionnaire…</div> : existingDraft ? <section className="resume-card"><span className="resume-icon"><RotateCcw size={26} aria-hidden="true" /></span><div><p className="eyebrow">BROUILLON LOCAL</p><h2>Vous aviez commencé une réponse.</h2><p>Enregistrée sur cet appareil le {displayDate(existingDraft.updatedAt)}. Ce brouillon n’a pas été envoyé à l’équipe.</p><div className="resume-actions"><button type="button" className="primary-button" onClick={() => { setPayload(existingDraft.payload); setStep(existingDraft.step); setSavedAt(existingDraft.updatedAt); setExistingDraft(null); setDirty(true); }}>Reprendre mon brouillon<ArrowRight size={16} /></button><button type="button" className="text-button" onClick={clearDraft}>Effacer et recommencer</button></div></div></section> : <div className="survey-layout">
          <aside className="survey-sidebar" aria-label="Progression du questionnaire"><div className="progress-mobile"><span>Étape {step + 1} sur {STEPS.length}</span><strong>{STEPS[step].short}</strong></div><ol className="step-list">{STEPS.map((item, index) => <li key={item.label} className={index === step ? "current" : index < step ? "complete" : ""} aria-current={index === step ? "step" : undefined}><span className="step-marker">{index < step ? <Check size={14} aria-label="Terminée" /> : String(index + 1).padStart(2, "0")}</span><span>{item.label}</span></li>)}</ol><div className="progress-track" aria-hidden="true"><span style={{ width: `${(step + 1) / STEPS.length * 100}%` }} /></div><p className="sidebar-help">Une information manque ?<br />Choisissez <strong>« Inconnu à ce stade »</strong>. Vous n’avez pas besoin d’inventer une réponse.</p><p className="sidebar-project">PROJET IMMERSION<span>Le service avant le matériel.</span></p></aside>
          <div className="survey-content"><form className="survey-panel" onSubmit={submit} noValidate aria-busy={submitting}>
            <div className="panel-heading"><p className="eyebrow">{String(step + 1).padStart(2, "0")} / {STEPS[step].short.toUpperCase()}</p><h2 ref={headingRef} tabIndex={-1}>{STEPS[step].title}</h2><p>{STEPS[step].description}</p></div>
            <ErrorSummary errors={errors} message={message} onFocus={focusField} summaryRef={errorRef} />
            {step === 0 && <div className="context-fields"><div className="fields-grid"><div className="field-group"><label htmlFor={fieldId("projectCode")}>Code du projet <span className="required-word">requis</span></label><input className={`text-input${errors.projectCode ? " input-error" : ""}`} id={fieldId("projectCode")} value={payload.projectCode} onChange={(event) => updatePayload({ projectCode: event.target.value })} maxLength={80} autoComplete="off" spellCheck={false} placeholder="Ex. IMM-2026-01" aria-invalid={!!errors.projectCode} aria-describedby={errors.projectCode ? "project-code-hint project-code-error" : "project-code-hint"} /><p className="field-hint" id="project-code-hint">3 à 80 caractères. Utilisez un code, jamais un nom de client.</p>{errors.projectCode && <p className="field-error" id="project-code-error">{errors.projectCode}</p>}</div><div className="field-group"><label htmlFor={fieldId("respondentRole")}>Votre fonction dans le projet</label><div className="select-wrap"><select id={fieldId("respondentRole")} value={payload.respondentRole} onChange={(event) => updatePayload({ respondentRole: event.target.value as RespondentRole })}>{ROLE_KEYS.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select><ChevronDown size={16} aria-hidden="true" /></div><p className="field-hint">Une fonction suffit, nous ne demandons pas votre nom.</p></div></div><fieldset className="families-fieldset" id={fieldId("families")} tabIndex={-1}><legend>Quelles familles de matériel sont concernées ? <span className="required-word">au moins une</span></legend><p>Les questions suivantes s’adapteront à votre sélection.</p><div className="family-grid">{FAMILIES.map(({ id, label }) => { const Icon = FAMILY_ICONS[id]; const checked = payload.families.includes(id); return <label className={`family-option${checked ? " selected" : ""}`} key={id}><input type="checkbox" checked={checked} onChange={() => updatePayload({ families: checked ? payload.families.filter((family) => family !== id) : [...payload.families, id] })} /><Icon className="family-icon" size={24} aria-hidden="true" /><span className="family-copy"><strong>{label}</strong><span>{FAMILY_HINTS[id]}</span></span><span className="family-check" aria-hidden="true">{checked && <Check size={13} />}</span></label>; })}</div>{errors.families && <p className="field-error">{errors.families}</p>}</fieldset></div>}
            {step === 1 && <div className="questions-list">{COMMON_QUESTIONS.map((question, index) => <QuestionField key={question.id} question={question} number={index + 1} answer={payload.answers[question.id]} errors={errors} onChange={(answer) => updateAnswer(question, answer)} />)}</div>}
            {step === 2 && <><section className="metrics-section"><h3><Users size={19} aria-hidden="true" />Quelques repères chiffrés</h3><p className="section-description">Ces valeurs sont facultatives. Laissez le champ vide si l’information est inconnue ; un champ vide ne vaut pas zéro.</p><div className="metrics-grid">{METRIC_DEFINITIONS.filter((definition) => definition.key !== "headsetCount" || payload.families.includes("headsets")).map((definition) => { const key = `metrics.${definition.key}`; return <div className="field-group" key={definition.key}><label htmlFor={fieldId(key)}>{definition.label}</label><div className="input-unit"><input id={fieldId(key)} className={`text-input${errors[key] ? " input-error" : ""}`} type="number" min={definition.key === "lifetimeYears" ? "0.01" : "0"} max={definition.max} step={definition.step} value={payload.metrics[definition.key] ?? ""} inputMode={definition.step === "1" ? "numeric" : "decimal"} placeholder="Inconnu" onChange={(event) => { const raw = event.target.value; updatePayload({ metrics: { ...payload.metrics, [definition.key]: raw === "" ? null : Number(raw) } }); }} aria-invalid={!!errors[key]} aria-describedby={`${fieldId(key)}-hint`} /><span>{definition.unit}</span></div><p className="field-hint" id={`${fieldId(key)}-hint`}>{errors[key] || definition.hint}</p></div>; })}</div></section>{familyQuestions.length ? <div className="questions-list family-questions">{familyQuestions.map((question, index) => <QuestionField key={question.id} question={question} number={index + 1} answer={payload.answers[question.id]} errors={errors} onChange={(answer) => updateAnswer(question, answer)} />)}</div> : <p className="plain-note">Aucune branche complémentaire pour « Autre matériel ». Précisez les éléments utiles dans les commentaires à l’étape suivante.</p>}</>}
            {step === 3 && <><div className="document-list">{DOCUMENT_KEYS.map((key, index) => <div className="document-row" key={key}><span className="document-icon"><FileCheck2 size={21} aria-hidden="true" /></span><div className="document-copy"><label htmlFor={fieldId(`documents.${key}`)}>{DOCUMENT_LABELS[key]}</label><span>{["La version qui décrit le besoin et les critères d’acceptation.", "Les références et quantités du projet, avec un devis anonymisé si disponible.", "Les règles existantes, facteurs, unités et sources.", "Les documents carbone liés aux références matérielles."][index]}</span></div><div className="select-wrap"><select id={fieldId(`documents.${key}`)} value={payload.documents[key]} onChange={(event) => updatePayload({ documents: { ...payload.documents, [key]: event.target.value as DocumentStatus } })}>{DOCUMENT_STATUSES.map((status) => <option key={status} value={status}>{DOCUMENT_STATUS_LABELS[status]}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></div></div>)}</div><div className="field-group comments-field"><label htmlFor={fieldId("comments")}>Un point complémentaire à partager ? <span className="optional-word">facultatif</span></label><textarea id={fieldId("comments")} className="text-input" rows={4} maxLength={4000} value={payload.comments} onChange={(event) => updatePayload({ comments: event.target.value })} placeholder="Précisez une contrainte, une réserve ou un point restant à arbitrer…" /><p className="field-hint">Ne mentionnez aucun nom de client, nom personnel ou prix confidentiel.</p></div><p className="plain-note"><ShieldCheck size={17} aria-hidden="true" />Les pièces pourront être partagées séparément avec l’équipe projet, selon les modalités de confidentialité convenues.</p></>}
            {step === 4 && <div className="review"><section className="review-section"><div className="review-title"><h3>Le contexte</h3><button type="button" className="text-button" onClick={() => changeStep(0)}>Modifier</button></div><dl className="review-definition"><div><dt>Code projet</dt><dd>{payload.projectCode}</dd></div><div><dt>Fonction</dt><dd>{ROLE_LABELS[payload.respondentRole]}</dd></div><div className="review-full"><dt>Matériel</dt><dd>{payload.families.map((family) => FAMILY_LABELS[family]).join(" · ")}</dd></div></dl></section><section className="review-section"><div className="review-title"><h3>Les besoins et le matériel</h3><button type="button" className="text-button" onClick={() => changeStep(1)}>Relire les réponses</button></div><p className="review-count">{activeQuestions.filter((question) => payload.answers[question.id]?.status !== "unknown").length} réponse(s) qualifiée(s) sur {activeQuestions.length} questions. Les autres restent inconnues.</p><div className="review-answers">{activeQuestions.map((question) => { const answer = payload.answers[question.id]; return <details key={question.id}><summary><span>{question.label}</span><span className={`status-chip status-${answer.status}`}>{ANSWER_STATUS_LABELS[answer.status]}</span><ChevronDown size={15} aria-hidden="true" /></summary><div className="review-answer-body"><p>{answer.text || "Aucune précision renseignée."}</p>{question.hasPriority && <p className="review-answer-meta">Niveau d’exigence : {PRIORITY_LABELS[answer.priority || "unknown"]}</p>}{answer.source && <p className="review-answer-meta">Source : {answer.source}</p>}</div></details>; })}</div><dl className="review-definition metric-review">{METRIC_DEFINITIONS.filter((definition) => definition.key !== "headsetCount" || payload.families.includes("headsets")).map((definition) => <div key={definition.key}><dt>{definition.label}</dt><dd>{payload.metrics[definition.key] === null ? "Non renseigné" : `${payload.metrics[definition.key]} ${definition.unit}`}</dd></div>)}</dl></section><section className="review-section"><div className="review-title"><h3>Les documents</h3><button type="button" className="text-button" onClick={() => changeStep(3)}>Modifier</button></div><dl className="review-documents">{DOCUMENT_KEYS.map((key) => <div key={key}><dt>{DOCUMENT_LABELS[key]}</dt><dd>{DOCUMENT_STATUS_LABELS[payload.documents[key]]}</dd></div>)}</dl>{payload.comments && <div className="review-comments"><strong>Votre complément</strong><p>{payload.comments}</p></div>}</section><section className="collection-note"><ShieldCheck size={21} aria-hidden="true" /><div><h3>À quoi serviront vos réponses ?</h3><p>Elles sont recueillies pour le projet SGSE Arts et Métiers avec IMMERSION, afin de qualifier le juste besoin et les données disponibles. Leur analyse est réservée au responsable du questionnaire et à l’équipe autorisée. Ce formulaire ne calcule pas automatiquement une empreinte carbone.</p><p>Le brouillon reste sur cet appareil jusqu’à l’envoi. Une fois la réception confirmée, il est effacé de ce navigateur.</p></div></section><label className={`consent-option${errors.consent ? " consent-error" : ""}`}><input id={fieldId("consent")} type="checkbox" checked={payload.consent} onChange={(event) => updatePayload({ consent: event.target.checked })} aria-invalid={!!errors.consent} /><span>J’ai pris connaissance de ces informations et je confirme l’envoi de ma réponse pour ce projet.<span>Je veille à ne transmettre aucun nom de client, coordonnée personnelle ou prix confidentiel.</span></span></label>{errors.consent && <p className="field-error">{errors.consent}</p>}</div>}
            <div className="honeypot" aria-hidden="true"><label htmlFor="survey-website">Votre site internet<input id="survey-website" type="text" name="website" autoComplete="off" tabIndex={-1} value={payload.website || ""} onChange={(event) => updatePayload({ website: event.target.value })} /></label></div>
            {offerDownload && <div className="download-fallback"><button type="button" className="secondary-button" onClick={() => downloadCopy(payload)}><ArrowDownToLine size={16} aria-hidden="true" />Télécharger ma réponse (JSON)</button><span>À transmettre à l’équipe projet si l’envoi en ligne n’aboutit pas.</span></div>}
            <div className="form-actions"><button type="button" className="secondary-button" disabled={step === 0 || submitting} onClick={() => changeStep(step - 1)}><ArrowLeft size={16} />Précédent</button><button type="submit" className="primary-button" disabled={submitting}>{submitting ? <><LoaderCircle size={17} className="spin" />Enregistrement…</> : step === 4 ? <>Envoyer ma réponse<ArrowRight size={17} /></> : <>Continuer<ArrowRight size={17} /></>}</button></div>
          </form><div className="draft-bar"><p role="status">{storageUnavailable ? <><AlertCircle size={14} />Brouillon local indisponible. Gardez cet onglet ouvert.</> : savedAt ? <><Check size={14} />Brouillon enregistré sur cet appareil · non envoyé</> : <><Save size={14} />Votre progression est conservée sur cet appareil.</>}</p>{dirty && <button type="button" className="draft-clear" disabled={submitting} onClick={() => setConfirmClear(true)}><Trash2 size={13} />Effacer</button>}</div>{confirmClear && <div className="clear-confirm" role="alert"><p>Effacer toutes vos réponses de ce brouillon ? Cette action ne concerne que cet appareil.</p><div><button type="button" className="text-button danger-text" onClick={clearDraft}>Effacer le brouillon</button><button type="button" className="text-button" onClick={() => setConfirmClear(false)}>Le conserver</button></div></div>}</div>
        </div>}
      </>}
    </main>
    <footer className="site-footer"><span>IMMERSION × Arts et Métiers</span><span>Projet SGSE · Juste besoin et données carbone</span></footer>
  </div>;
}
