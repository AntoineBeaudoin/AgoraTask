<template>
  <main class="page">
    <header class="page-header">
      <div class="page-header__text">
        <h1>Gestion des assignations</h1>
      </div>
    </header>

    <AssignmentWeekNavigator
      :date="dateSelectionnee" :generee="semaineGeneree"
      :a-regenerer="regenerationNecessaire" :disabled="enCours"
      :chargement="chargementSemaine"
      @changer-semaine="naviguerSemaine" @changer-jour="choisirJour"
      @action-semaine="genererOuReinitialiser" @regenerer-jour="confirmationAuto = true"
    />

    <div v-if="messageSucces" class="notice notice--success" role="status">
      <span>{{ messageSucces }}</span>
      <button type="button" class="btn-close" aria-label="Fermer le message" @click="messageSucces = ''"></button>
    </div>
    <div v-if="erreur" class="notice notice--danger" role="alert">
      <span>{{ erreur }}</span>
      <button type="button" class="btn-close" aria-label="Fermer l'erreur" @click="erreur = ''"></button>
    </div>

    <AssignmentSummary
      :nombre-employes="journees.length"
      :nombre-taches="nombreTaches"
      :nombre-terminees="nombreTerminees"
      :date-longue="dateLongue"
    />

    <section class="split split--stretch">
      <!-- ===== Employés en service ===== -->
      <div class="panel panel--tall">
        <div class="panel-header">
          <h2>Employés en service</h2>
          <button class="btn btn-primary btn-sm" type="button" :disabled="enCours || !semaineGeneree"
            @click="ouvrirAjout">+ Ajouter à l'horaire</button>
        </div>

        <div class="panel-toolbar">
          <label class="visually-hidden" for="rechercheEmploye">Rechercher un employé</label>
          <input
            id="rechercheEmploye"
            v-model="rechercheEmploye"
            class="control"
            type="search"
            placeholder="Rechercher un employé"
            autocomplete="off"
          />
        </div>

        <div v-if="chargementJournee" class="empty-state" role="status">Chargement des assignations…</div>
        <div v-else-if="journees.length === 0" class="empty-state">
          <div class="empty-state__icon" aria-hidden="true">▤</div>
          <h3>Aucun employé en service</h3>
        </div>
        <div v-else-if="journeesFiltrees.length === 0" class="empty-state">Aucun employé trouvé.</div>
        <div v-else class="panel-body stack">
          <AssignmentEmployeeRow v-for="jour in journeesFiltrees" :key="jour.id"
            :jour="jour" :postes="postes" :selectionne="jour.accountId === employeIdSelectionne"
            :disabled="enCours || !semaineGeneree"
            @selectionner="selectionnerEmploye" @changer-poste="changerPosteJour" />
        </div>
      </div>

      <!-- ===== Tâches de l'employé sélectionné ===== -->
      <div class="panel panel--padded panel--tall">
        <div v-if="!jourSelectionne" class="empty-state empty-state--tall">
          <div class="empty-state__icon" aria-hidden="true">☷</div>
          <h2>Sélectionnez un employé</h2>
        </div>

        <template v-else>
          <div class="profile-header">
            <div class="avatar avatar--lg" aria-hidden="true">{{ initiales(jourSelectionne.account) }}</div>
            <div class="flex-grow-1">
              <h2>{{ nomEmploye(jourSelectionne.account) }}</h2>
              <p class="muted mb-0">
                {{ dateSelectionnee }} · {{ tachesSelectionnees.length }} tâche(s) ·
                {{ jourSelectionne.posteDuJour?.nom ? 'Poste : ' + jourSelectionne.posteDuJour.nom : 'Aucun poste' }}
              </p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" :disabled="enCours" @click="ouvrirAssignationManuelle">
              + Assigner manuellement
            </button>
          </div>

          <div v-if="tachesSelectionnees.length === 0" class="empty-state">Aucune tâche pour cette journée.</div>

          <template v-else>
            <nav class="cluster justify-content-between mb-3 muted small" aria-label="Navigation entre les tâches">
              <span>Tâche <strong>{{ indexTache + 1 }}</strong> / {{ tachesSelectionnees.length }}</span>
              <div class="cluster">
                <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="indexTache === 0"
                  aria-label="Tâche précédente" @click="changerIndex(-1)">←</button>
                <button type="button" class="btn btn-outline-secondary btn-sm"
                  :disabled="indexTache === tachesSelectionnees.length - 1"
                  aria-label="Tâche suivante" @click="changerIndex(1)">→</button>
              </div>
            </nav>

            <article v-if="tacheCourante" :key="tacheCourante.id" class="task-card">
              <div class="task-card__header">
                <div>
                  <h3>{{ tacheCourante.task?.title || 'Tâche sans titre' }}</h3>
                  <p v-if="tacheCourante.task?.room" class="muted mb-0">{{ tacheCourante.task.room }}</p>
                </div>
              </div>

              <div class="task-card__meta">
                <div class="metric">
                  <span class="metric__label">Horaire</span>
                  <span class="metric__value">
                    {{ heure(tacheCourante.occurrence?.heureDebut) }} – {{ heure(tacheCourante.occurrence?.heureFin) }}
                  </span>
                </div>
                <div class="metric">
                  <span class="metric__label">Priorité</span>
                  <span class="metric__value metric__value--sm">{{ libellePriorite(tacheCourante.occurrence) }}</span>
                </div>
                <span class="muted ms-auto">{{ tacheCourante.isAutomatic ? 'Automatique' : 'Manuelle' }}</span>
              </div>

              <p v-if="tacheCourante.task?.description" class="muted mt-3">{{ tacheCourante.task.description }}</p>

              <div v-if="tacheCourante.comment" class="note">
                <strong>Commentaire de la tâche</strong>
                <p class="mt-1 mb-0">{{ tacheCourante.comment }}</p>
              </div>

              <!-- Modifier l'horaire -->
              <div class="task-card__bar">
                <button class="btn btn-link btn-sm" type="button" :disabled="enCours" @click="ouvrirModificationOccurrence">
                  Modifier l'horaire
                </button>
              </div>

              <div v-if="modifierOccurrenceVisible" class="inset stack mt-3">
                <div class="form-field">
                  <label :for="'modifier-occurrence-' + tacheCourante.id">Horaire</label>
                  <div class="cluster">
                    <select :id="'modifier-occurrence-' + tacheCourante.id" v-model="occurrenceModificationId"
                      class="control w-auto flex-grow-1" :disabled="enCours || chargementChoix">
                      <option value="">Choisir un horaire</option>
                      <option v-for="occurrence in occurrencesPourModification(tacheCourante)" :key="occurrence.id"
                        :value="String(occurrence.id)">
                        {{ libelleOccurrence(occurrence) }}
                      </option>
                    </select>
                    <button class="btn btn-success btn-sm" type="button" :disabled="enCours || !occurrenceModificationId"
                      @click="enregistrerModificationOccurrence">Enregistrer</button>
                    <button class="btn btn-outline-secondary btn-sm" type="button" :disabled="enCours"
                      @click="modifierOccurrenceVisible = false">Annuler</button>
                  </div>
                </div>

                <button class="btn btn-link btn-sm align-self-start" type="button" :disabled="enCours"
                  @click="formulaireCreationHoraireModification = !formulaireCreationHoraireModification">
                  {{ formulaireCreationHoraireModification ? 'Masquer' : '+ Créer un horaire' }}
                </button>

                <div v-if="formulaireCreationHoraireModification" class="inset inset--accent stack">
                  <div class="form-grid">
                    <div class="form-field">
                      <label for="modifDebut">Heure de début</label>
                      <input id="modifDebut" v-model="nouvelHoraireModification.heureDebut" type="time" required :disabled="enCours" />
                    </div>
                    <div class="form-field">
                      <label for="modifFin">Heure de fin</label>
                      <input id="modifFin" v-model="nouvelHoraireModification.heureFin" type="time" required :disabled="enCours" />
                    </div>
                  </div>
                  <div class="form-field">
                    <label for="modifPriorite">Priorité</label>
                    <select id="modifPriorite" v-model="nouvelHoraireModification.taskPriorityId" :disabled="enCours">
                      <option value="">Priorité de la tâche</option>
                      <option v-for="priorite in choixPriorites" :key="priorite.id" :value="String(priorite.id)">
                        {{ priorite.task_priority }}
                      </option>
                    </select>
                  </div>
                  <button class="btn btn-primary btn-sm align-self-start" type="button" :disabled="enCours"
                    @click="creerNouvelleOccurrence('modification')">Créer cet horaire</button>
                </div>
              </div>

              <!-- Sous-tâches -->
              <div class="task-card__section">
                <div class="task-card__section-header">
                  <h4>Sous-tâches</h4>
                  <span class="muted">{{ tacheCourante.subTasks?.length ?? 0 }}</span>
                </div>
                <p v-if="!tacheCourante.subTasks?.length" class="muted">Aucune sous-tâche pour cette assignation.</p>
                <div v-for="sousTache in tacheCourante.subTasks ?? []" :key="sousTache.id" class="checklist__item">
                  <span class="checklist__mark" :class="{ 'is-done': sousTache.isCompleted }" aria-hidden="true">
                    {{ sousTache.isCompleted ? '✓' : '' }}
                  </span>
                  <span class="visually-hidden">{{ sousTache.isCompleted ? 'Terminée :' : 'À faire :' }}</span>
                  <div class="checklist__body">
                    <strong>{{ sousTache.subTask?.titre || 'Sous-tâche' }}</strong>
                    <p v-if="sousTache.subTask?.description" class="small mt-1 mb-0">{{ sousTache.subTask.description }}</p>
                    <p v-if="sousTache.comment" class="note small mb-0">{{ sousTache.comment }}</p>
                  </div>
                </div>
              </div>

              <div class="task-card__bar">
                <button class="btn btn-outline-danger btn-sm" type="button" :disabled="enCours"
                  @click="assignationASupprimer = { id: tacheCourante.id, titre: tacheCourante.task?.title || 'Tâche' }">
                  Retirer cette assignation
                </button>
              </div>
            </article>
          </template>
        </template>
      </div>
    </section>

    <!-- ===== Dialogues ===== -->
    <div v-if="confirmationReset" class="dialog-overlay" role="presentation"
      @click.self="!enCours && (confirmationReset = false)">
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="titreReset">
        <h2 id="titreReset">Réinitialiser l'horaire de la semaine ?</h2>
        <div class="form-alert form-alert--warning mt-0">
          Toutes les tâches, les ajouts d'employés et les postes exceptionnels de cette semaine seront supprimés et
          reconstruits selon la semaine type. Les tâches manuelles seront supprimées.
        </div>
        <div class="dialog-actions">
          <button class="btn btn-outline-secondary" type="button" :disabled="enCours" @click="confirmationReset = false">Annuler</button>
          <button class="btn btn-danger" type="button" :disabled="enCours" @click="genererOuReinitialiser">Réinitialiser la semaine</button>
        </div>
      </section>
    </div>

    <div v-if="confirmationAuto" class="dialog-overlay" role="presentation"
      @click.self="!enCours && (confirmationAuto = false)">
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="titreJour">
        <h2 id="titreJour">Régénérer l'horaire de la journée ?</h2>
        <div class="form-alert form-alert--warning mt-0">
          Les tâches automatiques seront remplacées. Les assignations manuelles seront conservées.
        </div>
        <div class="dialog-actions">
          <button class="btn btn-outline-secondary" type="button" :disabled="enCours" @click="confirmationAuto = false">Annuler</button>
          <button class="btn btn-success" type="button" :disabled="enCours" @click="confirmerRegenerationJour">Régénérer la journée</button>
        </div>
      </section>
    </div>

    <div v-if="ajoutOuvert" class="dialog-overlay" role="presentation" @click.self="!enCours && (ajoutOuvert = false)">
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="titreAjout">
        <h2 id="titreAjout">Ajouter à l'horaire</h2>
        <form class="stack" @submit.prevent="ajouterEmploye">
          <div class="form-field">
            <label for="ajoutEmploye">Employé</label>
            <select id="ajoutEmploye" v-model="employeAAjouter" required :disabled="enCours">
              <option value="">Sélectionner un employé</option>
              <option v-for="employe in employesDisponibles" :key="employe.id" :value="String(employe.id)">
                {{ nomEmploye(employe) }}{{ employe.poste?.nom ? ' — ' + employe.poste.nom : '' }}
              </option>
            </select>
            <span v-if="!employesDisponibles.length" class="field-hint">Aucun employé disponible.</span>
          </div>
          <div v-if="erreurModal" class="form-alert mt-0" role="alert">{{ erreurModal }}</div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-outline-secondary" :disabled="enCours" @click="ajoutOuvert = false">Annuler</button>
            <button type="submit" class="btn btn-primary" :disabled="enCours || !employeAAjouter">Ajouter à l'horaire</button>
          </div>
        </form>
      </section>
    </div>

    <div v-if="modalManuelle" class="dialog-overlay" role="presentation" @click.self="!enCours && fermerModalManuelle()">
      <section class="dialog dialog--wide" role="dialog" aria-modal="true" aria-labelledby="titreManuel">
        <header class="dialog__header">
          <div>
            <h2 id="titreManuel">Assigner une tâche</h2>
            <p>{{ nomEmploye(jourSelectionne?.account) }}</p>
          </div>
          <button type="button" class="btn-close" aria-label="Fermer" :disabled="enCours" @click="fermerModalManuelle"></button>
        </header>

        <div v-if="chargementChoix" class="empty-state" role="status">Chargement des employés et des tâches…</div>

        <form v-else class="stack" @submit.prevent="assignerManuellementAvecMaj">
          <div class="form-field">
            <span id="labelTacheManuelle" class="form-field__label">Tâche à assigner</span>
            <p v-if="!choixTaches.length" class="muted mb-0">Aucune tâche disponible.</p>
            <div v-else class="choice-grid" role="radiogroup" aria-labelledby="labelTacheManuelle">
              <label v-for="tache in choixTaches" :key="tache.id" class="choice-card"
                :class="{ 'is-selected': formulaire.taskId === String(tache.id) }">
                <input v-model="formulaire.taskId" type="radio" name="tacheManuelle" :value="String(tache.id)"
                  :disabled="enCours" @change="changerTacheManuelle" />
                <span class="choice-card__body">
                  <strong>{{ tache.title }}</strong>
                  <small>{{ tache.room || 'Local non précisé' }}</small>
                  <small v-if="tache.description">{{ tache.description }}</small>
                </span>
                <span class="choice-card__check" aria-hidden="true">{{ formulaire.taskId === String(tache.id) ? '✓' : '' }}</span>
              </label>
            </div>
          </div>

          <div v-if="tacheManuelleSelectionnee" class="form-field">
            <div class="d-flex justify-content-between align-items-center gap-2">
              <label for="occurrenceManuelle">Horaire</label>
              <button class="btn btn-link btn-sm" type="button" :disabled="enCours"
                @click="formulaireCreationOccurrence = !formulaireCreationOccurrence">
                {{ formulaireCreationOccurrence ? 'Masquer le formulaire' : '+ Créer un horaire' }}
              </button>
            </div>
            <select id="occurrenceManuelle" v-model="formulaire.occurrenceId" :disabled="enCours" required>
              <option value="">Sélectionner un horaire</option>
              <option v-for="occurrence in occurrencesPourTache(tacheManuelleSelectionnee.id)" :key="occurrence.id"
                :value="String(occurrence.id)">
                {{ libelleOccurrence(occurrence) }}
              </option>
            </select>
            <span v-if="!occurrencesPourTache(tacheManuelleSelectionnee.id).length" class="field-hint">
              Aucun horaire disponible.
            </span>

            <div v-if="formulaireCreationOccurrence" class="inset inset--accent stack mt-2">
              <h3 class="mb-0">Nouvel horaire</h3>
              <div class="form-grid">
                <div class="form-field">
                  <label for="manuelDebut">Heure de début</label>
                  <input id="manuelDebut" v-model="nouvelleOccurrence.heureDebut" type="time" required :disabled="enCours" />
                </div>
                <div class="form-field">
                  <label for="manuelFin">Heure de fin</label>
                  <input id="manuelFin" v-model="nouvelleOccurrence.heureFin" type="time" required :disabled="enCours" />
                </div>
              </div>
              <div class="form-field">
                <label for="manuelPriorite">Priorité</label>
                <select id="manuelPriorite" v-model="nouvelleOccurrence.taskPriorityId" :disabled="enCours"
                  :required="!tacheManuelleSelectionnee.taskPriorityId">
                  <option value="">Priorité de la tâche par défaut</option>
                  <option v-for="priorite in choixPriorites" :key="priorite.id" :value="String(priorite.id)">
                    {{ priorite.task_priority }}
                  </option>
                </select>
              </div>
              <button class="btn btn-primary btn-sm align-self-start" type="button" :disabled="enCours"
                @click="creerNouvelleOccurrence('manuel')">
                {{ enCours ? 'Création…' : 'Créer cet horaire' }}
              </button>
            </div>
          </div>

          <div class="form-field">
            <label for="commentaireManuel">Commentaire (facultatif)</label>
            <textarea id="commentaireManuel" v-model="formulaire.comment" rows="2"
              placeholder="Précisions pour l'employé…" :disabled="enCours"></textarea>
          </div>

          <div v-if="erreurModal" class="form-alert mt-0" role="alert">{{ erreurModal }}</div>

          <footer class="dialog-actions">
            <button class="btn btn-outline-secondary" type="button" :disabled="enCours" @click="fermerModalManuelle">Annuler</button>
            <button class="btn btn-success" type="submit"
              :disabled="enCours || !formulaire.accountId || !formulaire.taskId || !formulaire.occurrenceId">
              {{ enCours ? 'Enregistrement…' : 'Assigner la tâche' }}
            </button>
          </footer>
        </form>
      </section>
    </div>

    <div v-if="alerteChevauchement" class="dialog-overlay" role="presentation" @click.self="alerteChevauchement = ''">
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="titreChevauchement">
        <div class="dialog__icon" aria-hidden="true">!</div>
        <h2 id="titreChevauchement">Horaire déjà utilisé</h2>
        <p role="alert">{{ alerteChevauchement }}</p>
        <div class="dialog-actions">
          <button class="btn btn-primary" type="button" @click="alerteChevauchement = ''">Compris</button>
        </div>
      </section>
    </div>

    <div v-if="assignationASupprimer" class="dialog-overlay" role="presentation"
      @click.self="!enCours && (assignationASupprimer = null)">
      <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="titreSuppression">
        <h2 id="titreSuppression">Retirer cette assignation ?</h2>
        <div class="stack">
          <p><strong>{{ assignationASupprimer.titre }}</strong></p>
          <p>Ses sous-tâches, commentaires et états seront supprimés.</p>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-outline-secondary" type="button" :disabled="enCours" @click="assignationASupprimer = null">Annuler</button>
          <button class="btn btn-danger" type="button" :disabled="enCours" @click="supprimerAssignation">Confirmer la suppression</button>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup>
