<template>
  <Teleport to="body">
    <div v-if="isOpen" id="documentationModal" class="modal fade" tabindex="-1" role="dialog"
      aria-labelledby="documentationModalLabel" aria-modal="true" @click.self="close" @keydown.esc="close">
      <div class="modal-dialog modal-xl modal-dialog-centered">
        <div class="modal-content shadow">
          <div class="modal-header">
            <h2 id="documentationModalLabel" class="modal-title fs-5 mb-0">
              {{ title }}
            </h2>
            <div class="d-flex align-items-center gap-2 ms-auto">
              <a v-if="externalUrl" :href="externalUrl" target="_blank" rel="noopener noreferrer"
                class="btn btn-sm btn-outline-primary doc-external-tab-link">
                Ouvrir dans un nouvel onglet
              </a>
              <button type="button" class="btn-close" aria-label="Fermer" @click="close"></button>
            </div>
          </div>

          <div class="modal-body p-0">
            <iframe v-if="embedUrl" :src="embedUrl" :title="title" class="doc-iframe w-100 border-0 d-block"
              loading="lazy"></iframe>
            <div v-else class="p-4 text-center text-muted">
              Aucune documentation disponible.
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary btn-sm" @click="close">
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: 'Documentation',
  },
  embedUrl: {
    type: String,
    default: '',
  },
  externalUrl: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close'])

function close() {
  emit('close')
}
</script>