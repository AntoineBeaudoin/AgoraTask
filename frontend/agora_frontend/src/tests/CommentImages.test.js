import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CommentImages from '../components/assignations/CommentImages.vue'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/stores/auth', () => ({ useAuthStore: vi.fn() }))
let originalCreate, originalRevoke
let wrappers
beforeEach(() => {
  vi.resetAllMocks()
  wrappers = []
  useAuthStore.mockReturnValue({ getToken: () => 'jeton-test' })
  originalCreate = URL.createObjectURL
  originalRevoke = URL.revokeObjectURL
  URL.createObjectURL = vi.fn(() => 'blob:photo-test')
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, options = {}) => {
      if (options.method === 'POST')
        return { ok: true, json: async () => ({ data: { commentImages: ['nouvelle.png'] } }) }
      if (options.method === 'DELETE')
        return { ok: true, json: async () => ({ data: { commentImages: [] } }) }
      return { ok: true, blob: async () => new Blob(['photo'], { type: 'image/png' }) }
    }),
  )
})
afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  if (originalCreate) URL.createObjectURL = originalCreate
  else delete URL.createObjectURL
  if (originalRevoke) URL.revokeObjectURL = originalRevoke
  else delete URL.revokeObjectURL
  vi.unstubAllGlobals()
})
function monter(props = {}) {
  const wrapper = mount(CommentImages, {
    props: { type: 'task', targetId: 108, images: [], ...props },
  })
  wrappers.push(wrapper)
  return wrapper
}
function fichier(nom = 'preuve.png', type = 'image/png', taille = 3) {
  return new File([new Uint8Array(taille)], nom, { type })
}
async function choisir(wrapper, files) {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: files })
  await input.trigger('change')
  await flushPromises()
}

describe('CommentImages.vue - images des commentaires', () => {
  test('lit une image avec le jeton et affiche sa miniature', async () => {
    const wrapper = monter({ images: ['abc.png'] })
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/work_day\/images\/task\/108\/abc.png$/),
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({ Authorization: 'Bearer jeton-test' }),
      }),
    )
    expect(wrapper.get('img').attributes('src')).toBe('blob:photo-test')
  })

  test('en lecture seule, ne propose ni ajout ni suppression', async () => {
    const wrapper = monter({ images: ['abc.png'], editable: false })
    await flushPromises()
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
    expect(wrapper.find('.comment-image-remove').exists()).toBe(false)
  })

  test('en mode édition, envoie plusieurs fichiers via FormData sans fixer Content-Type', async () => {
    const wrapper = monter({ editable: true })
    await choisir(wrapper, [fichier('un.png'), fichier('deux.png')])
    const appel = fetch.mock.calls.find(([, options]) => options?.method === 'POST')
    expect(appel).toBeTruthy()
    expect(appel[1].body).toBeInstanceOf(FormData)
    expect([...appel[1].body.keys()]).toEqual(['images', 'images'])
    expect(Object.keys(appel[1].headers)).toEqual(['Authorization'])
    expect(wrapper.emitted('update:images')[0][0]).toEqual(['nouvelle.png'])
  })

  test('supprime une photo avec le bon endpoint', async () => {
    const wrapper = monter({ editable: true, images: ['abc.png'] })
    await flushPromises()
    await wrapper.get('[aria-label="Supprimer la photo abc.png"]').trigger('click')
    await flushPromises()
    const appel = fetch.mock.calls.find(([, options]) => options?.method === 'DELETE')
    expect(appel[0]).toMatch(/\/api\/work_day\/images\/task\/108\/abc.png$/)
    expect(wrapper.emitted('update:images')[0][0]).toEqual([])
  })

  test('rejette localement un fichier non-image', async () => {
    const wrapper = monter({ editable: true })
    await choisir(wrapper, [fichier('texte.txt', 'text/plain')])
    expect(wrapper.get('[role="alert"]').text()).toMatch(/JPEG, PNG ou WebP/)
    expect(fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  test('rejette une photo dépassant 5 Mo', async () => {
    const wrapper = monter({ editable: true })
    await choisir(wrapper, [fichier('grosse.png', 'image/png', 5 * 1024 * 1024 + 1)])
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  test('rejette un lot de plus de cinq images', async () => {
    const wrapper = monter({ editable: true })
    await choisir(
      wrapper,
      Array.from({ length: 6 }, (_, i) => fichier(`${i}.png`)),
    )
    expect(wrapper.get('[role="alert"]').text()).toMatch(/Maximum 5/)
  })

  test('révoque les URLs temporaires après démontage', async () => {
    const wrapper = monter({ images: ['abc.png'] })
    await flushPromises()
    wrapper.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-test')
    wrappers = []
  })
})
