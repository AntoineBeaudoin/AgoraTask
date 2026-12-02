<template>
  <div class="employee-schedule-row" :class="{ active: selectionne }">
    <button type="button" class="employee-pick" :aria-pressed="selectionne" @click="$emit('selectionner', jour.accountId)">
      <span class="avatar">{{ initiales(jour.account) }}</span>
      <span class="employee-meta">
        <strong>{{ nomEmploye(jour.account) }}</strong>
        <small>{{ jour.tasks?.length ?? 0 }} tâche(s)</small>
      </span>
    </button>
    <label class="poste-du-jour">
      <span class="poste-label">Poste du jour</span>
      <select :value="jour.posteId == null ? '' : String(jour.posteId)" :disabled="disabled"
        @change="$emit('changerPoste', { accountId: jour.accountId, posteId: $event.target.value })">
        <option value="">Aucun poste</option>
        <option v-for="poste in postes" :key="poste.id" :value="String(poste.id)">{{ poste.nom }}</option>
      </select>
    </label>
    <span v-if="jour.tasks?.some((t) => t.isAutomatic)" class="auto-marker">Auto</span>
    <AssignmentStatusPill v-if="jour.tasks?.length" :complete="toutesTerminees(jour.tasks)" />
    <span v-else class="no-task-pill">0 tâche</span>
  </div>
</template>
<script setup>
import AssignmentStatusPill from './AssignmentStatusPill.vue'
import { initiales, nomEmploye, toutesTerminees } from '../../utils/assignmentRules.js'
defineProps({ jour: { type: Object, required: true }, postes: { type: Array, default: () => [] }, selectionne: Boolean, disabled: Boolean })
defineEmits(['selectionner', 'changerPoste'])
</script>

<style scoped src="../../assets/assignmentEmployeeRow.css"></style>
