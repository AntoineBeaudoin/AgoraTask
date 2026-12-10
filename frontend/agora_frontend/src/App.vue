<script setup>
import { RouterLink, RouterView } from 'vue-router';
import FooterComponent from './components/FooterComponent.vue';
import NavBar from './components/NavBar.vue';
</script>

<template>
  <header>
    <NavBar />
  </header>

  <RouterView />
  <FooterComponent />
</template>

<style scoped>
img{
  max-width: 90%;
}
</style>