<template>
  <section class="summary-strip" aria-label="Résumé des assignations">
    <div class="summary-strip__item"><span>Employés assignés</span><strong>{{ nombreEmployes }}</strong></div>
    <div class="summary-strip__item"><span>Tâches de la journée</span><strong>{{ nombreTaches }}</strong></div>
    <div class="summary-strip__item">
      <span>Tâches terminées</span><strong>{{ nombreTerminees }} <small>/ {{ nombreTaches }}</small></strong>
    </div>
    <div class="summary-strip__item summary-strip__item--end"><span>Journée consultée</span><strong>{{ dateLongue }}</strong></div>
  </section>
</template>

<script setup>
defineProps({
  nombreEmployes: { type: Number, required: true },
  nombreTaches: { type: Number, required: true },
  nombreTerminees: { type: Number, required: true },
  dateLongue: { type: String, required: true },
})
</script>