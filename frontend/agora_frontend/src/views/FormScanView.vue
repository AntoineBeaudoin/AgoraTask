<template>
  <main class="page">
    <header class="page-header">
      <div class="page-header__text">
        <h1>Numériser un formulaire papier</h1>
      </div>

      <div class="page-header__actions">
        <RouterLink to="/employe" class="btn btn-outline-secondary btn-sm">
          Retour à mes tâches
        </RouterLink>
      </div>
    </header>

    <div v-if="scanStore.error" class="notice notice--danger" role="alert">
      <span>{{ scanStore.error }}</span>
    </div>

    <div v-if="scanStore.successMessage" class="notice notice--success" role="status">
      <span>{{ scanStore.successMessage }}</span>
      <RouterLink to="/employe">Voir mes tâches mises à jour</RouterLink>
    </div>

    <section
      v-if="!scanStore.scanSession || scanStore.scanSession.status !== 'completed'"
      class="panel panel--padded mb-4"
    >
      <div class="section-heading">
        <h2 v-if="scanStore.scanSession">Ajouter d'autres pages à cette numérisation</h2>
        <p>
          Photographiez chaque page du formulaire complété (stylo ou crayon) ou sélectionnez des images depuis votre
          appareil.
        </p>
      </div>

      <div class="cluster mb-4">
        <!-- L'input précède son label pour que le focus clavier s'affiche sur le bouton. -->
        <input id="camera-capture-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
          class="visually-hidden" @change="onFileSelect" />
        <label class="btn btn-success mb-0" for="camera-capture-input">
          <i class="bi bi-camera me-1" aria-hidden="true"></i>
          Prendre une photo
        </label>

        <input id="file-upload-input" type="file" accept="image/jpeg,image/png,image/webp" multiple
          class="visually-hidden" @change="onFileSelect" />
        <label class="btn btn-outline-success mb-0" for="file-upload-input">
          <i class="bi bi-images me-1" aria-hidden="true"></i>
          Choisir des photos
        </label>
      </div>

      <ul v-if="scanStore.hasFiles" class="photo-grid mb-4" aria-label="Pages sélectionnées">
        <li v-for="item in scanStore.selectedFiles" :key="item.id" class="photo-tile">
          <img v-if="item.previewUrl" :src="item.previewUrl" :alt="item.name" class="photo-tile__img" />
          <div class="photo-tile__footer">
            <small class="text-truncate">{{ item.name }}</small>
            <button type="button" class="btn btn-sm btn-outline-danger photo-tile__remove"
              :aria-label="`Retirer la photo ${item.name}`" @click="scanStore.removeFile(item.id)">
              &times;
            </button>
          </div>
        </li>
      </ul>

      <div v-if="scanStore.uploading || scanStore.processing" class="mb-4">
        <div class="progress progress--lg mb-2" role="progressbar" aria-label="Progression de la numérisation"
          :aria-valuenow="scanStore.uploadProgress" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-bar progress-bar-striped progress-bar-animated"
            :style="{ width: scanStore.uploadProgress + '%' }">
            {{ scanStore.uploadProgress }}%
          </div>
        </div>
        <p class="field-hint mb-0" role="status">
          {{ scanStore.uploading ? 'Téléversement en cours…' : 'Analyse du formulaire en cours…' }}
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
    </section>

    <ScanReviewPanel v-if="scanStore.scanSession" @confirm="handleConfirm" @cancel="scanStore.cancelScan()" />

    <div class="cluster justify-content-center mt-4">
      <RouterLink to="/employe" class="btn btn-outline-secondary" id="btn-voir-taches-bottom">
        <i class="bi bi-list-check me-1" aria-hidden="true"></i>
        Voir mes tâches
      </RouterLink>
    </div>
  </main>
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