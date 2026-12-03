import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import Survey from "./components/Survey";
import { loadConfig, type SiteConfig } from "./config";

export default function App() {
  const [config, setConfig] = useState<SiteConfig | null>(null);
  useEffect(() => { void loadConfig().then(setConfig); }, []);
  if (!config) return <div className="draft-loading app-loading" role="status"><LoaderCircle size={17} className="spin" />Chargement du questionnaire…</div>;
  return <Survey config={config} />;
}
