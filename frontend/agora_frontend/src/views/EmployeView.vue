
<template>
  <section class="container py-5 employee-view">

    <div class="employee-calendar mb-4">
      <div class="calendar-controls d-flex align-items-center justify-content-center gap-3">

        <button type="button" class="btn btn-outline-success calendar-nav" aria-label="Jour précédent"
          :disabled="selectedDate <= today" @click="changeDate(-1)">
          <i class="bi bi-chevron-left"></i>
        </button>

        <div class="text-center">
          <label for="selectedDate" class="form-label small fw-bold mb-1">
            Calendrier
          </label>

          <input id="selectedDate" type="date" class="form-control text-center" :min="today" :value="selectedDate"
            :max="maxSelectableDate" @change="selectDate($event.target.value)" />
        </div>

        <button type="button" class="btn btn-outline-success calendar-nav" aria-label="Jour suivant"
          :disabled="selectedDate >= maxSelectableDate" @click="changeDate(1)">
          <i class="bi bi-chevron-right"></i>
        </button>

      </div>

      <h1 class="mt-4 mb-0 text-center">
        Tâches pour {{ authStore.getFullName() }} le {{ formattedSelectedDate }}
      </h1>
    </div>

    <TaskDescriptionModal />
    <button
      class="btn btn-success mb-3"
      @click="printPage()"
      v-if="taskStore.myTasksLoaded && taskStore.myTasks.length > 0"
    >
      <i class="bi bi-printer" aria-hidden="true"></i> Imprimer l'horaire
    </button>

    <button
      type="button"
      class="btn btn-outline-dark mb-3 ms-2"
      @click="downloadPdfForm()"
      v-if="taskStore.myTasksLoaded && taskStore.myTasks.length > 0"
    >
      <i class="bi bi-qr-code" aria-hidden="true"></i> Formulaire PDF (QR)
    </button>

    <RouterLink
      to="/scan"
      class="btn btn-primary mb-3 ms-2"
      v-if="taskStore.myTasksLoaded && taskStore.myTasks.length > 0 && !taskStore.isDaySubmitted && !isFutureDate"
    >
      <i class="bi bi-camera" aria-hidden="true"></i> Numériser un formulaire
    </RouterLink>

    <p
      v-if="taskStore.myTasksLoaded && taskStore.myTasks.length === 0"
      class="text-center text-muted"
    >
      Aucune tâche ne vous est assignée.
    </p>

    <form
      v-else
      class="mx-auto"
      @submit.prevent="submit"
      @reset.prevent="loadSelectedDay(selectedDate)"
    >
      <div
        v-if="taskStore.myTasks.length > 1"
        class="d-flex flex-wrap align-items-center gap-2 mb-3 task-sort-actions"
        role="group"
        aria-label="Trier les tâches"
      >
        <span class="text-muted small me-1">Trier par</span>
        <button
          id="tri-heure-fin"
          type="button"
          class="btn btn-sm"
          :class="critereTri === 'heureFin' ? 'btn-success' : 'btn-outline-success'"
          :aria-pressed="critereTri === 'heureFin'"
          @click="critereTri = 'heureFin'"
        >
          Heure de fin
        </button>
        <button
          id="tri-priorite"
          type="button"
          class="btn btn-sm"
          :class="critereTri === 'priorite' ? 'btn-success' : 'btn-outline-success'"
          :aria-pressed="critereTri === 'priorite'"
          @click="critereTri = 'priorite'"
        >
          Priorité
        </button>
      </div>

      <div v-for="task in tachesTriees" :key="task.tacheAFaireId" class="card mb-3">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center">
            <div class="form-check d-flex align-items-center gap-2">
              <input class="form-check-input" type="checkbox" :id="'task-' + task.tacheAFaireId"
                v-model="task.isCompleted" :disabled="isFutureDate || taskStore.isDaySubmitted"
                @change="toggleTaskCompletion(task)" />

              <label class="form-check-label" :for="'task-' + task.tacheAFaireId">
                {{ task.title }}

                <span class="badge bg-secondary ms-2"> Début : {{ task.heureDebut }} </span>
                <span class="badge bg-secondary ms-2"> Fin : {{ task.heureFin }} </span>
                <span v-if="task.room" class="badge bg-secondary ms-2">
                  Local : {{ task.room }}
                </span>
                <button
                  type="button"
                  class="d-inline-block btn btn-outline-success btn-sm ms-2"
                  :aria-expanded="isTaskCommentOpen(task)"
                  @click="toggleTaskComment(task)"
                >
                  {{ isTaskCommentOpen(task) ? 'Masquer' : 'Commenter' }}
                </button>
              </label>
            </div>

            <div class="d-flex gap-2">
              <button
                type="button"
                class="btn btn-outline-success btn-sm task-details-btn"
                @click="openTaskDetails(task)"
              >
                Détails
              </button>
            </div>
          </div>

          <div class="mt-2">
            <div v-if="isTaskCommentOpen(task)" class="mt-1">
              <label class="form-label small fw-bold mb-1"> Commentaire – {{ task.title }} </label>

              <textarea
                class="form-control form-control-sm"
                rows="2"
                maxlength="1000"
                placeholder="Commentaire sur cette tâche"
                :id="'comment-' + task.tacheAFaireId"
                :readonly="isFutureDate || taskStore.isDaySubmitted"
                v-model="task.commentaire"
                @change="save"
              ></textarea>
              <CommentImages
                v-if="task.tacheAFaireId"
                type="task"
                :target-id="task.tacheAFaireId"
                :images="task.commentImages ?? []"
                :editable="!isFutureDate && !taskStore.isDaySubmitted"
                @update:images="mettreAJourImages(task, $event)"
              />
            </div>
          </div>

          <div v-for="sub in task.sousTaches" :key="sub.id" class="ms-4 mt-2">
            <div class="d-flex align-items-center gap-2">
              <div class="form-check mb-0">
                <input class="form-check-input" type="checkbox" :id="'sub-' + subKey(task, sub)"
                  v-model="sub.isCompleted" :disabled="isFutureDate || taskStore.isDaySubmitted"
                  @change="toggleSubTaskCompletion(task)" />
                <label class="form-check-label" :for="'sub-' + subKey(task, sub)">
                  {{ sub.titre }}
                </label>
              </div>

              <button
                type="button"
                class="btn btn-outline-success btn-sm"
                :aria-expanded="isSubCommentOpen(task, sub)"
                @click="toggleSubComment(task, sub)"
              >
                {{ isSubCommentOpen(task, sub) ? 'Masquer' : 'Commenter' }}
              </button>
            </div>

            <div v-if="isSubCommentOpen(task, sub)" class="mt-1">
              <label class="form-label small fw-bold mb-1"> Commentaire – {{ sub.titre }} </label>

              <textarea
                class="form-control form-control-sm"
                rows="2"
                maxlength="1000"
                placeholder="Commentaire sur cette sous-tâche"
                :id="'sub-comment-' + subKey(task, sub)"
                :readonly="isFutureDate || taskStore.isDaySubmitted"
                v-model="sub.commentaire"
                @change="save"
              ></textarea>
              <CommentImages
                v-if="sub.workDaySubTaskId"
                type="subtask"
                :target-id="sub.workDaySubTaskId"
                :images="sub.commentImages ?? []"
                :editable="!isFutureDate && !taskStore.isDaySubmitted"
                @update:images="mettreAJourImages(sub, $event)"
              />
            </div>
          </div>
        </div>

        <div
          v-if="printing || detailledTasks.has(task.tacheAFaireId)"
          class="card-footer bg-light task-details"
        >
          <TaskPdfPreview :documents="task.documents ?? []" />
          <TaskExternalLinks :links="task.externalLinks ?? []" />
        </div>
      </div>

      <div class="card-footer">
        <label for="dailyComment" class="form-label">Commentaire de la journée</label>
        <textarea
          class="form-control"
          rows="2"
          maxlength="1000"
          id="dailyComment"
          name="dailyComment"
          :readonly="isFutureDate || taskStore.isDaySubmitted"
          v-model="taskStore.dailyComment"
          @change="save"
        ></textarea>
        <CommentImages
          v-if="journeeId"
          type="day"
          :target-id="journeeId"
          :images="taskStore.dailyCommentImages ?? []"
          :editable="!isFutureDate && !taskStore.isDaySubmitted"
          @update:images="mettreAJourImagesJournee"
        />
      </div>

      <div v-if="!taskStore.isDaySubmitted && !isFutureDate" class="d-flex justify-content-center gap-2 mt-4">
        <button
          type="submit"
          class="btn btn-success"
          id="btn-soumettre"
          :disabled="saving || !validation.valid"
        >
          Soumettre
        </button>
      </div>

      <p
        v-if="taskStore.isDaySubmitted"
        class="text-center text-success fw-bold mt-4"
        id="msg-soumission-reussie"
      >
        Journée soumise avec succès !
      </p>

      <p v-else-if="message && !isFutureDate" id="msg-erreur" class="text-center">
        {{ message }}
      </p>

      <p v-if="!taskStore.isDaySubmitted && !isFutureDate && !validation.valid && validation.message"
        class="text-center text-muted small mt-2" id="msg-validation">
        {{ validation.message }}
      </p>

      <p v-if="isFutureDate" class="text-center text-muted small mt-2" id="msg-future-date">
        La journée est dans le futur et ne peut donc pas être modifiée pour le moment.
      </p>
    </form>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useTaskStore } from '@/stores/taskStore.js'
