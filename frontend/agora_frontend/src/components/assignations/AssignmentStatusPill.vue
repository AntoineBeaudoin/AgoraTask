<template>
  <span class="status-badge" :class="complete ? 'status-badge--success' : 'status-badge--warning'">
    {{ complete ? libelleTermine : libelleAttente }}
  </span>
</template>

<script setup>
defineProps({
  complete: { type: Boolean, default: false },
  libelleTermine: { type: String, default: 'Terminé' },
  libelleAttente: { type: String, default: 'À compléter' },
})
</script>