import { describe, expect, test, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

function creerRouter() {
  const Vide = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      { path: '/login', name: 'login', component: Vide },
      { path: '/about', name: 'about', component: Vide },
    ],
  })
}

let router

async function monter() {
  router = creerRouter()
  router.push('/')
  await router.isReady()
  return mount(HomeView, { global: { plugins: [router] } })
}

function lien(wrapper, texte) {
  const trouve = wrapper.findAll('a').find((a) => a.text() === texte)
  if (!trouve) throw new Error(`Lien « ${texte} » introuvable`)
  return trouve
}

describe('HomeView.vue - page d’accueil', () => {
  beforeEach(() => {
    router = null
  })

  test('affiche le titre et exactement deux boutons d’action', async () => {
    const wrapper = await monter()
    expect(wrapper.get('h1').text()).toBe('AgoraTask')
    expect(wrapper.findAll('a')).toHaveLength(2)
  })

  test('le bouton « Se connecter » pointe vers la page de connexion', async () => {
    const wrapper = await monter()
    expect(lien(wrapper, 'Se connecter').attributes('href')).toBe(
      router.resolve({ name: 'login' }).href,
    )
  })

  test('le bouton « À propos » pointe vers la page à propos', async () => {
    const wrapper = await monter()
    expect(lien(wrapper, 'À propos').attributes('href')).toBe(
      router.resolve({ name: 'about' }).href,
    )
  })

  test('cliquer sur « Se connecter » navigue vers la route login', async () => {
    const wrapper = await monter()
    await lien(wrapper, 'Se connecter').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('login')
  })

  test('cliquer sur « À propos » navigue vers la route about', async () => {
    const wrapper = await monter()
    await lien(wrapper, 'À propos').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('about')
  })
})