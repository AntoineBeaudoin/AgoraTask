<template>
  <main class="error-page" :class="`error-${errorType}`">
    <section class="error-container">
      <div class="error-visual">
        <div class="error-glow"></div>

        <div class="error-code">
          {{ displayCode }}
        </div>

        <div class="error-category">
          {{ errorConfig.category }}
        </div>
      </div>

      <div class="error-content">
        <span class="error-badge">
          {{ errorConfig.badge }}
        </span>

        <h1>
          {{ errorConfig.title }}
        </h1>

        <p class="error-description">
          {{ errorConfig.description }}
        </p>

        <!-- MESSAGE RÉEL ENREGISTRÉ DANS LE STORE -->
        <div class="error-details">
          <div class="details-header">Détails de l'erreur</div>

          <p>
            {{ displayMessage }}
          </p>
        </div>

        <div class="error-actions">
          <button v-if="errorConfig.canRetry" class="primary-btn" @click="retry">Réessayer</button>

          <button class="secondary-btn" @click="goBack">Retour</button>

          <button class="home-btn" @click="goHome">Accueil</button>
        </div>
      </div>
    </section>
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useErrorStore } from '../stores/Error.js'

const router = useRouter()
const errorStore = useErrorStore()

const displayCode = computed(() => {
  return errorStore.code || 'ERR'
})

const displayMessage = computed(() => {
  return errorStore.Message || "Une erreur inattendue s'est produite."
})

const errorType = computed(() => {
  const code = String(errorStore.code).toUpperCase()

  if (code === '401') {
    return 'auth'
  }

  if (code === '403') {
    return 'forbidden'
  }

  if (code === '404') {
    return 'notfound'
  }

  if (code === '409') {
    return 'conflict'
  }

  if (code === '422') {
    return 'validation'
  }

  if (code === 'NETWORK' || code === 'OFFLINE') {
    return 'network'
  }

  const numericCode = Number(code)

  if (!Number.isNaN(numericCode) && numericCode >= 500) {
    return 'server'
  }

  return 'generic'
})

const errorConfig = computed(() => {
  switch (errorType.value) {
    case 'auth':
      return {
        category: 'Authentification',
        badge: 'Session requise',
        title: 'Votre session ne permet pas cette action',
        description: 'Votre session est absente, invalide ou arrivée à expiration.',
        canRetry: false,
      }

    case 'forbidden':
      return {
        category: 'Autorisation',
        badge: 'Accès restreint',
        title: 'Vous n’avez pas accès à cette ressource',
        description:
          'Votre compte est connecté, mais votre rôle ne permet pas d’effectuer cette opération.',
        canRetry: false,
      }

    case 'notfound':
      return {
        category: 'Navigation',
        badge: 'Introuvable',
        title: 'La ressource demandée est introuvable',
        description:
          'La page ou la ressource demandée a peut-être été déplacée, supprimée ou n’existe pas.',
        canRetry: false,
      }

    case 'conflict':
      return {
        category: 'Conflit',
        badge: 'Action impossible',
        title: 'Cette opération entre en conflit avec les données existantes',
        description:
          'Certaines informations empêchent actuellement cette action de se terminer correctement.',
        canRetry: false,
      }

    case 'validation':
      return {
        category: 'Validation',
        badge: 'Données invalides',
        title: 'Certaines informations ne peuvent pas être traitées',
        description: 'Les données envoyées ne respectent pas les règles attendues.',
        canRetry: false,
      }

    case 'network':
      return {
        category: 'Connexion',
        badge: 'Serveur inaccessible',
        title: 'Impossible de joindre AgoraTask',
        description:
          'La connexion au serveur a échoué. Vérifiez votre connexion ou réessayez dans quelques instants.',
        canRetry: true,
      }

    case 'server':
      return {
        category: 'Serveur',
        badge: 'Service perturbé',
        title: 'AgoraTask rencontre un problème',
        description: 'Le serveur n’a pas pu terminer la demande. Le problème peut être temporaire.',
        canRetry: true,
      }

    default:
      return {
        category: 'Application',
        badge: 'Erreur inattendue',
        title: 'Quelque chose ne s’est pas déroulé comme prévu',
        description: 'AgoraTask n’a pas pu terminer l’opération demandée.',
        canRetry: true,
      }
  }
})

function goBack() {
  router.back()
}

function goHome() {
  router.push({
    name: 'home',
  })
}

function retry() {
  router.back()
}
</script>