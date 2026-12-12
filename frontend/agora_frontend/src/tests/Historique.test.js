import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import Historique from '../views/Historique.vue'
import { apiFetch } from '../utils/api.js'

vi.mock('../utils/api.js', () => ({ apiFetch: vi.fn() }))

const SEL = {
  employe: '.select-row',
  badgeEmploye: '.select-row .status-badge',
  badgeAvertissement: 'status-badge--warning',
  badgeSucces: 'status-badge--success',
  enteteEmploye: '.profile-header',
  carteTache: '.task-card',
  titreTache: '.task-card__header h3',
  noteSousTache: '.checklist__item .note',
  barreProgression: '[role="progressbar"]',
}

const employes = [
  { id: 7, prenom: 'Romain', nom: 'Bredy', role: 'coordonnateur', aDesTachesNonTerminees: true },
  {
    id: 8,
    prenom: 'Clara',
    nom: 'Côté',
    role: 'personnel_de_terrain',
    aDesTachesNonTerminees: false,
  },
]
const taches = [
  {
    id: 10,
    isCompleted: false,
    commentaire: 'Préparation reportée',
    commentImages: ['tache.png'],
    occurrence_de_tache: {
      heureDebut: '08:30:00',
      heureFin: '09:00:00',
      priorite: 3,
      task: {
        title: 'Préparer la salle',
        room: 'Salle polyvalente',
        description: 'Installer les tables et les chaises.',
      },
    },
    sous_taches: [
      {
        id: 21,
        workDaySubTaskId: 121,
        titre: 'Installer les tables',
        description: 'Placer les tables.',
        SousTachesAFaire: {
          isCompleted: true,
          commentaire: 'Tables installées',
          commentImages: ['sous-tache.jpg'],
        },
      },
    ],
  },
  {
    id: 11,
    isCompleted: true,
    commentaire: null,
    commentImages: [],
    occurrence_de_tache: {
      heureDebut: '12:00:00',
      heureFin: '12:30:00',
      priorite: 2,
      task: { title: 'Nettoyer les vestiaires', room: 'Vestiaires' },
    },
    sous_taches: [],
  },
]
const jourSoumis = {
  id: 99,
  accountId: 7,
  isSubmitted: true,
  comment: 'Journée terminée avec incident',
  commentImages: ['jour.webp'],
  tasks: [],
}
const CommentImagesStub = {
  name: 'CommentImages',
  props: {
    type: String,
    targetId: [Number, String],
    images: {
      type: Array,
      default: () => [],
    },
    editable: {
      type: Boolean,
      default: false,
    },
  },
  template:
    '<div class="image-stub" :data-type="type" :data-id="targetId" :data-count="images.length" :data-editable="String(editable)"></div>',
}
let wrappers
beforeEach(() => {
  wrappers = []
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 22, 12, 0, 0))
  apiFetch.mockImplementation(async (url) => {
    if (url.startsWith('/historique/history/')) return { data: structuredClone(jourSoumis) }
    if (url.startsWith('/historique/')) return { data: structuredClone(taches) }
    if (url.startsWith('/historique?')) return { data: structuredClone(employes) }
    throw new Error(`URL inattendue: ${url}`)
  })
})
afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
async function afficherPage() {
  const wrapper = mount(Historique, { global: { stubs: { CommentImages: CommentImagesStub } } })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}
async function selectionner(wrapper, index = 0) {
  await wrapper.findAll(SEL.employe)[index].trigger('click')
  await flushPromises()
}

