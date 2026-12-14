<template>
  <main class="page">
    <section class="hero">
      <h1 class="hero__title">AgoraTask</h1>
      <p class="hero__lead">
        Plateforme de gestion de tâches
      </p>

      <div class="hero__actions">
        <RouterLink :to="{ name: 'login' }" class="btn btn-primary">Se connecter</RouterLink>
        <RouterLink :to="{ name: 'about' }" class="btn btn-outline-secondary">À propos</RouterLink>
      </div>
    </section>
  </main>
</template>