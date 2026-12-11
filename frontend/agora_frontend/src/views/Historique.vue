<template>
  <main class="historique-page">
    <section class="historique-entete">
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

    <section class="historique-contenu">
      <div class="employes-section">
        <div class="section-entete">
          <div>
            <h2>Employés en service</h2>

            <span> {{ EmployeEnService.length }} employé(s) </span>
          </div>
        </div>

        <div v-if="EmployeEnService.length === 0" class="etat-vide">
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
            <div class="avatar-employe">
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
              class="badge-statut ms-auto me-2"
              :class="{ complete: !aDesTachesNonTerminees(employe) }"
            >
              {{ aDesTachesNonTerminees(employe) ? 'Non terminée' : 'Terminée' }}
            </span>

            <span class="fleche"> › </span>
          </button>
        </div>
      </div>

      <div class="taches-section">
        <div v-if="!employeSelectionne" class="aucune-selection">
          <div class="icone-selection">☷</div>

          <h2>Sélectionnez un employé</h2>

          <p>
            Cliquez sur un employé pour consulter immédiatement les tâches qui lui ont été assignées
            pour cette journée.
          </p>
        </div>

        <template v-else>
          <div class="employe-selectionne-entete">
            <div class="avatar-employe grand">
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

          <section class="progression-employe" aria-label="Progression des tâches">
            <div class="progression-details">
              <strong>Progression des tâches</strong>
              <span
                >{{ nombreTerminees }} / {{ EmployeTaches.length }} terminée(s) —
                {{ pourcentage }} %</span
              >
            </div>
            <div
              class="progression-piste"
              role="progressbar"
              aria-label="Tâches terminées"
              :aria-valuenow="pourcentage"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div class="progression-remplissage" :style="{ width: pourcentage + '%' }"></div>
            </div>
          </section>

          <section
            v-if="jourSoumis && (jourSoumis.comment || jourSoumis.commentImages?.length)"
            class="commentaire-journee"
          >
            <h3>Commentaire de la journée</h3>
            <p v-if="jourSoumis.comment">{{ jourSoumis.comment }}</p>
            <CommentImages
              v-if="jourSoumis.commentImages?.length"
              type="day"
              :target-id="jourSoumis.id"
              :images="jourSoumis.commentImages"
            />
          </section>

          <div v-if="EmployeTaches.length === 0" class="etat-vide">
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
                  class="badge-statut"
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

              <div
                v-if="tache.commentaire || tache.commentImages?.length"
                class="commentaire-tache"
              >
                <span>Commentaire</span>
                <p v-if="tache.commentaire">{{ tache.commentaire }}</p>
                <CommentImages
                  v-if="tache.commentImages?.length"
                  type="task"
                  :target-id="tache.id"
                  :images="tache.commentImages"
                />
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
                      v-if="
                        sousTache.SousTachesAFaire?.commentaire ||
                        sousTache.SousTachesAFaire?.commentImages?.length
                      "
                      class="commentaire-sous-tache"
                    >
                      <p v-if="sousTache.SousTachesAFaire?.commentaire">
                        {{ sousTache.SousTachesAFaire.commentaire }}
                      </p>
                      <CommentImages
                        v-if="
                          sousTache.SousTachesAFaire?.commentImages?.length &&
                          sousTache.workDaySubTaskId
                        "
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
<style scoped>
.historique-page {
  padding: 28px;
  background: #f5f6f8;
  min-height: 100vh;
}

.historique-entete,
.date-actions,
.carte-employe,
.employe-selectionne-entete,
.tache-entete,
.infos-tache,
.sous-tache {
  display: flex;
  align-items: center;
}

.historique-entete {
  justify-content: space-between;
  margin-bottom: 24px;
}

.historique-entete h1,
.section-entete h2,
.employe-selectionne-entete h2,
.tache-entete h3 {
  margin: 0;
}

