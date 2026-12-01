
import { defineStore } from 'pinia'
import { apiFetch } from '@/utils/api'
import { isNumber } from '@/utils/checks'

export const useWorkWeekStore = defineStore('workWeeks', {
  state: () => ({
    myWeek: null,
    myWeekLoaded: false,
  }),

  actions: {
    /**
     * Récupère la semaine de travail associée à une date.
     * Inclut les journées et leurs tâches.
     */
    async loadMyWeek(date) {
      try {
        this.myWeek = null
        this.myWeekLoaded = false

        const response = await apiFetch(
          `/work_week/mine?date=${encodeURIComponent(date)}`
        )

        // Une semaine inexistante est une réponse normale.
        if (isNumber(response) && response === 404) {
          return null
        }

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        this.myWeek = response.data
        this.myWeekLoaded = true

        return this.myWeek
      } catch (err) {
        console.log(`HTTP ${err}`)
        return null
      }
    },

    /**
 * Récupère la journée de travail correspondant à une date.
 * Retourne null si aucune journée n'est associée à cette date.
 *
 * @param {string} date Date recherchée (YYYY-MM-DD).
 * @returns {Object|null} La journée de travail ou null.
 */
    async getMyWorkDayFromWeek(date) {
      if (!this.myWeekLoaded || !this.myWeek) {
        return null
      }

      return this.myWeek.workDays.find((day) => day.date === date) ?? null
    },

    /**
     * Crée une semaine de travail et lui associe des journées.
     *
     * @param {Object} week
     * @param {number} week.accountId
     * @param {string} week.beginningDate
     * @param {string} week.endDate
     * @param {number[]} week.workDayIds
     */
    async addWorkWeek(week) {
      try {
        const response = await apiFetch('/work_week/add', {
          method: 'POST',
          body: JSON.stringify({
            accountId: week.accountId,
            beginningDate: week.beginningDate,
            endDate: week.endDate,
            workDayIds: week.workDayIds ?? [],
          }),
        })

        if (isNumber(response)) {
          if (response === 409) return false
          throw new Error(`HTTP ${response}`)
        }

        if (!response || response.status !== 201) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        const createdWeek = response.data

        // Actualise la semaine affichée si elle concerne le même employé.
        if (
          this.myWeek?.accountId === createdWeek.accountId
        ) {
          this.myWeek = createdWeek
        }

        return true
      } catch (err) {
        console.log(`HTTP ${err}`)
        return false
      }
    },

    /**
     * Modifie une semaine de travail et synchronise ses journées.
     *
     * @param {number} id Identifiant de la semaine.
     * @param {Object} week
     * @param {string} week.beginningDate
     * @param {string} week.endDate
     * @param {number[]} week.workDayIds
     * @param {boolean} [week.overrideDays=false]
     */
    async updateWorkWeek(id, week) {
      try {
        const response = await apiFetch(`/work_week/${id}`, {
          method: 'PUT',
          body: JSON.stringify({
            beginningDate: week.beginningDate,
            endDate: week.endDate,
            workDayIds: week.workDayIds ?? [],
            overrideDays: week.overrideDays ?? false,
          }),
        })

        if (isNumber(response)) {
          if (response === 409) return false
          throw new Error(`HTTP ${response}`)
        }

        if (!response || response.status !== 200) {
          throw new Error(`HTTP ${response ? response.status : 'erreur'}`)
        }

        const updatedWeek = response.data

        if (this.myWeek?.id === updatedWeek.id) {
          this.myWeek = updatedWeek
        }

        return true
      } catch (err) {
        console.log(`HTTP ${err}`)
        return false
      }
    },

    /**
     * Réinitialise la semaine chargée.
     */
    clearMyWeek() {
      this.myWeek = null
      this.myWeekLoaded = false
    },
  },
})
