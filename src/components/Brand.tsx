type BrandProps = { compact?: boolean; homeHref?: string };

export function Brand({ compact = false, homeHref }: BrandProps) {
  const content = <>
    <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
    <span className="brand-name">IMMERSION<span className="brand-caption">PROJET JUSTE BESOIN</span></span>
    {!compact && <><span className="brand-divider" aria-hidden="true" /><span className="brand-school">Arts et Métiers<span>Sciences de gestion en société</span></span></>}
  </>;
  return homeHref
    ? <a className="brand" href={homeHref} aria-label="IMMERSION et Arts et Métiers — accueil">{content}</a>
    : <div className="brand">{content}</div>;
}

export default Brand;
