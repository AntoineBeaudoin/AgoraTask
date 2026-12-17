<template>
  <div class="select-row select-row--composite flex-wrap" :class="{ 'is-selected': selectionne }">
    <button type="button" class="select-row__button" :aria-pressed="selectionne"
      @click="$emit('selectionner', jour.accountId)">
      <span class="avatar" aria-hidden="true">{{ initiales(jour.account) }}</span>
      <span class="select-row__body">
        <strong>{{ nomEmploye(jour.account) }}</strong>
        <span>{{ jour.tasks?.length ?? 0 }} tâche(s)</span>
      </span>
    </button>

    <div class="select-row__field">
      <label :for="`poste-du-jour-${jour.id}`">Poste du jour</label>
      <select :id="`poste-du-jour-${jour.id}`" class="control control--compact"
        :value="jour.posteId == null ? '' : String(jour.posteId)" :disabled="disabled"
        @change="$emit('changerPoste', { accountId: jour.accountId, posteId: $event.target.value })">
        <option value="">Aucun poste</option>
        <option v-for="poste in postes" :key="poste.id" :value="String(poste.id)">{{ poste.nom }}</option>
      </select>
    </div>

    <span v-if="jour.tasks?.some((t) => t.isAutomatic)" class="status-badge status-badge--success" data-testid="auto-marker">Auto</span>
    <AssignmentStatusPill v-if="jour.tasks?.length" :complete="toutesTerminees(jour.tasks)" />
    <span v-else class="muted small text-nowrap">0 tâche</span>
  </div>
</template>

<script setup>
import AssignmentStatusPill from './AssignmentStatusPill.vue'
import { initiales, nomEmploye, toutesTerminees } from '../../utils/assignmentRules.js'
defineProps({ jour: { type: Object, required: true }, postes: { type: Array, default: () => [] }, selectionne: Boolean, disabled: Boolean })
defineEmits(['selectionner', 'changerPoste'])
</script>