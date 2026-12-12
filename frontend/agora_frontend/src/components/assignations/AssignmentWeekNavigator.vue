<template>
  <section class="week-nav" aria-label="Navigation du planning">
    <div class="week-nav__bar week-nav__bar--accent">
      <div class="week-nav__group">
        <button type="button" class="week-nav__arrow" aria-label="Semaine précédente" :disabled="disabled"
          @click="$emit('changerSemaine', -1)">‹</button>
        <div>
          <span class="week-nav__caption">Semaine</span>
          <h2 class="week-nav__title">{{ periode }}</h2>
        </div>
        <button type="button" class="week-nav__arrow" aria-label="Semaine suivante" :disabled="disabled"
          @click="$emit('changerSemaine', 1)">›</button>
      </div>
      <button class="btn btn-success" type="button" :disabled="disabled || chargement" @click="$emit('actionSemaine')">
        {{ generee ? 'Réinitialiser l’horaire de la semaine' : 'Générer l’horaire de la semaine' }}
      </button>
    </div>

    <div class="week-nav__bar">
      <div>
        <span class="week-nav__caption">Journée</span>
        <h3 class="week-nav__title week-nav__title--day">{{ jourLong }}</h3>
      </div>
      <div class="week-nav__stepper">
        <button type="button" class="week-nav__arrow week-nav__arrow--sm" aria-label="Jour précédent"
          :disabled="disabled || date === dates[0]"
          @click="$emit('changerJour', dates[dates.indexOf(date) - 1])">‹</button>
        <div class="day-switch" role="group" aria-label="Jours de la semaine">
          <button v-for="(iso, index) in dates" :key="iso" type="button" class="day-switch__day"
            :class="{ 'is-selected': iso === date }" :aria-pressed="iso === date"
            :disabled="disabled" @click="$emit('changerJour', iso)">
            <small>{{ nomsJours[index] }}</small><strong>{{ Number(iso.slice(8)) }}</strong>
          </button>
        </div>
        <button type="button" class="week-nav__arrow week-nav__arrow--sm" aria-label="Jour suivant"
          :disabled="disabled || date === dates[6]"
          @click="$emit('changerJour', dates[dates.indexOf(date) + 1])">›</button>
      </div>
      <button class="btn btn-primary" type="button" :disabled="disabled || chargement || !generee || !aRegenerer"
        @click="$emit('regenererJour')">Régénérer l’horaire de la journée</button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { datesSemaine, formatDate } from '../../utils/planningWeek.js'
const props = defineProps({
  date: { type: String, required: true },
  generee: Boolean, aRegenerer: Boolean, disabled: Boolean, chargement: Boolean,
})
defineEmits(['changerSemaine', 'changerJour', 'actionSemaine', 'regenererJour'])
const nomsJours = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const dates = computed(() => datesSemaine(props.date))
const periode = computed(() => `${formatDate(dates.value[0], { day: 'numeric', month: 'long' })} au ${formatDate(dates.value[6])}`)
const jourLong = computed(() => formatDate(props.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
</script>