describe('Historique.vue - navigation, historique, progression et photos', () => {
  test('charge la date locale du jour et les employés dès le montage', async () => {
    const wrapper = await afficherPage()
    expect(wrapper.get('#dateHistorique').element.value).toBe('2026-10-22')
    expect(apiFetch).toHaveBeenCalledWith('/historique?date=2026-10-22', { method: 'GET' })
    expect(wrapper.findAll(SEL.employe)).toHaveLength(2)
  })

  test('reflète le statut des employés renvoyé par le backend', async () => {
    const wrapper = await afficherPage()
    const badges = wrapper.findAll(SEL.badgeEmploye)
    expect(badges[0].text()).toBe('Non terminée')
    expect(badges[0].classes()).toContain(SEL.badgeAvertissement)
    expect(badges[0].classes()).not.toContain(SEL.badgeSucces)
    expect(badges[1].text()).toBe('Terminée')
    expect(badges[1].classes()).toContain(SEL.badgeSucces)
    expect(badges[1].classes()).not.toContain(SEL.badgeAvertissement)
  })

  test('affiche un état vide lorsque personne ne travaille ce jour-là', async () => {
    apiFetch.mockResolvedValue({ data: [] })
    const wrapper = await afficherPage()
    expect(wrapper.findAll(SEL.employe)).toHaveLength(0)
    expect(wrapper.text()).toContain('Aucun employé en service')
  })

  test('charge les tâches ET la journée soumise lors de la sélection', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    expect(apiFetch).toHaveBeenCalledWith('/historique/7?date=2026-10-22', { method: 'GET' })
    expect(apiFetch).toHaveBeenCalledWith('/historique/history/7?date=2026-10-22', {
      method: 'GET',
    })
    expect(wrapper.get(SEL.titreTache).text()).toBe('Préparer la salle')
    expect(wrapper.get(SEL.carteTache).text()).toContain('Préparation reportée')
    expect(wrapper.get(SEL.noteSousTache).text()).toContain('Tables installées')
    expect(wrapper.text()).toContain('Journée terminée avec incident')
  })

  test('affiche la progression 1/2 et une barre à 50 %', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    const barre = wrapper.get(SEL.barreProgression)
    expect(wrapper.text()).toContain('1 / 2')
    expect(wrapper.text()).toContain('50 %')
    expect(barre.attributes('aria-valuenow')).toBe('50')
    expect(barre.html()).toContain('width: 50%')
  })

  test('affiche 100 % lorsque toutes les tâches sont terminées', async () => {
    apiFetch.mockImplementation(async (url) => {
      if (url.startsWith('/historique/history/')) return { data: jourSoumis }
      if (url.startsWith('/historique/'))
        return { data: taches.map((t) => ({ ...t, isCompleted: true })) }
      return { data: employes }
    })
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    expect(wrapper.get(SEL.barreProgression).attributes('aria-valuenow')).toBe('100')
    expect(wrapper.text()).toContain('2 / 2')
  })

  test('affiche 0 % et aucun débordement si la journée ne possède aucune tâche', async () => {
    apiFetch.mockImplementation(async (url) => {
      if (url.startsWith('/historique/history/')) return { data: jourSoumis }
      if (url.startsWith('/historique/')) return { data: [] }
      return { data: employes }
    })
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    expect(wrapper.get(SEL.barreProgression).attributes('aria-valuenow')).toBe('0')
    expect(wrapper.text()).toContain('0 / 0')
    expect(wrapper.text()).toContain('Aucune tâche trouvée')
  })

  test('affiche les photos des trois commentaires avec les bons identifiants, sans suppression', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    const photos = wrapper.findAll('.image-stub')
    expect(photos).toHaveLength(3)
    const descriptions = photos.map((p) => [
      p.attributes('data-type'),
      p.attributes('data-id'),
      p.attributes('data-count'),
    ])
    expect(descriptions).toEqual(
      expect.arrayContaining([
        ['day', '99', '1'],
        ['task', '10', '1'],
        ['subtask', '121', '1'],
      ]),
    )
    expect(photos.every((p) => p.attributes('data-editable') === 'false')).toBe(true)
  })

  test('ne montre pas le commentaire de journée lorsqu’aucune journée soumise n’est disponible', async () => {
    apiFetch.mockImplementation(async (url) => {
      if (url.startsWith('/historique/history/'))
        throw Object.assign(new Error('Introuvable'), { status: 404 })
      if (url.startsWith('/historique/')) return { data: taches }
      return { data: employes }
    })
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    expect(wrapper.text()).not.toContain('Journée terminée avec incident')
    expect(wrapper.findAll(SEL.carteTache)).toHaveLength(1)
    expect(wrapper.get(SEL.barreProgression).attributes('aria-valuenow')).toBe('50')
  })

  test('la navigation entre les tâches ne fait aucun nouvel appel API', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    const nbAppels = apiFetch.mock.calls.length
    await wrapper.get('button[aria-label="Tâche suivante"]').trigger('click')
    expect(wrapper.findAll(SEL.carteTache)).toHaveLength(1)
    expect(wrapper.get(SEL.titreTache).text()).toBe('Nettoyer les vestiaires')
    expect(apiFetch).toHaveBeenCalledTimes(nbAppels)
    await wrapper.get('button[aria-label="Tâche précédente"]').trigger('click')
    expect(wrapper.get(SEL.titreTache).text()).toBe('Préparer la salle')
  })

  test('le changement de date vide la sélection et recharge la liste', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    await wrapper.get('#dateHistorique').setValue('2026-10-23')
    await flushPromises()
    expect(apiFetch).toHaveBeenCalledWith('/historique?date=2026-10-23', { method: 'GET' })
    expect(wrapper.find(SEL.enteteEmploye).exists()).toBe(false)
    expect(wrapper.find(SEL.barreProgression).exists()).toBe(false)
    expect(wrapper.findAll(SEL.carteTache)).toHaveLength(0)
  })

  test('changer d’employé réinitialise la navigation à la première tâche', async () => {
    const wrapper = await afficherPage()
    await selectionner(wrapper)
    await wrapper.get('button[aria-label="Tâche suivante"]').trigger('click')
    await selectionner(wrapper, 1)
    expect(apiFetch).toHaveBeenCalledWith('/historique/8?date=2026-10-22', { method: 'GET' })
    expect(wrapper.get(SEL.titreTache).text()).toBe('Préparer la salle')
    expect(wrapper.text()).toContain('Tâche 1 / 2')
  })

  test('une réponse obsolète ne remplace pas la sélection la plus récente', async () => {
    let resoudrePremier
    apiFetch.mockImplementation(async (url) => {
      if (url.startsWith('/historique/history/')) return { data: null }
      if (url.startsWith('/historique/7?'))
        return new Promise((resolve) => {
          resoudrePremier = resolve
        })
      if (url.startsWith('/historique/8?')) return { data: [taches[1]] }
      return { data: employes }
    })
    const wrapper = await afficherPage()
    await wrapper.findAll(SEL.employe)[0].trigger('click')
    await wrapper.findAll(SEL.employe)[1].trigger('click')
    await flushPromises()
    resoudrePremier({ data: taches })
    await flushPromises()
    expect(wrapper.get(`${SEL.enteteEmploye} h2`).text()).toContain('Clara')
    expect(wrapper.get(SEL.titreTache).text()).toBe('Nettoyer les vestiaires')
    expect(wrapper.get(SEL.barreProgression).attributes('aria-valuenow')).toBe('100')
  })

  test('une erreur de liste affiche un état vide plutôt que des données périmées', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    apiFetch.mockRejectedValue(new Error('API indisponible'))
    const wrapper = await afficherPage()
    expect(wrapper.findAll(SEL.employe)).toHaveLength(0)
    expect(wrapper.text()).toContain('Aucun employé en service')
    expect(spy).toHaveBeenCalled()
  })
})