import { useAuthStore } from '@/stores/auth'
import { useModalStore } from '@/stores/modalStore.js'
import { useScanStore } from '@/stores/scanStore.js'
import { todayString, addDays } from '@/utils/dateHelpers'
import TaskDescriptionModal from '@/components/tasks/TaskDescriptionModal.vue'
import TaskPdfPreview from '@/components/tasks/TaskPdfPreview.vue'
import TaskExternalLinks from '@/components/tasks/TaskExternalLinks.vue'
import CommentImages from '@/components/assignations/CommentImages.vue'
import 'bootstrap-icons/font/bootstrap-icons.css'

const taskStore = useTaskStore()
const authStore = useAuthStore()
const modalStore = useModalStore()
const detailledTasks = reactive(new Set())
const openSubComments = reactive(new Set())
const openTaskComments = reactive(new Set())
const saving = ref(false)
const message = ref('')
const printing = ref(false)
const critereTri = ref('heureFin')

const journeeId = computed(() => taskStore.workDayId)

function finEnMinutes(task) {
  const valeur = String(task.heureFin ?? task.occurrence?.heureFin ?? '')
  const match = /^(\d{1,2}):(\d{2})/.exec(valeur)
  return match ? Number(match[1]) * 60 + Number(match[2]) : Infinity
}