import { watch, onMounted, ref } from 'vue'
import AssignmentSummary from '../components/assignations/AssignmentSummary.vue'
import AssignmentWeekNavigator from '../components/assignations/AssignmentWeekNavigator.vue'
import AssignmentEmployeeRow from '../components/assignations/AssignmentEmployeeRow.vue'
import { useAssignmentStore } from '../stores/assignmentStore.js'
import { useAssignmentUi } from '../composables/assignations/useAssignmentUi.js'
import { useAssignmentJournee } from '../composables/assignations/useAssignmentJournee.js'
import { useAssignmentManuelle } from '../composables/assignations/useAssignmentManuelle.js'
import { useAssignmentHoraires } from '../composables/assignations/useAssignmentHoraires.js'
import { useAssignmentActions } from '../composables/assignations/useAssignmentActions.js'
import { useAssignmentSemaine } from '../composables/assignations/useAssignmentSemaine.js'
import { debutSemaine } from '../utils/planningWeek.js'
import { nomEmploye, initiales, heure } from '../utils/assignmentRules.js'

const store = useAssignmentStore()
const ui = useAssignmentUi()
const journee = useAssignmentJournee(store, ui)
const manuel = useAssignmentManuelle({ store, journee, ui })
const horaires = useAssignmentHoraires({ store, journee, manuel, ui })
const actions = useAssignmentActions({ store, journee, ui })
const planification = useAssignmentSemaine({ store, journee, ui })

