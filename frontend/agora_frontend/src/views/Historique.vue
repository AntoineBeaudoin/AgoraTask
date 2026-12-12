<template>
  <main class="page">
    <section class="page-header">
      <div class="page-header__text">
        <h1>Historique des tâches</h1>

        <p>
          Consultez les employés en service et les tâches qui leur ont été assignées pour une
          journée donnée.
        </p>
      </div>

      <div class="page-header__actions">
        <div class="form-field">
          <label for="dateHistorique">Date</label>
          <input id="dateHistorique" v-model="dateHistorique" type="date" />
        </div>
      </div>
    </section>

    <section class="split split--stretch">
      <!-- ===== Employés en service ===== -->
      <div class="panel panel--padded panel--tall">
        <div class="section-heading">
          <h2>Employés en service</h2>
          <p>{{ EmployeEnService.length }} employé(s)</p>
        </div>

        <div v-if="EmployeEnService.length === 0" class="empty-state">
          Aucun employé en service pour cette journée.
        </div>

        <div v-else class="stack">
          <button
            v-for="employe in EmployeEnService"
            :key="employe.id"
            type="button"
            class="select-row"
            :class="{ 'is-selected': employeSelectionne?.id === employe.id }"
            :aria-pressed="employeSelectionne?.id === employe.id"
            @click="selectionnerEmploye(employe)"
          >
            <div class="avatar" aria-hidden="true">
              {{ employe.prenom?.charAt(0) }}{{ employe.nom?.charAt(0) }}
            </div>

            <div class="select-row__body">
              <strong>{{ employe.prenom }} {{ employe.nom }}</strong>
              <span>{{ employe.role?.replaceAll('_', ' ') }}</span>
            </div>

            <span
              class="status-badge ms-auto me-2"
              :class="aDesTachesNonTerminees(employe) ? 'status-badge--warning' : 'status-badge--success'"
            >
              {{ aDesTachesNonTerminees(employe) ? 'Non terminée' : 'Terminée' }}
            </span>

            <span class="select-row__chevron" aria-hidden="true">›</span>
          </button>
        </div>
      </div>

      <!-- ===== Tâches de l'employé sélectionné ===== -->
      <div class="panel panel--padded panel--tall">
        <div v-if="!employeSelectionne" class="empty-state empty-state--tall">
          <div class="empty-state__icon" aria-hidden="true">☷</div>
          <h2>Sélectionnez un employé</h2>
          <p>
            Cliquez sur un employé pour consulter immédiatement les tâches qui lui ont été assignées
            pour cette journée.
          </p>
        </div>

        <template v-else>
          <div class="profile-header">
            <div class="avatar avatar--lg" aria-hidden="true">
              {{ employeSelectionne.prenom?.charAt(0) }}{{ employeSelectionne.nom?.charAt(0) }}
            </div>

            <div>
              <h2>{{ employeSelectionne.prenom }} {{ employeSelectionne.nom }}</h2>
              <span>{{ dateHistorique }}</span>
              <div class="mt-1">
                <strong>{{ EmployeTaches.length }}</strong> tâche(s) assignée(s)
              </div>
            </div>
          </div>

          <!-- Progression -->
          <section class="mb-3" aria-label="Progression des tâches">
            <div class="d-flex flex-wrap justify-content-between gap-2 mb-2 small">
              <strong>Progression des tâches</strong>
              <span class="muted">
                {{ nombreTerminees }} / {{ EmployeTaches.length }} terminée(s) — {{ pourcentage }} %
              </span>
            </div>
            <div
              class="progress"
              role="progressbar"
              aria-label="Tâches terminées"
              :aria-valuenow="pourcentage"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div class="progress-bar" :style="{ width: pourcentage + '%' }"></div>
            </div>
          </section>

          <!-- Commentaire de la journée -->
          <section
            v-if="jourSoumis && (jourSoumis.comment || jourSoumis.commentImages?.length)"
            class="inset inset--accent mb-3"
          >
            <h3 class="h6 fw-bold mb-2">Commentaire de la journée</h3>
            <p v-if="jourSoumis.comment" class="text-pre-wrap mb-0">{{ jourSoumis.comment }}</p>
            <CommentImages
              v-if="jourSoumis.commentImages?.length"
              type="day"
              :target-id="jourSoumis.id"
              :images="jourSoumis.commentImages"
            />
          </section>

          <div v-if="EmployeTaches.length === 0" class="empty-state">
            Aucune tâche trouvée pour cet employé pour cette journée.
          </div>

          <div v-else class="stack">
            <nav class="cluster justify-content-between muted small" aria-label="Navigation entre les tâches">
              <span>Tâche <strong>{{ indexTache + 1 }}</strong> / {{ EmployeTaches.length }}</span>

              <div class="cluster">
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  :disabled="indexTache === 0"
                  aria-label="Tâche précédente"
                  @click="indexTache--"
                >
                  ←
                </button>
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  :disabled="indexTache >= EmployeTaches.length - 1"
                  aria-label="Tâche suivante"
                  @click="indexTache++"
                >
                  →
                </button>
              </div>
            </nav>

            <article
              v-for="tache in EmployeTaches.slice(indexTache, indexTache + 1)"
              :key="tache.id"
              class="task-card"
            >
              <div class="task-card__header">
                <div>
                  <h3>{{ tache.occurrence_de_tache?.task?.title }}</h3>
                  <span v-if="tache.occurrence_de_tache?.task?.room" class="muted">
                    {{ tache.occurrence_de_tache.task.room }}
                  </span>
                </div>

                <span
                  class="status-badge"
                  :class="tache.isCompleted ? 'status-badge--success' : 'status-badge--warning'"
                >
                  {{ tache.isCompleted ? 'Terminée' : 'Non terminée' }}
                </span>
              </div>

              <div class="task-card__meta">
                <span>{{ tache.occurrence_de_tache?.heureDebut }} - {{ tache.occurrence_de_tache?.heureFin }}</span>
                <span>Priorité : {{ tache.occurrence_de_tache?.priorite }}</span>
              </div>

              <p v-if="tache.occurrence_de_tache?.task?.description" class="muted mt-3">
                {{ tache.occurrence_de_tache.task.description }}
              </p>

              <div v-if="tache.commentaire || tache.commentImages?.length" class="note">
                <strong>Commentaire</strong>
                <p v-if="tache.commentaire">{{ tache.commentaire }}</p>
                <CommentImages
                  v-if="tache.commentImages?.length"
                  type="task"
                  :target-id="tache.id"
                  :images="tache.commentImages"
                />
              </div>

              <div class="task-card__section">
                <h4>Sous-tâches</h4>

                <p v-if="!tache.sous_taches || tache.sous_taches.length === 0" class="muted">
                  Aucune sous-tâche.
                </p>

                <div v-for="sousTache in tache.sous_taches" :key="sousTache.id" class="checklist__item">
                  <div
                    class="checklist__mark"
                    :class="{ 'is-done': sousTache.SousTachesAFaire?.isCompleted }"
                    aria-hidden="true"
                  >
                    {{ sousTache.SousTachesAFaire?.isCompleted ? '✓' : '' }}
                  </div>
                  <span class="visually-hidden">
                    {{ sousTache.SousTachesAFaire?.isCompleted ? 'Terminée :' : 'À faire :' }}
                  </span>

                  <div class="checklist__body">
                    <strong>{{ sousTache.titre }}</strong>
                    <p v-if="sousTache.description" class="mb-0">{{ sousTache.description }}</p>

                    <div
                      v-if="
                        sousTache.SousTachesAFaire?.commentaire ||
                        sousTache.SousTachesAFaire?.commentImages?.length
                      "
                      class="note"
                    >
                      <p v-if="sousTache.SousTachesAFaire?.commentaire">
                        {{ sousTache.SousTachesAFaire.commentaire }}
                      </p>
                      <CommentImages
                        v-if="sousTache.SousTachesAFaire?.commentImages?.length && sousTache.workDaySubTaskId"
                        type="subtask"
                        :target-id="sousTache.workDaySubTaskId"
                        :images="sousTache.SousTachesAFaire.commentImages"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>

