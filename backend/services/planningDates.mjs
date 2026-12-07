const NOMS_JOURS = Object.freeze([
  'dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi',
]);
export const JOURS_ACTIVITE = Object.freeze([
  'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche',
]);

export function dateUTC(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error('Date invalide : format AAAA-MM-JJ requis.');
  }
  const date = new Date(`${iso}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('Date invalide.');
  }
  return date;
}
export function ajouterJours(iso, quantite) {
  const date = dateUTC(iso);
  date.setUTCDate(date.getUTCDate() + quantite);
  return date.toISOString().slice(0, 10);
}
export function jourISO(iso) {
  return NOMS_JOURS[dateUTC(iso).getUTCDay()];
}
export function debutSemaine(iso) {
  const jour = dateUTC(iso).getUTCDay();
  return ajouterJours(iso, -((jour + 6) % 7));
}
export function datesSemaine(iso) {
  const debut = debutSemaine(iso);
  return Array.from({ length: 7 }, (_, i) => ajouterJours(debut, i));
}
