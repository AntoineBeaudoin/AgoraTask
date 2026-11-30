<template>
  <main class="historique-page">
    <section class="page-header">
      <div>
        <h1>Historique des tâches</h1>

        <p>
          Consultez les employés en service et les tâches qui leur ont été assignées pour une
          journée donnée.
        </p>
      </div>

      <div class="date-actions">
        <div class="date-field">
          <label for="dateHistorique"> Date </label>

          <input id="dateHistorique" v-model="dateHistorique" type="date" />
        </div>
      </div>
    </section>

    <section class="split">
      <div class="panel panel--padded">
        <div class="section-entete">
          <div>
            <h2>Employés en service</h2>

            <span> {{ EmployeEnService.length }} employé(s) </span>
          </div>
        </div>

        <div v-if="EmployeEnService.length === 0" class="empty-state">
          Aucun employé en service pour cette journée.
        </div>

        <div v-else class="liste-employes">
          <button
            v-for="employe in EmployeEnService"
            :key="employe.id"
            class="carte-employe"
            :class="{
              selectionne: employeSelectionne?.id === employe.id,
            }"
            @click="selectionnerEmploye(employe)"
          >
            <div class="avatar">
              {{ employe.prenom?.charAt(0) }}
              {{ employe.nom?.charAt(0) }}
            </div>

            <div class="infos-employe">
              <strong>
                {{ employe.prenom }}
                {{ employe.nom }}
              </strong>

              <span>
                {{ employe.role?.replaceAll('_', ' ') }}
              </span>
            </div>
            <span
              class="status-badge status-badge--warning ms-auto me-2"
              :class="{ complete: !aDesTachesNonTerminees(employe) }"
            >
              {{ aDesTachesNonTerminees(employe) ? 'Non terminée' : 'Terminée' }}
            </span>

            <span class="fleche"> › </span>
          </button>
        </div>
      </div>

      <div class="panel panel--padded">
        <div v-if="!employeSelectionne" class="empty-state empty-state--tall">
          <div class="icone-selection">☷</div>

          <h2>Sélectionnez un employé</h2>

          <p>
            Cliquez sur un employé pour consulter immédiatement les tâches qui lui ont été assignées
            pour cette journée.
          </p>
        </div>

        <template v-else>
          <div class="employe-selectionne-entete">
            <div class="avatar avatar--lg">
              {{ employeSelectionne.prenom?.charAt(0) }}
              {{ employeSelectionne.nom?.charAt(0) }}
            </div>

            <div>
              <h2>
                {{ employeSelectionne.prenom }}
                {{ employeSelectionne.nom }}
              </h2>

              <span>
                {{ dateHistorique }}
              </span>

              <div class="mt-1">
                <strong>{{ EmployeTaches.length }}</strong> tâche(s) assignée(s)
              </div>
            </div>
          </div>

          <div v-if="EmployeTaches.length === 0" class="empty-state">
            Aucune tâche trouvée pour cet employé pour cette journée.
          </div>

          <div v-else class="liste-taches">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <span class="text-secondary">
                Tâche {{ indexTache + 1 }} / {{ EmployeTaches.length }}
              </span>

              <div class="d-flex gap-2">
                <button
                  class="btn btn-outline-dark btn-sm"
                  :disabled="indexTache === 0"
                  aria-label="Tâche précédente"
                  @click="indexTache--"
                >
                  ←
                </button>

                <button
                  class="btn btn-outline-dark btn-sm"
                  :disabled="indexTache >= EmployeTaches.length - 1"
                  aria-label="Tâche suivante"
                  @click="indexTache++"
                >
                  →
                </button>
              </div>
            </div>

            <article
              v-for="tache in EmployeTaches.slice(indexTache, indexTache + 1)"
              :key="tache.id"
              class="carte-tache"
            >
              <div class="tache-entete">
                <div>
                  <h3>
                    {{ tache.occurrence_de_tache?.task?.title }}
                  </h3>

                  <span v-if="tache.occurrence_de_tache?.task?.room" class="local-tache">
                    {{ tache.occurrence_de_tache.task.room }}
                  </span>
                </div>

                <span
                  class="status-badge status-badge--warning"
                  :class="{
                    complete: tache.isCompleted,
                  }"
                >
                  {{ tache.isCompleted ? 'Terminée' : 'Non terminée' }}
                </span>
              </div>

              <div class="infos-tache">
                <span>
                  {{ tache.occurrence_de_tache?.heureDebut }}

                  -

                  {{ tache.occurrence_de_tache?.heureFin }}
                </span>

                <span>
                  Priorité :
                  {{ tache.occurrence_de_tache?.priorite }}
                </span>
              </div>

              <p v-if="tache.occurrence_de_tache?.task?.description" class="description-tache">
                {{ tache.occurrence_de_tache.task.description }}
              </p>

              <div v-if="tache.commentaire" class="commentaire-tache">
                <span> Commentaire </span>

                <p>
                  {{ tache.commentaire }}
                </p>
              </div>

              <div class="bloc-sous-taches">
                <h4>Sous-tâches</h4>

                <div
                  v-if="!tache.sous_taches || tache.sous_taches.length === 0"
                  class="aucune-sous-tache"
                >
                  Aucune sous-tâche.
                </div>

                <div v-for="sousTache in tache.sous_taches" :key="sousTache.id" class="sous-tache">
                  <div
                    class="etat-sous-tache"
                    :class="{
                      complete: sousTache.SousTachesAFaire?.isCompleted,
                    }"
                  >
                    {{ sousTache.SousTachesAFaire?.isCompleted ? '✓' : '' }}
                  </div>

                  <div class="contenu-sous-tache">
                    <strong>
                      {{ sousTache.titre }}
                    </strong>

                    <p v-if="sousTache.description">
                      {{ sousTache.description }}
                    </p>

                    <div
                      v-if="sousTache.SousTachesAFaire?.commentaire"
                      class="commentaire-sous-tache"
                    >
                      {{ sousTache.SousTachesAFaire.commentaire }}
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
import { ref, onMounted, watch } from 'vue'
import { apiFetch } from '../utils/api.js'

const dateHistorique = ref('')
const EmployeEnService = ref([])
const EmployeTaches = ref([])
const employeSelectionne = ref(null)
const indexTache = ref(0)

watch(dateHistorique, async (newDate) => {
  rafraichirHistorique()
})

async function getEmployeEnService() {
  try {
    const data = await apiFetch('/historique?date=' + dateHistorique.value, {
      method: 'GET',
    })

    EmployeEnService.value = data.data
  } catch (error) {
    console.error('Erreur lors de la récupération des employés en service :', error)
  }
}
onMounted(async () => {
  const today = new Date()

  dateHistorique.value =
    today.getFullYear() +
    '-' +
    String(today.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(today.getDate()).padStart(2, '0')

  await getEmployeEnService()
})
async function getEmployeTaches(compteId) {
  try {
    const data = await apiFetch('/historique/' + compteId + '?date=' + dateHistorique.value, {
      method: 'GET',
    })

    EmployeTaches.value = data.data
  } catch (error) {
    console.error("Erreur lors de la récupération des tâches de l'employé :", error)
  }
}

async function selectionnerEmploye(employe) {
  employeSelectionne.value = employe
  indexTache.value = 0
  await getEmployeTaches(employe.id)
}

async function rafraichirHistorique() {
  employeSelectionne.value = null
  EmployeTaches.value = []
  indexTache.value = 0
  await getEmployeEnService()
}
function aDesTachesNonTerminees(employe) {
  return employe.aDesTachesNonTerminees === true
}
</script>