function poidsPriorite(task) {
  const poids = task.priorite?.weigth
  if (poids == null) return Infinity
  const valeur = Number(poids)
  return Number.isFinite(valeur) ? valeur : Infinity
}

function comparerNombres(a, b) {
  if (a === b) return 0
  return a < b ? -1 : 1
}

const tachesTriees = computed(() =>
  [...(taskStore.myTasks ?? [])].sort((a, b) => {
    const premier = critereTri.value === 'priorite' ? poidsPriorite(a) : finEnMinutes(a)
    const second = critereTri.value === 'priorite' ? poidsPriorite(b) : finEnMinutes(b)
    if (premier !== second) return comparerNombres(premier, second)
    return critereTri.value === 'priorite' ? comparerNombres(finEnMinutes(a), finEnMinutes(b)) : 0
  }),
)

function mettreAJourImages(cible, images) {
  cible.commentImages = images
}

function mettreAJourImagesJournee(images) {
  taskStore.dailyCommentImages = images
}

const today = todayString()
const selectedDate = ref(today)

const isFutureDate = computed(() => selectedDate.value > today)

function getSundayOfCurrentWeek(dateString) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  const daysUntilSunday = (7 - date.getDay()) % 7

  return addDays(dateString, daysUntilSunday)
}

const maxSelectableDate = getSundayOfCurrentWeek(today)