.historique-entete p,
.employe-selectionne-entete span,
.infos-employe span,
.local-tache,
.description-tache,
.contenu-sous-tache p {
  color: #6c757d;
}

.date-actions {
  gap: 10px;
}

.date-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.date-field input,
.btn-refresh {
  padding: 9px 12px;
  border-radius: 8px;
}

.date-field input {
  border: 1px solid #ccc;
}

.btn-refresh {
  border: 0;
  background: #212529;
  color: white;
  cursor: pointer;
}

.historique-contenu {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 22px;
}

.employes-section,
.taches-section {
  background: white;
  padding: 20px;
  border: 1px solid #ddd;
  border-radius: 12px;
  min-height: 560px;
}

.liste-employes,
.liste-taches {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.carte-employe {
  gap: 12px;
  padding: 12px;
  width: 100%;
  border: 1px solid #ddd;
  border-radius: 9px;
  background: white;
  cursor: pointer;
  text-align: left;
}

.carte-employe:hover,
.carte-employe.selectionne {
  background: #f1f3f5;
  border-color: #444;
}

.avatar-employe {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: #212529;
  color: white;
  display: grid;
  place-items: center;
  font-weight: bold;
}

.avatar-employe.grand {
  width: 52px;
  height: 52px;
}

.infos-employe {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.fleche {
  font-size: 1.6rem;
  color: #999;
}

.employe-selectionne-entete {
  gap: 12px;
  padding-bottom: 15px;
  margin-bottom: 18px;
  border-bottom: 1px solid #eee;
}

.carte-tache {
  padding: 16px;
  border: 1px solid #ddd;
  border-radius: 10px;
}

.tache-entete {
  justify-content: space-between;
  align-items: flex-start;
}

.badge-statut {
  padding: 5px 9px;
  border-radius: 20px;
  background: #fff3cd;
  font-size: 0.8rem;
}

.badge-statut.complete,
.etat-sous-tache.complete {
  background: #198754;
  color: white;
}

.infos-tache {
  gap: 16px;
  margin-top: 10px;
  font-size: 0.85rem;
}

.commentaire-tache,
.commentaire-sous-tache {
  margin-top: 10px;
  padding: 9px;
  background: #f8f9fa;
  border-radius: 7px;
}

.bloc-sous-taches {
  margin-top: 16px;
}

.sous-tache {
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid #eee;
}

.etat-sous-tache {
  width: 21px;
  height: 21px;
  border: 2px solid #ccc;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.contenu-sous-tache {
  flex: 1;
}

.etat-vide,
.aucune-selection {
  text-align: center;
  color: #777;
  padding: 50px 20px;
}

.aucune-selection {
  padding-top: 150px;
}

@media (max-width: 850px) {
  .historique-entete {
    align-items: stretch;
    flex-direction: column;
  }

  .historique-contenu {
    grid-template-columns: 1fr;
  }

  .employes-section,
  .taches-section {
    min-height: auto;
  }
}

.progression-employe {
  margin: -5px 0 18px;
}
.progression-details {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 7px;
  font-size: 0.9rem;
}
.progression-details span {
  color: #495057;
}
.progression-piste {
  height: 12px;
  border-radius: 99px;
  background: #e9ecef;
  overflow: hidden;
}
.progression-remplissage {
  height: 100%;
  background: #198754;
  border-radius: inherit;
  transition: width 0.2s ease;
}
.commentaire-journee {
  padding: 13px;
  margin-bottom: 16px;
  border: 1px solid #dce8df;
  border-radius: 10px;
  background: #f4faf6;
}
.commentaire-journee h3 {
  font-size: 1rem;
  margin: 0 0 8px;
}
.commentaire-journee p,
.commentaire-sous-tache p {
  white-space: pre-wrap;
  margin: 0 0 7px;
}
@media (max-width: 500px) {
  .progression-details {
    flex-direction: column;
    gap: 1px;
  }
}
</style>
