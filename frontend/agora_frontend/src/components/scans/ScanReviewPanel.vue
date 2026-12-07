<template>
  <div class="scan-review">
    <div v-if="scanStore.scanSession?.missingPages?.length" class="alert alert-warning" role="alert">
      <strong>Pages manquantes détectées :</strong>
      Page(s) {{ scanStore.scanSession.missingPages.join(', ') }} sur
      {{ scanStore.scanSession.expectedPageCount }}.
    </div>

    <div v-if="scanStore.uncertainCount > 0" class="alert alert-info" role="alert">
      {{ scanStore.uncertainCount }} élément(s) nécessitent une vérification manuelle avant confirmation.
    </div>

    <div v-for="group in scanStore.pagesGrouped" :key="group.page.id" class="card mb-4 shadow-sm">
      <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <button type="button" class="btn btn-outline-secondary btn-sm page-collapse-btn"
            :aria-expanded="!collapsedPages.has(group.page.id)" @click="toggleCollapse(group.page.id)">
            <i class="bi" :class="collapsedPages.has(group.page.id) ? 'bi-chevron-right' : 'bi-chevron-down'"
              aria-hidden="true"></i>
            {{ collapsedPages.has(group.page.id) ? 'Ouvrir' : 'Fermer' }}
          </button>
          <strong>
            {{ group.page.pageNumber ? `Page ${group.page.pageNumber}` : `Photo #${group.page.uploadOrder}` }}
          </strong>
          <span class="badge" :class="pageStatusBadgeClass(group.page.status)">
            {{ pageStatusLabel(group.page.status) }}
          </span>
          <small v-if="collapsedPages.has(group.page.id)" class="text-muted">
            ({{ group.results.length }} élément(s))
          </small>
        </div>

        <button v-if="group.page.originalImageUrl && !collapsedPages.has(group.page.id)" type="button"
          class="btn btn-outline-secondary btn-sm" @click="togglePreview(group.page.id)">
          {{ openPreviews.has(group.page.id) ? 'Masquer la photo' : 'Voir la photo' }}
        </button>
      </div>

      <div v-show="!collapsedPages.has(group.page.id)" class="card-body">
        <div v-if="group.page.errorMessage" class="alert alert-danger mb-3">
          {{ group.page.errorMessage }}
        </div>

        <div v-if="openPreviews.has(group.page.id)" class="mb-3 text-center">
          <img :src="group.page.processedImageUrl || group.page.originalImageUrl" alt="Aperçu de la page numérisée"
            class="img-fluid rounded border scan-page-preview" />
        </div>

        <div v-for="item in group.results" :key="item.id" class="border rounded p-3 mb-2">
          <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
            <div>
              <div class="fw-bold">{{ item.label || `${item.entityType} #${item.entityId}` }}</div>
              <small class="text-muted">
                {{ item.elementType === 'checkbox' ? 'Case à cocher' : 'Commentaire manuscrit' }}
                <span v-if="item.confidence !== null && item.confidence !== undefined">
                  — Confiance : {{ Math.round(item.confidence * 100) }}%
                </span>
              </small>
            </div>

            <span v-if="item.elementType === 'checkbox'" class="badge" :class="checkboxBadgeClass(item)">
              {{ checkboxLabel(item) }}
            </span>
            <span v-else class="badge" :class="ocrBadgeClass(item)">
              {{ ocrLabel(item) }}
            </span>
          </div>

          <div v-if="item.croppedImageUrl && item.needsReview" class="mt-2">
            <img :src="item.croppedImageUrl" alt="Zone extraite à vérifier" class="img-thumbnail cropped-preview" />
          </div>

          <div v-if="item.elementType === 'checkbox'" class="mt-2 d-flex gap-2 flex-wrap">
            <button type="button" class="btn btn-sm"
              :class="effectiveChecked(item) === true ? 'btn-success' : 'btn-outline-success'" :disabled="isReadOnly"
              @click="setCheckbox(item, true)">
              Cochée (Terminée)
            </button>
            <button type="button" class="btn btn-sm"
              :class="effectiveChecked(item) === false ? 'btn-secondary' : 'btn-outline-secondary'"
              :disabled="isReadOnly" @click="setCheckbox(item, false)">
              Non cochée
            </button>
          </div>

          <div v-else class="mt-2">
            <textarea class="form-control form-control-sm" rows="2" maxlength="1000" :disabled="isReadOnly"
              :value="effectiveComment(item)"
              placeholder="Aucun texte reconnu (laissez vide pour ne pas écraser un commentaire existant)"
              @change="setComment(item, $event.target.value)"></textarea>
          </div>
        </div>
      </div>
    </div>

    <div v-if="scanStore.scanSession && scanStore.scanSession.status !== 'completed'"
      class="d-flex justify-content-center gap-3 mt-4 flex-wrap">
      <button type="button" class="btn btn-success" id="btn-confirm-scan"
        :disabled="scanStore.confirming || scanStore.results.length === 0" @click="$emit('confirm')">
        {{ scanStore.confirming ? 'Enregistrement...' : 'Confirmer et mettre à jour les tâches' }}
      </button>
      <button type="button" class="btn btn-outline-danger" id="btn-cancel-scan" :disabled="scanStore.confirming"
        @click="$emit('cancel')">
        Annuler
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useScanStore } from '@/stores/scanStore'