const formattedSelectedDate = computed(() => {
  const [year, month, day] = selectedDate.value.split('-')
  const date = new Date(Number(year), Number(month) - 1, Number(day))

  const formatted = new Intl.DateTimeFormat('fr-CA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)

  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
})

function changeDate(amount) {
  const newDate = addDays(selectedDate.value, amount)

  if (newDate < today || newDate > maxSelectableDate) return

  selectedDate.value = newDate
}

function selectDate(date) {
  if (!date || date < today || date > maxSelectableDate) return

  selectedDate.value = date
}

async function loadSelectedDay(date) {
  await taskStore.loadEmployeeInterface(date)
}

const validation = computed(() =>
  taskStore.myTasks.length > 0 ? taskStore.validateSubmission() : { valid: false, message: '' },
)

async function printPage() {
  printing.value = true

  await nextTick()

  await new Promise((resolve) =>
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve)
    }),
  )

  await new Promise((resolve) => setTimeout(resolve, 250))

  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  window.print()
}

async function downloadPdfForm() {
  message.value = ''
  try {
    const scanStore = useScanStore()
    await scanStore.downloadPrintablePdf(selectedDate.value)
  } catch (err) {
    message.value = err.message || 'Impossible de générer le formulaire PDF.'
  }
}

function isTaskCommentOpen(task) {
  return printing.value || openTaskComments.has(task.tacheAFaireId)
}

async function toggleTaskCompletion(task) {
  if (taskStore.isDaySubmitted || isFutureDate.value) return

  for (const sub of task.sousTaches ?? []) {
    sub.isCompleted = task.isCompleted
  }

  await save()
}

async function toggleSubTaskCompletion(task) {
  if (taskStore.isDaySubmitted || isFutureDate.value) return

  const subs = task.sousTaches ?? []

  task.isCompleted =
    subs.length > 0 && subs.every(sub => sub.isCompleted)

  await save()
}

function toggleTaskComment(task) {
  const id = task.tacheAFaireId

  if (openTaskComments.has(id)) {
    openTaskComments.delete(id)
  } else {
    openTaskComments.add(id)
  }
}

function subKey(task, sub) {
  return task.tacheAFaireId + '-' + sub.id
}

function isSubCommentOpen(task, sub) {
  return printing.value || openSubComments.has(subKey(task, sub))
}

function toggleSubComment(task, sub) {
  const key = subKey(task, sub)
  if (openSubComments.has(key)) {
    openSubComments.delete(key)
  } else {
    openSubComments.add(key)
  }
}

watch(selectedDate, async (newDate, oldDate) => {
  if (newDate === oldDate) return

  message.value = ''

  detailledTasks.clear()
  openSubComments.clear()
  openTaskComments.clear()

  if (!taskStore.isDaySubmitted && taskStore.workDayId) {
    await taskStore.saveProgress()
  }

  await loadSelectedDay(newDate)
})

watch(
  () => taskStore.myTasks,
  (tasks) => {
    for (const task of tasks ?? []) {
      if (task.commentaire || task.commentImages?.length) openTaskComments.add(task.tacheAFaireId)
      for (const sub of task.sousTaches ?? []) {
        if (sub.commentaire || sub.commentImages?.length) openSubComments.add(subKey(task, sub))
      }
    }
  },
  { immediate: true },
)

