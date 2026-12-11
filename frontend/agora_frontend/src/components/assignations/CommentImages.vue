<template>
  <div class="comment-images" :data-comment-type="type" :data-comment-id="targetId">
    <div v-if="images.length" class="comment-images-grid">
      <div v-for="nom in images" :key="nom" class="comment-image-item">
        <a
          v-if="sources[nom]"
          :href="sources[nom]"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Voir la photo ${nom}`"
        >
          <img :src="sources[nom]" :alt="`Photo jointe : ${nom}`" loading="lazy" />
        </a>
        <span v-else class="comment-image-loading">{{
          erreursImages[nom] ? 'Image indisponible' : 'Chargement…'
        }}</span>
        <button
          v-if="editable"
          type="button"
          class="comment-image-remove"
          :disabled="chargement"
          :aria-label="`Supprimer la photo ${nom}`"
          @click="supprimer(nom)"
        >
          ×
        </button>
      </div>
    </div>

    <label v-if="editable" class="comment-image-add">
      <span>{{ chargement ? 'Enregistrement…' : '+ Ajouter des photos' }}</span>
      <input
        class="comment-image-input"
        type="file"
        name="images"
        accept="image/jpeg,image/png,image/webp"
        multiple
        :disabled="chargement || images.length >= 10"
        @change="ajouter"
      />
    </label>
    <small v-if="messageErreur" class="comment-image-error" role="alert">{{ messageErreur }}</small>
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

<style scoped>
.comment-images {
  margin-top: 9px;
}
.comment-images-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(115px, 1fr));
  gap: 9px;
}
.comment-image-item {
  position: relative;
  border: 1px solid #dee2e6;
  border-radius: 9px;
  overflow: hidden;
  min-height: 88px;
}
.comment-image-item img {
  width: 100%;
  height: 110px;
  display: block;
  object-fit: cover;
}
.comment-image-loading {
  display: grid;
  place-items: center;
  height: 88px;
  padding: 8px;
  font-size: 0.8rem;
  color: #6c757d;
}
.comment-image-remove {
  position: absolute;
  right: 5px;
  top: 5px;
  border: 0;
  background: #212529e8;
  color: white;
  border-radius: 50%;
  width: 26px;
  height: 26px;
  cursor: pointer;
  font-size: 20px;
  line-height: 1;
}
.comment-image-add {
  display: inline-flex;
  align-items: center;
  border: 1px dashed #198754;
  border-radius: 8px;
  padding: 9px 12px;
  margin-top: 9px;
  color: #146c43;
  cursor: pointer;
  font-size: 0.88rem;
}
.comment-image-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
.comment-image-error {
  display: block;
  margin-top: 5px;
  color: #b02a37;
}
</style>