defineEmits(['confirm', 'cancel'])

const scanStore = useScanStore()
const openPreviews = reactive(new Set())
const collapsedPages = reactive(new Set())

const isReadOnly = computed(() => scanStore.scanSession?.status === 'completed')

function toggleCollapse(pageId) {
  if (collapsedPages.has(pageId)) collapsedPages.delete(pageId)
  else collapsedPages.add(pageId)
}

function togglePreview(pageId) {
  if (openPreviews.has(pageId)) openPreviews.delete(pageId)
  else openPreviews.add(pageId)
}

function effectiveChecked(item) {
  return item.isModifiedByUser ? item.correctedChecked : item.recognizedChecked
}

function effectiveComment(item) {
  return item.isModifiedByUser ? (item.correctedComment ?? '') : (item.recognizedComment ?? '')
}

async function setCheckbox(item, value) {
  await scanStore.updateResultItem(item.id, { correctedChecked: value })
}

async function setComment(item, value) {
  await scanStore.updateResultItem(item.id, { correctedComment: value })
}

function pageStatusBadgeClass(status) {
  if (status === 'processed') return 'bg-success'
  if (status === 'duplicate') return 'bg-warning text-dark'
  if (status === 'failed') return 'bg-danger'
  return 'bg-secondary'
}

function pageStatusLabel(status) {
  const labels = {
    processed: 'Traitée',
    duplicate: 'Doublon',
    failed: 'Échec',
    processing: 'En cours',
    uploaded: 'Téléversée',
  }
  return labels[status] || status
}

function checkboxBadgeClass(item) {
  const val = effectiveChecked(item)
  if (val === true) return 'bg-success'
  if (val === false) return 'bg-secondary'
  return 'bg-warning text-dark'
}

function checkboxLabel(item) {
  const val = effectiveChecked(item)
  if (val === true) return 'Cochée'
  if (val === false) return 'Non cochée'
  return 'Incertain (à vérifier)'
}

function ocrBadgeClass(item) {
  if (item.ocrStatus === 'recognized' || item.isModifiedByUser) return 'bg-success'
  if (item.ocrStatus === 'empty') return 'bg-secondary'
  if (item.ocrStatus === 'low_confidence') return 'bg-warning text-dark'
  return 'bg-danger'
}

function ocrLabel(item) {
  if (item.isModifiedByUser) return 'Corrigé manuellement'
  const labels = {
    recognized: 'Texte reconnu',
    empty: 'Vide',
    low_confidence: 'Confiance faible',
    failed: 'Échec d\'identification',
  }
  return labels[item.ocrStatus] || 'Inconnu'
}
</script>