watch(
  () => taskStore.myTasks.map(task => ({
    id: task.tacheAFaireId,
    completed: task.isCompleted,
    subs: (task.sousTaches ?? []).map(sub => sub.isCompleted)
  })),
  () => {
    for (const task of taskStore.myTasks) {
      const subs = task.sousTaches ?? []
      const completedCount = subs.filter(sub => sub.isCompleted).length

      const checkbox = document.getElementById(
        'task-' + task.tacheAFaireId
      )

      if (checkbox) {
        checkbox.indeterminate =
          completedCount > 0 &&
          completedCount < subs.length
      }
    }
  },
  {
    deep: true,
    immediate: true,
    flush: 'post'
  }
)

async function openTaskDetails(task) {
  const fullTask = (await taskStore.getTaskById(task.id)) || {}
  modalStore.openTaskDescription({
    ...fullTask,
    ...task,
    images: task.images ?? fullTask.images ?? [],
    documents: task.documents ?? fullTask.documents ?? [],
    externalLinks: task.externalLinks ?? fullTask.externalLinks ?? [],
    occurrences: fullTask.occurrences ?? task.occurrences ?? [],
    sous_taches: fullTask.sous_taches ?? task.sousTaches ?? [],
  })
}

async function afterPrint() {
  printing.value = false
  await nextTick()
}

async function save() {
  if (taskStore.isDaySubmitted || isFutureDate.value) return

  saving.value = true
  message.value = ''

  try {
    const ok = await taskStore.saveProgress()

    if (!taskStore.isDaySubmitted) {
      message.value = ok ? 'Progression enregistrée.' : "Échec de l'enregistrement."
    }
  } finally {
    saving.value = false
  }
}

async function submit() {
  if (taskStore.isDaySubmitted || isFutureDate.value || !validation.value.valid) return

  saving.value = true
  message.value = ''

  try {
    const result = await taskStore.submitDay()
    message.value = result.success ? '' : result.message
  } finally {
    saving.value = false
  }
}

function handleKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
    event.preventDefault()
    printPage()
  }
}

onMounted(async () => {
  await taskStore.loadTasks()
  await loadSelectedDay(selectedDate.value)

  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('afterprint', afterPrint)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('afterprint', afterPrint)
})
</script>

<style scoped>
h1 {
  font-size: 1.7rem;
}

.form-check-input {
  width: 1.25em;
  height: 1.25em;
  margin-top: 0;
  border: 2px solid #198754;
  cursor: pointer;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}

.form-check-input:checked {
  background-color: #198754;
  border-color: #198754;
}

.form-check-input:focus {
  border-color: #198754;
  box-shadow: 0 0 0 0.2rem rgba(25, 135, 84, 0.2);
}

.form-check-label {
  cursor: pointer;
}

.btn-success {
  background-color: #198754;
  border-color: #198754;
}

.btn-success:hover {
  background-color: #157347;
  border-color: #146c43;
}

.btn-outline-success:hover {
  background-color: #198754;
  border-color: #198754;
}

.btn {
  transition:
    background-color 0.2s,
    border-color 0.2s,
    box-shadow 0.2s;
}

@media print {
  .btn,
  .comment-image-add,
  .comment-image-remove {
    display: none !important;
  }

  .calendar-controls {
    display: none !important;
  }

  #msg-erreur,
  #msg-validation,
  #msg-soumission-reussie {
    display: none !important;
  }

  .card-footer {
    display: block !important;
    break-inside: avoid;
  }

  .task-details {
    display: block !important;
    break-inside: avoid;
  }

  textarea::placeholder {
    color: transparent !important;
    opacity: 0 !important;
  }

  .form-label {
    display: block !important;
    font-weight: bold !important;
    color: black !important;
  }

  textarea {
    border: none !important;
    resize: none;
    background: transparent !important;
    color: black !important;
  }
}
</style>
