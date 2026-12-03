<template>
  <section class="container py-4">
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <h1 class="h3 mb-0">Numériser un formulaire papier</h1>
      <RouterLink to="/employe" class="btn btn-outline-secondary btn-sm">
        Retour à mes tâches
      </RouterLink>
    </div>

    <div v-if="scanStore.error" class="alert alert-danger" role="alert">
      {{ scanStore.error }}
    </div>

    <div v-if="scanStore.successMessage" class="alert alert-success" role="alert">
      {{ scanStore.successMessage }}
      <RouterLink to="/employe" class="alert-link ms-2">Voir mes tâches mises à jour</RouterLink>
    </div>

    <div v-if="!scanStore.scanSession || scanStore.scanSession.status !== 'completed'" class="card shadow-sm mb-4">
      <div class="card-body">
        <h2 v-if="scanStore.scanSession" class="h6 mb-2">
          Ajouter d'autres pages à cette numérisation
        </h2>
        <p class="text-muted mb-3">
          Photographiez chaque page du formulaire complété (stylo ou crayon) ou sélectionnez des images depuis votre
          appareil.
        </p>

        <div class="d-flex gap-2 flex-wrap mb-3">
          <label class="btn btn-success mb-0" for="camera-capture-input">
            <i class="bi bi-camera me-1" aria-hidden="true"></i>
            Prendre une photo
          </label>
          <input id="camera-capture-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
            class="d-none" @change="onFileSelect" />

          <label class="btn btn-outline-success mb-0" for="file-upload-input">
            <i class="bi bi-images me-1" aria-hidden="true"></i>
            Choisir des photos
          </label>
          <input id="file-upload-input" type="file" accept="image/jpeg,image/png,image/webp" multiple class="d-none"
            @change="onFileSelect" />
        </div>

        <div v-if="scanStore.hasFiles" class="row g-3 mb-3">
          <div v-for="item in scanStore.selectedFiles" :key="item.id" class="col-6 col-md-4 col-lg-3">
            <div class="card h-100">
              <img v-if="item.previewUrl" :src="item.previewUrl" :alt="item.name" class="card-img-top preview-thumb" />
              <div class="card-body p-2 d-flex justify-content-between align-items-center">
                <small class="text-truncate me-2">{{ item.name }}</small>
                <button type="button" class="btn btn-sm btn-outline-danger remove-photo-btn"
                  aria-label="Retirer cette photo" @click="scanStore.removeFile(item.id)">
                  &times;
                </button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="scanStore.uploading || scanStore.processing" class="mb-3">
          <div class="progress mb-2" style="height: 20px;">
            <div class="progress-bar progress-bar-striped progress-bar-animated bg-success" role="progressbar"
              :style="{ width: scanStore.uploadProgress + '%' }">
              {{ scanStore.uploadProgress }}%
            </div>
          </div>
          <p class="small text-muted mb-0">
            {{ scanStore.uploading ?
              'Téléversement en cours...' : 'Analyse OpenCV et Azure Document Intelligence encours...' }}
          </p>
        </div>

        <button type="button" class="btn btn-primary" id="btn-submit-scan"
          :disabled="!scanStore.hasFiles || scanStore.uploading || scanStore.processing"
          @click="scanStore.submitScan()">
          {{
            scanStore.scanSession
              ? `Ajouter et analyser ${scanStore.selectedFiles.length} page(s)`
              : `Analyser ${scanStore.selectedFiles.length} page(s)`
          }}
        </button>
      </div>
    </div>

    <ScanReviewPanel v-if="scanStore.scanSession" @confirm="handleConfirm" @cancel="scanStore.cancelScan()" />

    <div class="mt-4 d-flex justify-content-center">
      <RouterLink to="/employe" class="btn btn-outline-secondary" id="btn-voir-taches-bottom">
        <i class="bi bi-list-check me-1" aria-hidden="true"></i>
        Voir mes tâches
      </RouterLink>
    </div>
  </section>
</template>

<script setup>
import { useScanStore } from '@/stores/scanStore'
import { useTaskStore } from '@/stores/taskStore'
import ScanReviewPanel from '@/components/scans/ScanReviewPanel.vue'

const scanStore = useScanStore()
const taskStore = useTaskStore()

function onFileSelect(event) {
  scanStore.addFiles(event.target.files)
  event.target.value = ''
}

async function handleConfirm() {
  const ok = await scanStore.confirmScan()
  if (ok) {
    await taskStore.loadEmployeeInterface()
  }
}
</script>
