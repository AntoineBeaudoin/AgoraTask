export const DEFAULT_EMPLOYEE_DOC_URL =
  'https://docs.google.com/document/d/e/EMPLOYEE_DOC_ID/pub'

export const DEFAULT_ADMIN_DOC_URL =
  'https://docs.google.com/document/d/e/ADMIN_DOC_ID/pub'

/**
 * Convertit une URL de Google Docs publiée en URL intégrable dans un iFrame (?embedded=true).
 *
 * @param {string} url - URL de base du document Google Docs publié.
 * @returns {string} URL avec le paramètre embedded=true.
 */
export function toEmbeddedGoogleDocUrl(url) {
  if (!url) return ''
  try {
    const parsed = new URL(url)
    parsed.searchParams.set('embedded', 'true')
    return parsed.toString()
  } catch {
    if (url.includes('embedded=true')) return url
    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}embedded=true`
  }
}

/**
 * Retourne la configuration des liens de documentation (employé et administrateur).
 */
export function getDocumentationLinks() {
  const employeeExternalUrl =
    import.meta.env.VITE_DOC_EMPLOYEE_URL || DEFAULT_EMPLOYEE_DOC_URL
  const adminExternalUrl =
    import.meta.env.VITE_DOC_ADMIN_URL || DEFAULT_ADMIN_DOC_URL

  return {
    employee: {
      id: 'employee',
      label: 'Documentation employé',
      externalUrl: employeeExternalUrl,
      embedUrl: toEmbeddedGoogleDocUrl(employeeExternalUrl),
    },
    admin: {
      id: 'admin',
      label: 'Documentation administrateur',
      externalUrl: adminExternalUrl,
      embedUrl: toEmbeddedGoogleDocUrl(adminExternalUrl),
    },
  }
}