<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { apiFetch } from '../utils/api.js'
import CommentImages from '../components/assignations/CommentImages.vue'

const dateHistorique = ref('')
const EmployeEnService = ref([])
const EmployeTaches = ref([])
const employeSelectionne = ref(null)
const jourSoumis = ref(null)
const indexTache = ref(0)
const nombreTerminees = computed(
  () => EmployeTaches.value.filter((tache) => tache.isCompleted === true).length,
)
const pourcentage = computed(() =>
  EmployeTaches.value.length
    ? Math.round((nombreTerminees.value / EmployeTaches.value.length) * 100)
    : 0,
)
let requeteListe = 0
let requeteSelection = 0

async function getEmployeEnService() {
  const id = ++requeteListe
  try {
    const data = await apiFetch('/historique?date=' + encodeURIComponent(dateHistorique.value), {
      method: 'GET',
    })
    if (id !== requeteListe) return
    EmployeEnService.value = Array.isArray(data?.data) ? data.data : []
  } catch (error) {
    if (id !== requeteListe) return
    EmployeEnService.value = []
    console.error('Erreur lors de la récupération des employés en service :', error)
  }
}

async function selectionnerEmploye(employe) {
  const id = ++requeteSelection
  employeSelectionne.value = employe
  EmployeTaches.value = []
  jourSoumis.value = null
  indexTache.value = 0
  const suffixe = `?date=${encodeURIComponent(dateHistorique.value)}`
  const [taches, jour] = await Promise.allSettled([
    apiFetch(`/historique/${employe.id}${suffixe}`, { method: 'GET' }),
    apiFetch(`/historique/history/${employe.id}${suffixe}`, { method: 'GET' }),
  ])
  if (id !== requeteSelection) return
  if (taches.status === 'fulfilled') {
    EmployeTaches.value = Array.isArray(taches.value?.data) ? taches.value.data : []
  } else {
    EmployeTaches.value = []
    if (taches.reason?.status !== 404 && taches.reason?.statusCode !== 404) {
      console.error('Erreur lors de la récupération des tâches :', taches.reason)
    }
  }
  if (jour.status === 'fulfilled') jourSoumis.value = jour.value?.data ?? null
}

async function rafraichirHistorique() {
  ++requeteSelection
  employeSelectionne.value = null
  EmployeTaches.value = []
  jourSoumis.value = null
  indexTache.value = 0
  await getEmployeEnService()
}

function aDesTachesNonTerminees(employe) {
  return employe.aDesTachesNonTerminees === true
}

watch(dateHistorique, rafraichirHistorique)

onMounted(() => {
  const today = new Date()
  dateHistorique.value = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
})
</script>