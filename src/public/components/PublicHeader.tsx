import { useBranding } from '../SiteSettingsContext'

export function PublicLogo() {
  const { name, tagline, slogan, logoUrl } = useBranding()
  return logoUrl ? <img src={logoUrl} alt={name} className="max-h-20 max-w-full object-contain" /> : (
    <div className="text-center"><div className="text-xl font-bold">{name}</div>{tagline && <div className="text-xs">{tagline}</div>}{slogan && <div className="text-xs">{slogan}</div>}</div>
  )
}

export default function PublicHeader() {
  return <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-2.5"><PublicLogo /></div></header>
}
