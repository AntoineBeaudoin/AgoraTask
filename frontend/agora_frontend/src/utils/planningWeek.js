// Dates civiles en UTC à midi : aucun décalage à minuit lié au fuseau horaire.
export function jourUTC(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('Date invalide.')
  const jour = new Date(`${iso}T12:00:00Z`)
  if (Number.isNaN(jour.getTime()) || jour.toISOString().slice(0, 10) !== iso) throw new Error('Date invalide.')
  return jour
}

export function ajouterJours(iso, nombre) {
  const jour = jourUTC(iso)
  jour.setUTCDate(jour.getUTCDate() + nombre)
  return jour.toISOString().slice(0, 10)
}

export function debutSemaine(iso) {
  return ajouterJours(iso, -((jourUTC(iso).getUTCDay() + 6) % 7))
}

export function datesSemaine(iso) {
  return Array.from({ length: 7 }, (_, i) => ajouterJours(debutSemaine(iso), i))
}

export function formatDate(iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('fr-CA', { ...options, timeZone: 'UTC' }).format(jourUTC(iso))
}