const { journees, postes, employesDisponibles, chargementSemaine,
  choixTaches, choixPriorites, chargementJournee, chargementChoix } = store
const {
  enCours, erreur, erreurModal, messageSucces, confirmationAuto, modalManuelle,
  alerteChevauchement, assignationASupprimer, modifierOccurrenceVisible,
  occurrenceModificationId, formulaireCreationHoraireModification,
} = ui
const {
  dateSelectionnee, rechercheEmploye, employeIdSelectionne, indexTache,
  jourSelectionne, tachesSelectionnees, tacheCourante, nombreTaches,
  nombreTerminees, dateLongue, journeesFiltrees,
  selectionnerEmploye, changerIndex, chargerJournee,
} = journee
const {
  formulaire, nouvelleOccurrence, formulaireCreationOccurrence,
  tacheManuelleSelectionnee, occurrencesPourTache,
  ouvrirAssignationManuelle, fermerModalManuelle, changerTacheManuelle,
} = manuel
const {
  nouvelHoraireModification, libellePriorite, libelleOccurrence,
  occurrencesPourModification, creerNouvelleOccurrence,
  ouvrirModificationOccurrence, enregistrerModificationOccurrence,
} = horaires
const { supprimerAssignation: supprimerAssignationOriginal } = actions
const {
  confirmationReset, ajoutOuvert, employeAAjouter, semaineGeneree,
  regenerationNecessaire, naviguerSemaine, choisirJour, chargerSemaine,
  genererOuReinitialiser, regenererJour, ouvrirAjout, ajouterEmploye, changerPosteJour,
} = planification

async function supprimerAssignation() {
  await supprimerAssignationOriginal()
  await chargerSemaine()
}

async function assignerManuellementAvecMaj() {
  await manuel.assignerManuellement()
  await chargerSemaine()
}

async function confirmerRegenerationJour() {
  await regenererJour()
  if (!ui.erreur.value) confirmationAuto.value = false
}

onMounted(async () => {
  try { await store.chargerPostes() }
  catch (error) { ui.erreur.value = error.message || 'Impossible de charger les postes.' }
})

const derniereSemaine = ref('')

watch(dateSelectionnee, () => {
  confirmationAuto.value = false
  confirmationReset.value = false
  modalManuelle.value = false
  ajoutOuvert.value = false
  assignationASupprimer.value = null
  alerteChevauchement.value = ''
  store.invaliderChoix()
  const semaineActuelle = debutSemaine(dateSelectionnee.value)
  if (derniereSemaine.value !== semaineActuelle) {
    derniereSemaine.value = semaineActuelle
    void chargerSemaine()
  }
  void chargerJournee()
}, { immediate: true })
</script>
