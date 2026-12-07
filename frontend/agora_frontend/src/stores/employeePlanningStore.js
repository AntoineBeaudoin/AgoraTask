import { ref } from 'vue'
import { apiFetch } from '../utils/api.js'

export const JOURS_ACTIVITE = Object.freeze([
  'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche',
])

export function joursVides() {
  return Object.fromEntries(JOURS_ACTIVITE.map((jour) => [jour, false]))
}

export function useEmployeePlanningStore() {
  const activites = ref({})

  async function chargerActivites() {
    const reponse = await apiFetch('/assign/employees/activity', { method: 'GET' })
    const lignes = Array.isArray(reponse?.data) ? reponse.data : []
    activites.value = Object.fromEntries(lignes.map((ligne) => [
      Number(ligne.compteId), Object.fromEntries(JOURS_ACTIVITE.map((jour) => [jour, ligne[jour] === true])),
    ]))
    return activites.value
  }

  async function modifierActivite(compteId, jours) {
    const reponse = await apiFetch(`/assign/employees/${compteId}/activity`, {
      method: 'PUT', body: JSON.stringify({ jours }),
    })
    activites.value = { ...activites.value, [Number(compteId)]: { ...jours } }
    return reponse?.data
  }

  async function modifierProfil(compteId, modification) {
    const reponse = await apiFetch(`/assign/employees/${compteId}/profile`, {
      method: 'PATCH', body: JSON.stringify(modification),
    })
    if (reponse?.data?.role && reponse.data.role !== 'personnel_de_terrain') {
      const nouveau = { ...activites.value }
      delete nouveau[Number(compteId)]
      activites.value = nouveau
    }
    return reponse?.data
  }

  async function listerComptes(archived) {
    const params = archived == null ? '' : `?archived=${archived}`
    const resultat = await apiFetch(`/users${params}`, { method: 'GET' })
    return resultat?.data?.users ?? []
  }

  async function archiverCompte(userId, IsArchived) {
    return apiFetch('/users/Archive_User', {
      method: 'PATCH', body: JSON.stringify({ userId, IsArchived }),
    })
  }

  async function creerCompte(compte) {
    return apiFetch('/account/register', {
      method: 'POST', body: JSON.stringify(compte),
    })
  }

  return {
    activites, chargerActivites, modifierActivite, modifierProfil,
    listerComptes, archiverCompte, creerCompte,
  }
}
