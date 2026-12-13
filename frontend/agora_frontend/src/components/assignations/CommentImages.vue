<template>
  <div class="mt-2" :data-comment-type="type" :data-comment-id="targetId">
    <div v-if="images.length" class="photo-grid photo-grid--compact">
      <div v-for="nom in images" :key="nom" class="photo-tile photo-tile--overlay">
        <a
          v-if="sources[nom]"
          :href="sources[nom]"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Voir la photo ${nom}`"
        >
          <img class="photo-tile__img" :src="sources[nom]" :alt="`Photo jointe : ${nom}`" loading="lazy" />
        </a>
        <span v-else class="photo-tile__status">{{
          erreursImages[nom] ? 'Image indisponible' : 'Chargement…'
        }}</span>
        <button
          v-if="editable"
          type="button"
          class="photo-tile__overlay-remove"
          :disabled="chargement"
          :aria-label="`Supprimer la photo ${nom}`"
          @click="supprimer(nom)"
        >
          ×
        </button>
      </div>
    </div>

    <label v-if="editable" class="photo-add">
      <span>{{ chargement ? 'Enregistrement…' : '+ Ajouter des photos' }}</span>
      <input
        class="visually-hidden"
        type="file"
        name="images"
        accept="image/jpeg,image/png,image/webp"
        multiple
        :disabled="chargement || images.length >= 10"
        @change="ajouter"
      />
    </label>
    <small v-if="messageErreur" class="field-error d-block mt-1" role="alert">{{ messageErreur }}</small>
  </div>
</template>

<script setup>
import { reactive, ref, watch, onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  type: { type: String, required: true, validator: (v) => ['day', 'task', 'subtask'].includes(v) },
  targetId: { type: [Number, String], required: true },
  images: { type: Array, default: () => [] },
  editable: { type: Boolean, default: false },
})
const emit = defineEmits(['update:images'])
const auth = useAuthStore()
const sources = reactive({})
const erreursImages = reactive({})
const chargement = ref(false)
const messageErreur = ref('')
let version = 0

const baseConfigured = String(import.meta.env.VITE_API_BASE || 'http://localhost:3000').replace(
  /\/$/,
  '',
)

const apiBase = baseConfigured.endsWith('/api') ? baseConfigured : `${baseConfigured}/api`

function jeton() {
  let depuisStore = null
  try {
    depuisStore =
      typeof auth.getToken === 'function' ? auth.getToken() : (auth.token ?? auth.accessToken)
  } catch {}
  const valeur = depuisStore?.value ?? depuisStore
  if (valeur) return String(valeur)
  return sessionStorage.getItem('token') || localStorage.getItem('token') || null
}
function urlCible(nom = '') {
  const prefix = `${apiBase}/work_day/images/${encodeURIComponent(props.type)}/${encodeURIComponent(String(props.targetId))}`
  return nom ? `${prefix}/${encodeURIComponent(nom)}` : prefix
}
async function appeler(url, options = {}) {
  const token = jeton()
  const headers = { ...options.headers }
  if (token) headers.Authorization = `Bearer ${token}`
  const result = await fetch(url, { ...options, headers, credentials: 'include' })
  if (!result.ok) {
    const error = await result.json().catch(() => ({}))
    throw new Error(error.message || `Requête refusée (${result.status})`)
  }
  return result
}
function viderSources() {
  for (const src of Object.values(sources)) URL.revokeObjectURL(src)
  for (const key of Object.keys(sources)) delete sources[key]
  for (const key of Object.keys(erreursImages)) delete erreursImages[key]
}
async function chargerSources() {
  const maVersion = ++version
  viderSources()
  if (!props.targetId) return
  for (const nom of props.images) {
    if (typeof nom !== 'string') continue
    try {
      const response = await appeler(urlCible(nom))
      const src = URL.createObjectURL(await response.blob())
      if (maVersion !== version) {
        URL.revokeObjectURL(src)
        return
      }
      sources[nom] = src
    } catch {
      if (maVersion === version) erreursImages[nom] = true
    }
  }
}
watch(() => [props.type, props.targetId, ...props.images], chargerSources, { immediate: true })
onBeforeUnmount(() => {
  ++version
  viderSources()
})

async function ajouter(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (!files.length || !props.editable) return
  messageErreur.value = ''
  if (files.length > 5 || props.images.length + files.length > 10) {
    messageErreur.value = 'Maximum 5 photos par ajout et 10 par commentaire.'
    return
  }
  if (
    files.some(
      (f) =>
        f.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(f.type),
    )
  ) {
    messageErreur.value = 'Photos JPEG, PNG ou WebP, de 5 Mo maximum.'
    return
  }
  chargement.value = true
  try {
    const body = new FormData()
    for (const file of files) body.append('images', file)
    const response = await appeler(urlCible(), { method: 'POST', body })
    const data = await response.json()
    emit('update:images', data.data?.commentImages ?? [])
  } catch (error) {
    messageErreur.value = error.message
  } finally {
    chargement.value = false
  }
}
async function supprimer(nom) {
  if (!props.editable) return
  chargement.value = true
  messageErreur.value = ''
  try {
    const response = await appeler(urlCible(nom), { method: 'DELETE' })
    const data = await response.json()
    emit('update:images', data.data?.commentImages ?? [])
  } catch (error) {
    messageErreur.value = error.message
  } finally {
    chargement.value = false
  }
}
</script>