<template>
  <footer class="app-footer d-print-none bg-dark text-light mt-auto pt-4 pb-3 border-top border-secondary">
    <div class="container">
      <div class="row gy-4">
        <div class="col-12 col-md-4">
          <h2 class="h5 fw-bold text-white mb-2">AgoraTask</h2>
          <p class="text-secondary small mb-0">
            Plateforme de gestion des tâches, des postes de travail et des assignations.
          </p>
        </div>

        <div class="col-6 col-md-3">
          <h3 class="h6 text-uppercase text-secondary fw-semibold mb-2">Navigation</h3>
          <ul class="list-unstyled mb-0 small">
            <li class="mb-1">
              <RouterLink :to="homeRoute" class="footer-link text-decoration-none" data-testid="footer-home-link">
                Accueil
              </RouterLink>
            </li>
            <li class="mb-1">
              <RouterLink to="/about" class="footer-link text-decoration-none">À propos</RouterLink>
            </li>
            <li v-if="!isAuthenticated" class="mb-1">
              <RouterLink to="/login" class="footer-link text-decoration-none">
                Se connecter
              </RouterLink>
            </li>
            <li v-else-if="portalRoute" class="mb-1">
              <RouterLink :to="portalRoute.path" class="footer-link text-decoration-none">
                {{ portalRoute.label }}
              </RouterLink>
            </li>
          </ul>
        </div>

        <div class="col-12 col-md-5">
          <h3 class="h6 text-uppercase text-secondary fw-semibold mb-2">Documentation</h3>
          <ul class="list-unstyled mb-0 small">
            <li class="mb-2 d-flex flex-wrap align-items-center gap-2" data-testid="doc-employee-item">
              <a :href="docs.employee.externalUrl" target="_blank" rel="noopener noreferrer"
                class="footer-link text-decoration-none" data-testid="doc-employee-external-link">
                {{ docs.employee.label }}
              </a>
              <button type="button" class="btn btn-outline-light btn-sm py-0 px-2" data-testid="doc-employee-modal-btn"
                @click="openDocModal(docs.employee)">
                Aperçu
              </button>
              <a :href="docs.employee.externalUrl" target="_blank" rel="noopener noreferrer" class="text-light"
                aria-label="Ouvrir la documentation employé dans un nouvel onglet" title="Ouvrir dans un nouvel onglet"
                data-testid="doc-employee-external-icon">
                <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>
              </a>
            </li>

            <li v-if="isAdmin" class="mb-2 d-flex flex-wrap align-items-center gap-2" data-testid="doc-admin-item">
              <a :href="docs.admin.externalUrl" target="_blank" rel="noopener noreferrer"
                class="footer-link text-decoration-none" data-testid="doc-admin-external-link">
                {{ docs.admin.label }}
              </a>
              <button type="button" class="btn btn-outline-warning btn-sm py-0 px-2" data-testid="doc-admin-modal-btn"
                @click="openDocModal(docs.admin)">
                Aperçu
              </button>
              <a :href="docs.admin.externalUrl" target="_blank" rel="noopener noreferrer" class="text-warning"
                aria-label="Ouvrir la documentation administrateur dans un nouvel onglet"
                title="Ouvrir dans un nouvel onglet" data-testid="doc-admin-external-icon">
                <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div
        class="border-top border-secondary mt-4 pt-3 d-flex flex-column flex-sm-row justify-content-between align-items-center gap-2 small text-secondary">
        <span>&copy; {{ currentYear }} AgoraTask. Tous droits réservés.</span>
        <span>Version {{ appVersion }}</span>
      </div>
    </div>

    <DocumentationModal :is-open="isDocModalOpen" :title="activeDoc?.label || 'Documentation'"
      :embed-url="activeDoc?.embedUrl || ''" :external-url="activeDoc?.externalUrl || ''" @close="closeDocModal" />
  </footer>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { getDocumentationLinks } from '@/utils/documentation'
import DocumentationModal from '@/components/DocumentationModal.vue'
import pkg from '../../package.json'

const authStore = useAuthStore()
const { token, isAuthenticated } = storeToRefs(authStore)

const route = useRoute()
if (route) {
  watch(
    () => route.fullPath,
    () => {
      token.value = authStore.getToken()
    },
  )
}

const role = computed(() => authStore.getRole())
const isAdmin = computed(() => role.value === 'administrateur')

const homeRoute = computed(() => {
  if (!isAuthenticated.value) return '/login'
  switch (role.value) {
    case 'administrateur':
      return '/admin'
    case 'coordonnateur':
      return '/coordo'
    case 'personnel_de_terrain':
      return '/employe'
    default:
      return '/login'
  }
})

const portalRoute = computed(() => {
  switch (role.value) {
    case 'administrateur':
      return { path: '/admin', label: 'Portail administrateur' }
    case 'coordonnateur':
      return { path: '/coordo', label: 'Portail coordonnateur' }
    case 'personnel_de_terrain':
      return { path: '/employe', label: 'Portail employé' }
    default:
      return null
  }
})

const docs = getDocumentationLinks()
const currentYear = new Date().getFullYear()
const appVersion = pkg.version

const isDocModalOpen = ref(false)
const activeDoc = ref(null)

function openDocModal(doc) {
  activeDoc.value = doc
  isDocModalOpen.value = true
}

function closeDocModal() {
  isDocModalOpen.value = false
  activeDoc.value = null
}
</script>
