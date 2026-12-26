import fs from 'node:fs'
import path from 'node:path'

const DEFAULT_API_BASE = 'https://yagemqvxkgowmjemzxzo.supabase.co/functions/v1/vtauto-api'
const DEFAULT_DESCRIPTION =
  'Chuyên mua bán ô tô cũ tại Hàn Quốc. Đa dạng dòng xe, giá cả minh bạch, tư vấn tận tâm.'

let cachedTemplate = null

function getHtmlTemplate() {
  if (cachedTemplate) return cachedTemplate
  const candidates = [
    path.join(process.cwd(), 'dist', '_app.html'),
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ]
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      cachedTemplate = fs.readFileSync(filePath, 'utf8')
      return cachedTemplate
    }
  }
  throw new Error('Missing dist/index.html template')
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeHost(rawHost) {
  const first = String(rawHost || '').split(',')[0].trim().toLowerCase()
  return first.replace(/:\d+$/, '')
}

function toAbsoluteHttpsUrl(rawUrl, origin, apiBase) {
  const val = String(rawUrl || '').trim()
  if (!val) return ''
  if (val.startsWith('https://')) return val
  if (val.startsWith('http://')) {
    return val.startsWith('http://localhost') || val.startsWith('http://127.0.0.1')
      ? val
      : `https://${val.slice(7)}`
  }
  if (val.startsWith('/api/')) {
    return `${apiBase.replace(/\/+$/, '')}${val}`
  }
  if (val.startsWith('/')) {
    return `${origin}${val}`
  }
  return ''
}

function isPrimaryPublicHost(host) {
  if (['dxehan.click', 'www.dxehan.click', 'vtautocustomer.vercel.app'].includes(host)) return true
  const configured = String(process.env.VITE_LEGACY_PUBLIC_ORIGIN || '').trim()
  if (!configured) return false
  try {
    return new URL(configured).hostname.toLowerCase() === host
  } catch {
    return false
  }
}

function isAdminHost(host) {
  return host === 'admin-vtauto.vercel.app' || host.startsWith('admin-')
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 2500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function resolveSiteMetadata(host, origin, requestPath) {
  const apiBase = String(process.env.VITE_API_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '')
  const cleanPath = String(requestPath || '/').split('?')[0] || '/'
  const canonicalUrl = `${origin}${cleanPath === '/' ? '/' : cleanPath}`
  const fallbackImage = `${origin}/apple-touch-icon.png`

  if (isPrimaryPublicHost(host)) {
    const json = await fetchJsonWithTimeout(`${apiBase}/api/public/settings`)
    const row = json?.ok && json?.data ? json.data : {}
    const siteName = String(row.site_name || 'VT AUTO').trim() || 'VT AUTO'
    const title = String(row.social_title || '').trim() || `${siteName} — Xe cũ tại Hàn Quốc`
    const description = String(row.social_description || '').trim() || DEFAULT_DESCRIPTION
    const image =
      toAbsoluteHttpsUrl(row.social_image_url || row.logo_url, origin, apiBase) || fallbackImage
    const favicon = toAbsoluteHttpsUrl(row.favicon_url || row.logo_url, origin, apiBase)
    return { siteName, title, description, image, favicon, canonicalUrl, ogUrl: canonicalUrl }
  }

  const json = await fetchJsonWithTimeout(
    `${apiBase}/api/public/branding?origin=${encodeURIComponent(origin)}`,
    { Origin: origin },
  )
  const site = json?.ok && json?.data ? json.data : null
  const b = site?.branding && typeof site.branding === 'object' ? site.branding : {}

  const fallbackName = host.includes('tauto.fun') ? 'T-AUTO' : host
  const siteName = String(b.siteName || site?.name || fallbackName).trim() || fallbackName
  const title = String(b.socialTitle || '').trim() || `${siteName} — Xe cũ tại Hàn Quốc`
  const description = String(b.socialDescription || '').trim() || DEFAULT_DESCRIPTION
  const image =
    toAbsoluteHttpsUrl(b.socialImageUrl || b.logoUrl, origin, apiBase) || fallbackImage
  const favicon = toAbsoluteHttpsUrl(b.faviconUrl || b.logoUrl, origin, apiBase)

  return { siteName, title, description, image, favicon, canonicalUrl, ogUrl: canonicalUrl }
}

export function injectMetadataIntoHtml(html, meta) {
  const safeTitle = escapeHtml(meta.title)
  const safeDesc = escapeHtml(meta.description)
  const safeSiteName = escapeHtml(meta.siteName)
  const safeImage = escapeHtml(meta.image)
  const safeCanonical = escapeHtml(meta.canonicalUrl)
  const safeOgUrl = escapeHtml(meta.ogUrl)
  const safeFavicon = meta.favicon ? escapeHtml(meta.favicon) : ''

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)

  if (safeFavicon) {
    out = out
      .replace(/<link[^>]*rel=["']icon["'][^>]*>\s*/gi, '')
      .replace(/<link[^>]*rel=["']apple-touch-icon["'][^>]*>\s*/gi, '')
  }

  const metaBlock = [
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    `<meta property="og:url" content="${safeOgUrl}" />`,
    `<meta property="og:site_name" content="${safeSiteName}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
    safeFavicon ? `<link rel="icon" href="${safeFavicon}" />` : '',
    safeFavicon ? `<link rel="apple-touch-icon" href="${safeFavicon}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ')

  return out.replace('</head>', `    ${metaBlock}\n  </head>`)
}

export default async function handler(req, res) {
  try {
    const template = getHtmlTemplate()
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host || 'vtautocustomer.vercel.app'
    const host = normalizeHost(rawHost)
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim() || 'https'
    const origin = `${proto}://${host}`

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Vary', 'Host, X-Forwarded-Host')

    if (isAdminHost(host)) {
      res.setHeader('Cache-Control', 'private, no-store')
      return res.status(200).send(template)
    }

    const meta = await resolveSiteMetadata(host, origin, req.url || '/')
    const html = injectMetadataIntoHtml(template, meta)
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
    return res.status(200).send(html)
  } catch (err) {
    console.error('[SSR Meta] render failed:', err)
    try {
      const template = getHtmlTemplate()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'private, no-store')
      return res.status(200).send(template)
    } catch {
      return res.status(500).send('Internal Server Error')
    }
  }
}

