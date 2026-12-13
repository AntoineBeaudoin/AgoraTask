import { ref } from 'vue'
import { apiFetch } from '../utils/api.js'

export function useAssignmentStore() {
  const journees = ref([])
  const semaine = ref(null)
  const chargementSemaine = ref(false)
  const employesDisponibles = ref([])
  const postes = ref([])
  let requeteSemaine = 0
  const choixEmployes = ref([])
  const choixTaches = ref([])
  const choixPriorites = ref([])
  const chargementJournee = ref(false)
  const chargementChoix = ref(false)
  let requeteJournee = 0
  let requeteChoix = 0
  let dateChoixCharges = ''

  async function chargerJournee(date) {
    const id = ++requeteJournee
    chargementJournee.value = true
    try {
      const resultat = await apiFetch(`/assign?date=${encodeURIComponent(date)}`, { method: 'GET' })
      if (id !== requeteJournee) return { obsolete: true }
      journees.value = Array.isArray(resultat?.data) ? resultat.data : []
      return { obsolete: false }
    } catch (error) {
      if (id !== requeteJournee) return { obsolete: true }
      journees.value = []
      throw error
    } finally {
      if (id === requeteJournee) chargementJournee.value = false
    }
  }

  function invaliderChoix() {
    ++requeteChoix
    dateChoixCharges = ''
    choixEmployes.value = []
    choixTaches.value = []
    choixPriorites.value = []
    chargementChoix.value = false
  }

  async function chargerChoix(date) {
    if (dateChoixCharges === date) return true
    const id = ++requeteChoix
    chargementChoix.value = true
    try {
      const resultat = await apiFetch(`/assign/options?date=${encodeURIComponent(date)}`, { method: 'GET' })
      if (id !== requeteChoix) return false
      choixEmployes.value = resultat?.data?.employes ?? []
      choixTaches.value = resultat?.data?.taches ?? []
      choixPriorites.value = resultat?.data?.priorites ?? []
      dateChoixCharges = date
      return true
    } catch (error) {
      if (id !== requeteChoix) return false
      throw error
    } finally {
      if (id === requeteChoix) chargementChoix.value = false
    }
  }

  async function chargerSemaine(date) {
    const id = ++requeteSemaine
    chargementSemaine.value = true
    semaine.value = null
    try {
      const reponse = await apiFetch(`/assign/week?date=${encodeURIComponent(date)}`, { method: 'GET' })
      if (id !== requeteSemaine) return false
      semaine.value = reponse?.data ?? null
      return true
    } finally {
      if (id === requeteSemaine) chargementSemaine.value = false
    }
  }

  async function genererSemaine(date) {
    return apiFetch('/assign/week/generate', { method: 'POST', body: JSON.stringify({ date }) })
  }

  async function reinitialiserSemaine(date) {
    return apiFetch('/assign/week/reset', {
      method: 'POST', body: JSON.stringify({ date, confirmation: 'REINITIALISER' }),
    })
  }

  async function regenererJournee(date) {
    return apiFetch('/assign/day/regenerate', { method: 'POST', body: JSON.stringify({ date }) })
  }

  async function chargerDisponibles(date) {
    const reponse = await apiFetch(`/assign/employees/available?date=${encodeURIComponent(date)}`, { method: 'GET' })
    employesDisponibles.value = Array.isArray(reponse?.data) ? reponse.data : []
    return employesDisponibles.value
  }

  async function ajouterEmploye(date, accountId) {
    return apiFetch('/assign/employees/day', {
      method: 'POST', body: JSON.stringify({ date, accountId: Number(accountId) }),
    })
  }

  async function changerPosteJour(date, accountId, posteId) {
    return apiFetch(`/assign/employees/${accountId}/day/poste`, {
      method: 'PATCH', body: JSON.stringify({ date, posteId: posteId === '' ? null : Number(posteId) }),
    })
  }

  async function chargerPostes() {
    const reponse = await apiFetch('/poste/list', { method: 'GET' })
    const data = reponse?.data
    const lignes = Array.isArray(data) ? data : Array.isArray(data?.postes) ? data.postes
      : Array.isArray(reponse?.postes) ? reponse.postes : []
    postes.value = lignes.filter((poste) => poste.archived !== true)
    return postes.value
  }

  async function creerHoraire(corps) {
    const resultat = await apiFetch('/assign/occurrences', {
      method: 'POST', body: JSON.stringify(corps),
    })
    return resultat?.data
  }

  async function assignerManuellement(corps) {
    return apiFetch('/assign/manual', { method: 'POST', body: JSON.stringify(corps) })
  }

  async function assignerAutomatiquement(date) {
    return apiFetch('/assign/automatic', {
      method: 'POST', body: JSON.stringify({ date }),
    })
  }

  async function changerHoraire(workDayTaskId, occurrenceId) {
    return apiFetch(`/assign/tasks/${workDayTaskId}/occurrence`, {
      method: 'PATCH', body: JSON.stringify({ occurrenceId: Number(occurrenceId) }),
    })
  }

  async function supprimerAssignation(workDayTaskId) {
    return apiFetch(`/assign/tasks/${workDayTaskId}`, { method: 'DELETE' })
  }

  return {
    journees, semaine, chargementSemaine, employesDisponibles, postes,
    choixEmployes, choixTaches, choixPriorites, chargementJournee, chargementChoix,
    chargerJournee, chargerSemaine, chargerDisponibles, chargerPostes, chargerChoix, invaliderChoix, creerHoraire,
    genererSemaine, reinitialiserSemaine, regenererJournee, ajouterEmploye, changerPosteJour,
    assignerManuellement, assignerAutomatiquement, changerHoraire, supprimerAssignation,
  }
}
