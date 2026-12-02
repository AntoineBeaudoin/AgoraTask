import { defineStore } from 'pinia'
import { apiFetch, apiFetchFormData } from '@/utils/api'
import { isNumber, stringVide } from '@/utils/checks'
import { appendFilesToFormData } from '@/utils/fileHelper'
import { todayString } from '@/utils/dateHelpers'

function buildTaskFormData(task, isUpdate = false) {
  const formData = new FormData()
  formData.append('title', task.title)
  formData.append('room', task.room)
  formData.append('description', task.description ?? '')
  formData.append('recurring', task.recurring)
  formData.append('automaticAssignment', task.automaticAssignment)

  if (task.taskPriorityId !== undefined && task.taskPriorityId !== null) {
    formData.append('taskPriorityId', task.taskPriorityId)
  }

  formData.append('occurrences', JSON.stringify(task.occurrences ?? []))
  formData.append('subTasks', JSON.stringify(task.subTasks ?? []))
  formData.append('externalLinks', JSON.stringify(task.externalLinks ?? []))

  const embeddedDocs = (task.documents ?? []).filter((doc) => !doc.file)
  formData.append('documents', JSON.stringify(embeddedDocs))

  if (isUpdate) {
    const existingImageIds = (task.images ?? []).filter((i) => !i.file && i.id).map((i) => i.id)

    const existingDocIds = embeddedDocs.filter((d) => d.id).map((d) => d.id)

    formData.append('existingImageIds', JSON.stringify(existingImageIds))
    formData.append('existingDocumentIds', JSON.stringify(existingDocIds))
  }

  appendFilesToFormData(formData, task.images, 'images')
  appendFilesToFormData(formData, task.documents, 'documents')

  return formData
}

function imagesValides(valeur) {
  return Array.isArray(valeur) ? valeur : []
}

function trouverTacheJournee(task, journee) {
  if (!journee?.tasks?.length) return null

  const affectationId = task.tacheAFaireId ?? task.workDayTaskId

  if (affectationId == null) return null

  return journee.tasks.find((item) => Number(item.id) === Number(affectationId)) ?? null
}

function trouverSousTacheJournee(sub, tacheJournee) {
  if (!tacheJournee?.subTasks?.length) return null

  const affectationId = sub.workDaySubTaskId

  if (affectationId != null) {
    const affectation = tacheJournee.subTasks.find(
      (item) => Number(item.id) === Number(affectationId),
    )

    if (affectation) return affectation
  }

  if (sub.id == null) return null

  return tacheJournee.subTasks.find((item) => Number(item.subTaskId) === Number(sub.id)) ?? null
}

function trouverPriorite(task, tacheJournee, catalogue) {
  const valeurs = [
    task.priorite,
    task.priority,
    task.taskPriority,
    task.occurrence?.priority,
    task.occurrence?.priorite,
    tacheJournee?.occurrence?.priority,
    tacheJournee?.occurrence?.priorite,
    tacheJournee?.task?.priority,
    tacheJournee?.task?.taskPriority,
    catalogue?.priority,
    catalogue?.taskPriority,
    catalogue?.priorite,
  ]

  return valeurs.find((valeur) => valeur !== undefined && valeur !== null && valeur !== '') ?? null
}

function normaliserTacheEmploye(task, journee, catalogue) {
  const tacheJournee = trouverTacheJournee(task, journee)
  const priorite = trouverPriorite(task, tacheJournee, catalogue)

  return {
    ...task,
    workDayId: task.workDayId ?? journee?.id ?? null,
    tacheAFaireId: task.tacheAFaireId ?? task.workDayTaskId ?? tacheJournee?.id ?? null,
    commentaire: tacheJournee ? (tacheJournee.comment ?? '') : (task.commentaire ?? ''),
    commentImages: imagesValides(tacheJournee?.commentImages ?? task.commentImages),
    priorite,
    sousTaches: (task.sousTaches ?? []).map((sub) => {
      const sousTacheJournee = trouverSousTacheJournee(sub, tacheJournee)

      return {
        ...sub,
        workDaySubTaskId: sub.workDaySubTaskId ?? sousTacheJournee?.id ?? null,
        commentaire: sousTacheJournee ? (sousTacheJournee.comment ?? '') : (sub.commentaire ?? ''),
        commentImages: imagesValides(sousTacheJournee?.commentImages ?? sub.commentImages),
      }
    }),
  }
}

