import { defineStore } from 'pinia'
import { apiFetch, apiFetchPdf, apiUploadWithProgress } from '@/utils/api'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/dng'])
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

export const useScanStore = defineStore('scan', {
  state: () => ({
    selectedFiles: [],
    uploadProgress: 0,
    uploading: false,
    processing: false,
    confirming: false,
    scanSession: null,
    results: [],
    pages: [],
    error: '',
    successMessage: '',
  }),

  getters: {
    hasFiles: (state) => state.selectedFiles.length > 0,
    uncertainCount: (state) =>
      state.results.filter((r) => r.needsReview && !r.isModifiedByUser).length,
    pagesGrouped: (state) => {
      const map = new Map()
      for (const page of state.pages) {
        const key = page.pageNumber ?? `upload-${page.uploadOrder}`
        map.set(key, {
          page,
          results: state.results.filter((r) => r.formScanPageId === page.id),
        })
      }
      return Array.from(map.values()).sort((a, b) => {
        const pa = a.page.pageNumber ?? 999
        const pb = b.page.pageNumber ?? 999
        return pa - pb
      })
    },
  },

  actions: {
    addFiles(fileList) {
      this.error = ''
      const files = Array.from(fileList || [])
      for (const file of files) {
        if (!ALLOWED_TYPES.has(file.type)) {
          this.error = `Format non supporté pour "${file.name}". Utilisez JPEG, PNG, HEIC, HEIF, DNG ou WebP.`
          continue
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          this.error = `Le fichier "${file.name}" dépasse la limite de 10 Mo.`
          continue
        }
        const previewUrl =
          typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : ''
        this.selectedFiles.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          name: file.name,
          size: file.size,
          previewUrl,
        })
      }
    },

    removeFile(id) {
      const idx = this.selectedFiles.findIndex((f) => f.id === id)
      if (idx !== -1) {
        const item = this.selectedFiles[idx]
        if (item.previewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(item.previewUrl)
        }
        this.selectedFiles.splice(idx, 1)
      }
    },

    clearFiles() {
      for (const item of this.selectedFiles) {
        if (item.previewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(item.previewUrl)
        }
      }
      this.selectedFiles = []
      this.uploadProgress = 0
    },

    resetSession() {
      this.clearFiles()
      this.scanSession = null
      this.results = []
      this.pages = []
      this.error = ''
      this.successMessage = ''
      this.uploading = false
      this.processing = false
      this.confirming = false
    },

    async submitScan() {
      if (this.scanSession?.scanId && this.scanSession.status !== 'completed') {
        return this.addMorePagesToSession()
      }

      if (this.selectedFiles.length === 0) {
        this.error = 'Veuillez sélectionner ou photographier au moins une page.'
        return false
      }

      this.error = ''
      this.successMessage = ''
      this.uploading = true
      this.processing = true
      this.uploadProgress = 0

      try {
        const formData = new FormData()
        for (const item of this.selectedFiles) {
          formData.append('pages', item.file)
        }

        const res = await apiUploadWithProgress('/forms/scan', formData, (pct) => {
          this.uploadProgress = pct
        })

        this.uploading = false
        const scanId = res?.data?.scanId
        if (!scanId) {
          throw new Error(res?.message || 'Réponse invalide du serveur.')
        }

        await this.loadScanResults(scanId)
        this.clearFiles()
        return true
      } catch (err) {
        this.error = err.message || 'Erreur lors de la numérisation.'
        return false
      } finally {
        this.uploading = false
        this.processing = false
      }
    },

    async addMorePagesToSession() {
      if (!this.scanSession?.scanId) return false
      if (this.selectedFiles.length === 0) {
        this.error = 'Veuillez sélectionner ou photographier au moins une page.'
        return false
      }

      this.error = ''
      this.uploading = true
      this.processing = true
      this.uploadProgress = 0

      try {
        const formData = new FormData()
        for (const item of this.selectedFiles) {
          formData.append('pages', item.file)
        }

        await apiUploadWithProgress(
          `/forms/scan/${this.scanSession.scanId}/pages`,
          formData,
          (pct) => {
            this.uploadProgress = pct
          },
        )

        this.uploading = false
        await this.loadScanResults(this.scanSession.scanId)
        this.clearFiles()
        return true
      } catch (err) {
        this.error = err.message || "Erreur lors de l'ajout des pages."
        return false
      } finally {
        this.uploading = false
        this.processing = false
      }
    },

    async loadScanResults(scanId) {
      const res = await apiFetch(`/forms/scan/${scanId}/results`)
      if (!res || res.status !== 200) {
        throw new Error(res?.message || 'Impossible de charger les résultats.')
      }
      this.scanSession = res.data
      this.pages = res.data.pages || []
      this.results = res.data.results || []
    },

    async updateResultItem(itemId, patch) {
      if (!this.scanSession?.scanId) return false
      const res = await apiFetch(`/forms/scan/${this.scanSession.scanId}/results`, {
        method: 'PATCH',
        body: JSON.stringify({ items: [{ id: itemId, ...patch }] }),
      })
      if (!res || res.status !== 200) {
        this.error = res?.message || 'Impossible de sauvegarder la correction.'
        return false
      }
      const target = this.results.find((r) => r.id === itemId)
      if (target) {
        target.isModifiedByUser = true
        target.needsReview = false
        if (patch.correctedChecked !== undefined) {
          target.correctedChecked = patch.correctedChecked
        }
        if (patch.correctedComment !== undefined) {
          target.correctedComment = patch.correctedComment
        }
      }
      return true
    },

    async confirmScan() {
      if (!this.scanSession?.scanId || this.confirming) return false
      this.confirming = true
      this.error = ''
      try {
        const res = await apiFetch(`/forms/scan/${this.scanSession.scanId}/confirm`, {
          method: 'POST',
        })
        if (!res || res.status !== 200) {
          throw new Error(res?.message || 'Erreur lors de la confirmation.')
        }
        this.scanSession.status = 'completed'
        this.successMessage =
          res.message || 'Les tâches et commentaires ont été mis à jour avec succès.'
        return true
      } catch (err) {
        this.error = err.message || 'Échec de la confirmation.'
        return false
      } finally {
        this.confirming = false
      }
    },

    async cancelScan() {
      if (!this.scanSession?.scanId) return false
      const res = await apiFetch(`/forms/scan/${this.scanSession.scanId}/cancel`, {
        method: 'POST',
      })
      if (!res || res.status !== 200) {
        this.error = res?.message || "Impossible d'annuler la session."
        return false
      }
      this.resetSession()
      return true
    },

    async downloadPrintablePdf(date) {
      const query = date ? `?date=${encodeURIComponent(date)}` : ''
      const { blob, formCode } = await apiFetchPdf(`/forms/print${query}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${formCode}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    },
  },
})
