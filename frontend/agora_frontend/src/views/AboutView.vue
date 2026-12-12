<template>
  <main class="container py-5">
    <section class="mb-5 text-center">
      <span class="badge bg-dark text-warning mb-2 px-3 py-2">Version {{ appVersion }}</span>
      <h1 class="fw-bold text-dark mb-3">À propos d'AgoraTask</h1>
      <p class="lead text-secondary mx-auto col-lg-8">
        AgoraTask est une plateforme web conçue pour simplifier l'organisation du travail,
        la planification des assignations et le suivi des tâches quotidiennes sur le terrain.
      </p>
    </section>

    <section class="mb-5">
      <h2 class="fw-bold text-dark mb-4">Fonctionnalités principales</h2>
      <div class="row g-4">
        <div class="col-12 col-md-4">
          <div class="card h-100 border-0 shadow-sm">
            <div class="card-body p-4">
              <div class="fs-3 text-primary mb-2">
                <i class="bi bi-calendar2-check" aria-hidden="true"></i>
              </div>
              <h3 class="fw-semibold">Planification et assignations</h3>
              <p class="text-secondary small mb-0">
                Gestion des postes de travail, des priorités et des horaires hebdomadaires pour
                répartir efficacement les tâches entre les employés.
              </p>
            </div>
          </div>
        </div>

        <div class="col-12 col-md-4">
          <div class="card h-100 border-0 shadow-sm">
            <div class="card-body p-4">
              <div class="fs-3 text-success mb-2">
                <i class="bi bi-qr-code-scan" aria-hidden="true"></i>
              </div>
              <h3 class="fw-semibold">Suivi terrain et formulaires QR</h3>
              <p class="text-secondary small mb-0">
                Suivi des tâches et sous-tâches du jour, ajout de commentaires et photos, impression
                de formulaires papier avec code QR et numérisation assistée.
              </p>
            </div>
          </div>
        </div>

        <div class="col-12 col-md-4">
          <div class="card h-100 border-0 shadow-sm">
            <div class="card-body p-4">
              <div class="fs-3 text-warning mb-2">
                <i class="bi bi-shield-check" aria-hidden="true"></i>
              </div>
              <h3 class="fw-semibold">Administration et historique</h3>
              <p class="text-secondary small mb-0">
                Gestion centralisée des comptes utilisateurs, des tâches et consultation de
                l'historique complet des journées soumises.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="mb-5">
      <div class="card border-0 shadow-sm">
        <div class="card-body p-4">
          <h2 class="fw-bold text-dark mb-3">Équipe de développement — MAJE++</h2>
          <p class="text-secondary small mb-4">
            Projet développé dans le cadre du cours de projet intégrateur du programme d'informatique au Cégep Garneau.
          </p>
          <div class="row g-3">
            <div v-for="member in teamMembers" :key="member.name" class="col-12 col-sm-6 col-lg-3">
              <div class="p-3 bg-light rounded h-100">
                <div class="fw-semibold text-dark">{{ member.name }}</div>
                <div class="text-secondary small">{{ member.role }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="text-center">
      <RouterLink :to="homeRoute" class="btn btn-dark px-4">
        <i class="bi bi-arrow-left me-2" aria-hidden="true"></i>
        Retour à l'accueil
      </RouterLink>
    </section>
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import pkg from '../../package.json'

const authStore = useAuthStore()
const { isAuthenticated } = storeToRefs(authStore)
const appVersion = pkg.version

const homeRoute = computed(() => {
  if (!isAuthenticated.value) return '/login'
  switch (authStore.getRole()) {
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

const teamMembers = [
  { name: 'Antoine Beaudoin', role: 'Développeur Full Stack — Déploiement & Ops' },
  { name: 'Julien Morel', role: 'Développeur Full Stack — Structure serveur' },
  { name: 'Moussa Dembélé', role: 'Développeur Full Stack — Base de données' },
  { name: 'Evann Marck-Alioune Fofana', role: 'Développeur Full Stack — Structure employée' },
]
</script>