export const useTaskStore = defineStore('tasks', {
  state: () => ({
    tasks: [],
    loaded: false,
    myTasks: [],
    myTasksLoaded: false,
    dailyComment: '',
    dailyCommentImages: [],
    isDaySubmitted: false,
    workDayId: null,
  }),

  actions: {
    async getTaskById(id) {
      return await this.tasks.find((task) => task.id == id)
    },

    async loadTasks() {
      if (this.loaded) {
        return
      }

      try {
        const response = await apiFetch('/task/list')

        if (response.status !== 200) {
          throw new Error(`HTTP ${response.status}`)
        }

        this.tasks = response.data
        this.loaded = true
      } catch (err) {
        console.log(`HTTP ${err}`)
      }
    },

    async loadEmployeeInterface() {
      try {
        this.dailyComment = ''
        this.dailyCommentImages = []
        this.isDaySubmitted = false
        this.workDayId = null
        this.myTasksLoaded = false

        const response = await apiFetch('/task/mine')

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        const donnees = response.data ?? {}
        const taches = Array.isArray(donnees.tasks) ? donnees.tasks : []

        let journee = null

        if (donnees.workDayId || taches.length > 0) {
          try {
            const date = todayString()

            const responseJournee = await apiFetch(
              `/work_day/mine?date=${encodeURIComponent(date)}`,
              { method: 'GET' },
            )

            if (responseJournee?.status === 200) {
              const candidate = responseJournee.data

              if (!donnees.workDayId || Number(candidate?.id) === Number(donnees.workDayId)) {
                journee = candidate
              }
            }
          } catch (error) {
            console.warn('Impossible de charger les images de la journée.', error)
          }
        }

        this.workDayId = donnees.workDayId ?? journee?.id ?? taches[0]?.workDayId ?? null

        this.isDaySubmitted = donnees.isDaySubmitted ?? journee?.isSubmitted ?? false

        this.dailyComment = journee?.comment ?? donnees.dailyComment ?? ''

        this.dailyCommentImages = imagesValides(
          journee?.commentImages ?? donnees.dailyCommentImages,
        )

        this.myTasks = taches.map((task) => {
          const catalogue = this.tasks.find((item) => Number(item.id) === Number(task.id))

          return normaliserTacheEmploye(task, journee, catalogue)
        })

        this.myTasksLoaded = true
      } catch (err) {
        console.log(`HTTP ${err}`)
      }
    },

    async getNumberOfTaskOccurrences(id) {
      try {
        const response = await apiFetch(`/task/occurrences/${id}`)

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        return response.data.length
      } catch (err) {
        console.log(`HTTP ${err}`)
      }
    },

    async saveProgress() {
      if (this.isDaySubmitted) return false

      const workDayId = this.workDayId ?? this.myTasks[0]?.workDayId

      if (!workDayId) return false

      const tasks = this.myTasks.map((task) => ({
        id: task.tacheAFaireId,
        isCompleted: task.isCompleted === true,
        subTasks: (task.sousTaches || []).map((sub) => ({
          id: sub.workDaySubTaskId,
          isCompleted: sub.isCompleted === true,
        })),
      }))

      try {
        const response = await apiFetch(`/work_day/${workDayId}`, {
          method: 'PATCH',
          body: JSON.stringify({ tasks }),
        })

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        return true
      } catch (err) {
        console.log(err)
        return false
      }
    },

    validateSubmission() {
      for (const task of this.myTasks) {
        if (!task.isCompleted && stringVide(task.commentaire)) {
          return {
            valid: false,
            message: `La tâche "${task.title}" doit avoir un commentaire puisqu'elle n'est pas terminée.`,
          }
        }

        for (const sub of task.sousTaches || []) {
          if (!sub.isCompleted && stringVide(sub.commentaire)) {
            return {
              valid: false,
              message: `La sous-tâche "${sub.titre}" doit avoir un commentaire puisqu'elle n'est pas terminée.`,
            }
          }
        }
      }

      return { valid: true, message: '' }
    },

    async submitDay() {
      if (this.isDaySubmitted) {
        return {
          success: false,
          message: 'Cette journée a déjà été soumise.',
        }
      }

      const validation = this.validateSubmission()

      if (!validation.valid) {
        return {
          success: false,
          message: validation.message,
        }
      }

      const tasks = this.myTasks.map((task) => ({
        id: task.tacheAFaireId,
        comment: task.commentaire ?? '',
        subTasks: (task.sousTaches || []).map((sub) => ({
          id: sub.workDaySubTaskId,
          comment: sub.commentaire ?? '',
        })),
      }))

      try {
        const workDayId = this.workDayId

        if (!workDayId) {
          throw new Error('Impossible de déterminer la journée à soumettre.')
        }

        const response = await apiFetch(`/work_day/submit/${workDayId}`, {
          method: 'POST',
          body: JSON.stringify({
            comment: this.dailyComment,
            tasks,
          }),
        })

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        this.isDaySubmitted = true

        return {
          success: true,
          message: 'Journée soumise avec succès.',
        }
      } catch (err) {
        console.log(err)

        return {
          success: false,
          message: 'Une erreur est survenue lors de la soumission de la journée.',
        }
      }
    },

    async addTask(task) {
      const formData = buildTaskFormData(task, false)

      try {
        const response = await apiFetchFormData('/task/add', {
          method: 'POST',
          body: formData,
        })

        if (isNumber(response)) {
          if (response === 409) return false
          throw new Error(`HTTP ${response}`)
        }

        const returnedTask = response.data
        this.tasks.push(returnedTask)

        return true
      } catch (err) {
        console.log(`HTTP ${err}`)
        return false
      }
    },

    async updateTask(task) {
      const formData = buildTaskFormData(task, true)

      try {
        const response = await apiFetchFormData(`/task/${task.id}`, {
          method: 'PUT',
          body: formData,
        })

        if (isNumber(response)) {
          if (response === 409) {
            return false
          }

          throw new Error(`HTTP ${response}`)
        }

        const updatedTask = response.data
        const index = this.tasks.findIndex((t) => t.id === task.id)

        if (index !== -1) {
          this.tasks[index] = updatedTask
        }

        return true
      } catch (err) {
        console.log(`HTTP ${err}`)
        return false
      }
    },

    async duplicateTask(id) {
      try {
        const response = await apiFetch(`/task/${id}/duplicate`, { method: 'POST' })

        if (isNumber(response)) {
          throw new Error(`HTTP ${response}`)
        }

        const duplicatedTask = response.data
        this.tasks.push(duplicatedTask)

        return true
      } catch (err) {
        return false
      }
    },

    async deleteTask(id) {
      this.tasks = this.tasks.filter((task) => task.id !== id)

      try {
        const response = await apiFetch('/task/' + id, {
          method: 'DELETE',
        })

        if (response !== null) {
          throw new Error(`HTTP ${response.status}`)
        } else {
          return true
        }
      } catch (err) {
        console.log(`HTTP ${err}`)
        return false
      }
    },
  },
})
