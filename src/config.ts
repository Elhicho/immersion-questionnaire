export type SiteConfig = {
  /** URL de l'application web Google Apps Script (se termine par /exec). Vide = envoi désactivé. */
  sheetsEndpoint: string;
  /** Adresse publique du calculateur Carbon Studio. */
  calculatorUrl: string;
  /** false = collecte fermée (le questionnaire reste consultable). */
  collectionOpen: boolean;
};

export const DEFAULT_CONFIG: SiteConfig = {
  sheetsEndpoint: "",
  calculatorUrl: "https://elhicho.github.io/immersion-carbon-studio-site/",
  collectionOpen: true,
};

/** Lit public/config.json au chargement : on peut le modifier sur GitHub sans recompiler le code. */
export async function loadConfig(): Promise<SiteConfig> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: "no-store" });
    if (!response.ok) return DEFAULT_CONFIG;
    const raw = await response.json() as Partial<SiteConfig>;
    const endpoint = typeof raw.sheetsEndpoint === "string" ? raw.sheetsEndpoint.trim() : "";
    return {
      sheetsEndpoint: /^https:\/\/script\.google(usercontent)?\.com\//.test(endpoint) ? endpoint : "",
      calculatorUrl: typeof raw.calculatorUrl === "string" && /^https:\/\//.test(raw.calculatorUrl) ? raw.calculatorUrl : DEFAULT_CONFIG.calculatorUrl,
      collectionOpen: raw.collectionOpen !== false,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}
