<script setup>
import { RouterView } from 'vue-router';
import FooterComponent from './components/FooterComponent.vue';
import NavBar from './components/NavBar.vue';
</script>

<template>
  <div class="d-flex flex-column min-vh-100">
    <header>
      <NavBar />
    </header>

    <div class="flex-grow-1">
      <RouterView />
    </div>

    <FooterComponent />
  </div>
</template>

<style scoped>
img{
  max-width: 90%;
}
</style>