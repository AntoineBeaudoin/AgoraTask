import { computed, ref } from 'vue'
import { afficherErreur } from '../../utils/assignmentRules.js'
import { ajouterJours, debutSemaine, datesSemaine } from '../../utils/planningWeek.js'

export function useAssignmentSemaine({ store, journee, ui }) {
  const confirmationReset = ref(false)
  const ajoutOuvert = ref(false)
  const employeAAjouter = ref('')
  const semaineDebut = computed(() => debutSemaine(journee.dateSelectionnee.value))
  const dates = computed(() => datesSemaine(journee.dateSelectionnee.value))
  const semaineGeneree = computed(() => Boolean(store.semaine.value?.generee))
  const regenerationNecessaire = computed(() => Boolean(
    store.semaine.value?.jours?.find((j) => j.date === journee.dateSelectionnee.value)?.aRegenerer ||
    store.journees.value.some((j) => j.needsRegeneration),
  ))

  function naviguerSemaine(sens) {
    journee.dateSelectionnee.value = ajouterJours(journee.dateSelectionnee.value, sens * 7)
  }

  function choisirJour(iso) {
    if (dates.value.includes(iso)) journee.dateSelectionnee.value = iso
  }

  async function chargerSemaine() {
    try { await store.chargerSemaine(journee.dateSelectionnee.value) }
    catch (erreur) { ui.erreur.value = afficherErreur(erreur) }
  }

  async function actualiser(preserverSelection = false) {
    await Promise.all([chargerSemaine(), journee.chargerJournee(preserverSelection)])
  }

  async function genererOuReinitialiser() {
    if (semaineGeneree.value && !confirmationReset.value) {
      confirmationReset.value = true
      return
    }
    ui.enCours.value = true
    ui.erreur.value = ''
    try {
      if (semaineGeneree.value) await store.reinitialiserSemaine(semaineDebut.value)
      else await store.genererSemaine(semaineDebut.value)
      confirmationReset.value = false
      await actualiser(false)
      ui.messageSucces.value = 'Horaire de la semaine enregistré.'
    } catch (erreur) { ui.erreur.value = afficherErreur(erreur) }
    finally { ui.enCours.value = false }
  }

  async function regenererJour() {
    if (!semaineGeneree.value || !regenerationNecessaire.value) return
    ui.enCours.value = true
    ui.erreur.value = ''
    try {
      await store.regenererJournee(journee.dateSelectionnee.value)
      await actualiser(true)
      ui.messageSucces.value = 'Journée régénérée.'
    } catch (erreur) { ui.erreur.value = afficherErreur(erreur) }
    finally { ui.enCours.value = false }
  }

  async function ouvrirAjout() {
    employeAAjouter.value = ''
    ui.erreurModal.value = ''
    ui.enCours.value = true
    try {
      await store.chargerDisponibles(journee.dateSelectionnee.value)
      ajoutOuvert.value = true
    } catch (erreur) { ui.erreur.value = afficherErreur(erreur) }
    finally { ui.enCours.value = false }
  }

  async function ajouterEmploye() {
    if (!employeAAjouter.value) return
    const accountId = Number(employeAAjouter.value)
    ui.enCours.value = true
    ui.erreurModal.value = ''
    try {
      await store.ajouterEmploye(journee.dateSelectionnee.value, accountId)
      ajoutOuvert.value = false
      await actualiser(false)
      journee.selectionnerEmploye(accountId)
    } catch (erreur) { ui.erreurModal.value = afficherErreur(erreur) }
    finally { ui.enCours.value = false }
  }

  async function changerPosteJour({ accountId, posteId }) {
    ui.enCours.value = true
    ui.erreur.value = ''
    try {
      await store.changerPosteJour(journee.dateSelectionnee.value, accountId, posteId)
      await actualiser(true)
    } catch (erreur) {
      ui.erreur.value = afficherErreur(erreur)
      await actualiser(true)
    } finally { ui.enCours.value = false }
  }

  return {
    confirmationReset, ajoutOuvert, employeAAjouter, semaineDebut, dates,
    semaineGeneree, regenerationNecessaire, naviguerSemaine, choisirJour,
    chargerSemaine, actualiser, genererOuReinitialiser, regenererJour,
    ouvrirAjout, ajouterEmploye, changerPosteJour,
  }
}
