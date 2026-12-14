import { beforeEach, afterEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { apiFetch } from '../utils/api.js'
import Assignments from '../views/Assignments.vue'

vi.mock('../utils/api.js', () => ({ apiFetch: vi.fn() }))

const avant = {
  id: 20,
  journee: 'lundi',
  heureDebut: '08:00:00',
  heureFin: '09:00:00',
  taskPriorityId: 3,
}
const autreJour = {
  id: 21,
  journee: 'mercredi',
  heureDebut: '10:00:00',
  heureFin: '11:00:00',
  taskPriorityId: 3,
}
const recouvrement = {
  id: 24,
  journee: null,
  heureDebut: '08:30:00',
  heureFin: '09:30:00',
  taskPriorityId: 3,
}
const libre = {
  id: 25,
  journee: 'vendredi',
  heureDebut: '15:00:00',
  heureFin: '16:00:00',
  taskPriorityId: 3,
}

const choix = {
  employes: [
    {
      id: 1,
      prenom: 'Clara',
      nom: 'Côté',
      role: 'personnel_de_terrain',
      poste: { id: 7, nom: 'Entretien' },
    },
    { id: 2, prenom: 'Naomi', nom: 'Tremblay', role: 'personnel_de_terrain' },
    { id: 3, prenom: 'Julien', nom: 'Morel', role: 'administrateur' },
  ],
  taches: [
    {
      id: 10,
      title: 'Préparer la salle',
      taskPriorityId: 3,
      occurrences: [avant, autreJour, recouvrement, libre],
    },
    { id: 11, title: 'Nettoyer les vestiaires', taskPriorityId: 3, occurrences: [libre] },
  ],
  priorites: [{ id: 3, task_priority: 'Normale' }],
}

function affectation(id, taskId, horaire, isAutomatic = false) {
  return {
    id,
    taskId,
    occurrenceId: horaire.id,
    isAutomatic,
    isCompleted: false,
    task: { id: taskId, title: taskId === 10 ? 'Préparer la salle' : 'Nettoyer les vestiaires' },
    occurrence: { ...horaire, priority: { task_priority: 'Normale' } },
    subTasks: [],
  }
}

let lignes
let indexId
let semaineGeneree
const wrappers = []

beforeEach(() => {
  vi.resetAllMocks()
  indexId = 400
  semaineGeneree = true
  lignes = [
    {
      id: 50,
      accountId: 1,
      posteId: 7,
      posteDuJour: { id: 7, nom: 'Entretien' },
      account: { id: 1, prenom: 'Clara', nom: 'Côté', poste: { id: 7, nom: 'Entretien' } },
      tasks: [
        affectation(101, 10, avant, true),
        affectation(102, 10, autreJour),
        affectation(103, 11, libre),
      ],
    },
    {
      id: 51,
      accountId: 2,
      posteId: null,
      posteDuJour: null,
      account: { id: 2, prenom: 'Naomi', nom: 'Tremblay' },
      tasks: [affectation(201, 11, libre)],
    },
  ]

  apiFetch.mockImplementation(async (url, params = {}) => {
    if (url.startsWith('/assign/week?')) {
      const date = new URLSearchParams(url.split('?')[1]).get('date')
      return { data: { generee: semaineGeneree, jours: [{ date, aRegenerer: true }] } }
    }
    if (url === '/poste/list') {
      return {
        data: [
          { id: 7, nom: 'Entretien' },
          { id: 8, nom: 'Cuisine' },
        ],
      }
    }
    if (url.startsWith('/assign?')) return { data: structuredClone(lignes) }
    if (url.startsWith('/assign/options?')) return { data: structuredClone(choix) }
    if (url.startsWith('/assign/employees/available?')) {
      return {
        data: [{ id: 4, prenom: 'Alex', nom: 'Boutin', poste: { id: 7, nom: 'Entretien' } }],
      }
    }
    if (url === '/assign/employees/day' && params.method === 'POST') {
      const { accountId } = JSON.parse(params.body)
      lignes.push({
        id: 54,
        accountId,
        posteId: 7,
        posteDuJour: { id: 7, nom: 'Entretien' },
        account: { id: accountId, prenom: 'Alex', nom: 'Boutin' },
        tasks: [],
      })
      return { data: { id: 54 } }
    }
    if (/^\/assign\/employees\/\d+\/day\/poste$/.test(url) && params.method === 'PATCH') {
      const accountId = Number(url.split('/')[3])
      const { posteId } = JSON.parse(params.body)
      const ligne = lignes.find((jour) => jour.accountId === accountId)
      ligne.posteId = posteId
      ligne.posteDuJour =
        posteId === 8
          ? { id: 8, nom: 'Cuisine' }
          : posteId === 7
            ? { id: 7, nom: 'Entretien' }
            : null
      return { data: {} }
    }
    if (url === '/assign/manual') {
      const corps = JSON.parse(params.body)
      const jour = lignes.find((item) => item.accountId === corps.accountId)
      const task = choix.taches.find((item) => item.id === corps.taskId)
      const occurrence = task.occurrences.find((item) => item.id === corps.occurrenceId)
      const cree = affectation(++indexId, corps.taskId, occurrence)
      jour.tasks.push(cree)
      return { data: { id: cree.id } }
    }
    if (url === '/assign/occurrences') {
      const corps = JSON.parse(params.body)
      return { data: { id: ++indexId, tacheId: corps.taskId, ...corps, journee: null } }
    }
    if (params.method === 'DELETE' && url.startsWith('/assign/tasks/')) {
      const id = Number(url.split('/').pop())
      for (const jour of lignes) jour.tasks = jour.tasks.filter((item) => item.id !== id)
      return { data: { id } }
    }
    if (params.method === 'PATCH' && url.includes('/occurrence')) return { data: {} }
    if (url === '/assign/day/regenerate') return { data: { creees: 2, supprimees: 2, ignorees: 0 } }
    if (url === '/assign/week/reset') return { data: { success: true } }
    if (url === '/assign/week/generate') {
      semaineGeneree = true
      return { data: { success: true } }
    }
    throw new Error(`Requête inattendue : ${url}`)
  })
})

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
})

const LIGNE = '.select-row'
const SELECT_POSTE = '.select-row__field select'
const AUTO = '[data-testid="auto-marker"]'
const NAV_TACHES = '[aria-label="Navigation entre les tâches"]'
const DIALOGUE_MANUEL = '[aria-labelledby="titreManuel"]'
const DIALOGUE_AJOUT = '[aria-labelledby="titreAjout"]'
const SELECT_MODIF_HORAIRE = 'select[id^="modifier-occurrence-"]'

function bouton(racine, texte) {
  const trouve = racine.findAll('button').find((b) => b.text().includes(texte))
  if (!trouve) throw new Error(`Bouton « ${texte} » introuvable`)
  return trouve
}

function metrique(wrapper, index) {
  return wrapper.get('.task-card').findAll('.metric')[index]
}

async function monter() {
  const wrapper = mount(Assignments)
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

async function selectionner(wrapper, index = 0) {
  await wrapper.findAll(LIGNE)[index].get('.select-row__button').trigger('click')
}

async function ouvrirManuel(wrapper, index = 0) {
  await selectionner(wrapper, index)
  await bouton(wrapper, 'Assigner manuellement').trigger('click')
  await flushPromises()
}

async function choisirManuel(wrapper, horaireId) {
  await ouvrirManuel(wrapper)
  await wrapper.findAll('input[name="tacheManuelle"]')[0].setValue('10')
  await wrapper.get('#occurrenceManuelle').setValue(String(horaireId))
}

async function ouvrirModificationHoraire(wrapper) {
  await bouton(wrapper, "Modifier l'horaire").trigger('click')
  await flushPromises()
}

describe('Assignments.vue V2 : API entièrement simulée', () => {
  test('charge la semaine, les postes et la journée au montage', async () => {
    await monter()
    expect(apiFetch).toHaveBeenCalledWith(
      expect.stringMatching(/^\/assign\?date=\d{4}-\d{2}-\d{2}$/),
      { method: 'GET' },
    )
    expect(apiFetch).toHaveBeenCalledWith(
      expect.stringMatching(/^\/assign\/week\?date=\d{4}-\d{2}-\d{2}$/),
      { method: 'GET' },
    )
    expect(apiFetch).toHaveBeenCalledWith('/poste/list', { method: 'GET' })
  })

  test('recherche instantanément les employés sans requête supplémentaire', async () => {
    const wrapper = await monter()
    const appels = apiFetch.mock.calls.length
    await wrapper.get('#rechercheEmploye').setValue('cote')
    expect(wrapper.findAll(LIGNE)).toHaveLength(1)
    expect(wrapper.get(LIGNE).text()).toContain('Clara')
    expect(apiFetch).toHaveBeenCalledTimes(appels)
  })

  test('affiche le poste du jour dans le sélecteur de chaque employé', async () => {
    const wrapper = await monter()
    expect(wrapper.findAll(LIGNE)[0].get(SELECT_POSTE).element.value).toBe('7')
    await selectionner(wrapper)
    expect(wrapper.get('.profile-header').text()).toContain('Poste : Entretien')
  })

  test('signale une affectation automatique dans la liste', async () => {
    const wrapper = await monter()
    expect(wrapper.findAll(LIGNE)[0].find(AUTO).exists()).toBe(true)
    expect(wrapper.findAll(LIGNE)[1].find(AUTO).exists()).toBe(false)
  })

  test('navigue entre les tâches d’un employé sans appel API', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    const appels = apiFetch.mock.calls.length
    await wrapper.get('[aria-label="Tâche suivante"]').trigger('click')
    expect(wrapper.get(NAV_TACHES).text()).toContain('2 / 3')
    expect(apiFetch).toHaveBeenCalledTimes(appels)
  })

  test('affiche horaire et priorité sans exposer le jour des occurrences', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    expect(metrique(wrapper, 0).text()).toContain('08:00 – 09:00')
    expect(metrique(wrapper, 1).text()).toContain('Normale')
    expect(wrapper.get('.task-card').text()).not.toMatch(/lundi|mercredi|vendredi|n°\s*20/i)
  })

  test('le formulaire manuel concerne seulement l’employé sélectionné', async () => {
    const wrapper = await monter()
    await ouvrirManuel(wrapper)
    expect(wrapper.get('#titreManuel').text()).toContain('Assigner une tâche')
    expect(wrapper.get(`${DIALOGUE_MANUEL} .dialog__header`).text()).toContain('Clara Côté')
    expect(wrapper.find('#employeManuel').exists()).toBe(false)
  })

  test('propose tous les horaires distincts, quelle que soit la journée', async () => {
    const wrapper = await monter()
    await ouvrirManuel(wrapper)
    await wrapper.findAll('input[name="tacheManuelle"]')[0].setValue('10')
    const choixHoraires = wrapper.get('#occurrenceManuelle').findAll('option')
    expect(choixHoraires.map((item) => item.element.value)).toEqual(['', '20', '21', '24', '25'])
    expect(wrapper.get('#occurrenceManuelle').text()).not.toMatch(
      /lundi|mercredi|vendredi|n°\s*\d+/i,
    )
  })

  test('rejette une tâche déjà présente à un horaire chevauchant sans POST', async () => {
    const wrapper = await monter()
    await choisirManuel(wrapper, 24)
    await wrapper.get(`${DIALOGUE_MANUEL} form`).trigger('submit')
    await flushPromises()
    expect(wrapper.get('#titreChevauchement').text()).toContain('Horaire déjà utilisé')
    expect(apiFetch.mock.calls.some(([url]) => url === '/assign/manual')).toBe(false)
  })

  test('accepte la même tâche à un horaire distinct et augmente le compteur', async () => {
    const wrapper = await monter()
    await choisirManuel(wrapper, 25)
    await wrapper.get(`${DIALOGUE_MANUEL} form`).trigger('submit')
    await flushPromises()
    expect(apiFetch.mock.calls.find(([url]) => url === '/assign/manual')).toBeTruthy()
    expect(wrapper.findAll(LIGNE)[0].text()).toContain('4 tâche(s)')
  })

  test('un nouvel horaire manuel n’envoie aucun champ de jour au serveur', async () => {
    const wrapper = await monter()
    await ouvrirManuel(wrapper)
    await wrapper.findAll('input[name="tacheManuelle"]')[0].setValue('10')
    const dialogue = wrapper.get(DIALOGUE_MANUEL)
    await bouton(dialogue, 'Créer un horaire').trigger('click')
    await wrapper.get('#manuelDebut').setValue('16:00')
    await wrapper.get('#manuelFin').setValue('17:00')
    await bouton(wrapper.get(DIALOGUE_MANUEL), 'Créer cet horaire').trigger('click')
    await flushPromises()
    const corps = JSON.parse(
      apiFetch.mock.calls.find(([url]) => url === '/assign/occurrences')[1].body,
    )
    expect(corps).not.toHaveProperty('journee')
    expect(corps).toMatchObject({ heureDebut: '16:00', heureFin: '17:00' })
  })

  test('le changement d’horaire propose les horaires des autres jours', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    await ouvrirModificationHoraire(wrapper)
    expect(
      wrapper
        .get(SELECT_MODIF_HORAIRE)
        .findAll('option')
        .map((item) => item.element.value),
    ).toContain('25')
  })

  test('le changement d’horaire permet la création d’un horaire inédit', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    await ouvrirModificationHoraire(wrapper)
    await bouton(wrapper.get('.task-card'), 'Créer un horaire').trigger('click')
    await wrapper.get('#modifDebut').setValue('16:00')
    await wrapper.get('#modifFin').setValue('17:00')
    await bouton(wrapper.get('.task-card'), 'Créer cet horaire').trigger('click')
    await flushPromises()
    expect(wrapper.get(SELECT_MODIF_HORAIRE).element.value).toBe('401')
  })

  test('refuse de changer vers un horaire qui chevauche une autre assignation de la même tâche', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    await wrapper.get('[aria-label="Tâche suivante"]').trigger('click')
    await ouvrirModificationHoraire(wrapper)
    await wrapper.get(SELECT_MODIF_HORAIRE).setValue('24')
    await bouton(wrapper.get('.task-card'), 'Enregistrer').trigger('click')
    await flushPromises()
    expect(wrapper.get('#titreChevauchement').text()).toContain('Horaire déjà utilisé')
    expect(
      apiFetch.mock.calls.some(
        ([url]) => url.includes('/occurrence') && url.startsWith('/assign/tasks/'),
      ),
    ).toBe(false)
  })

  test('deux affectations de la même tâche restent deux cartes distinctes', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    expect(wrapper.get(NAV_TACHES).text()).toContain('1 / 3')
    expect(metrique(wrapper, 0).text()).toContain('08:00 – 09:00')
    await wrapper.get('[aria-label="Tâche suivante"]').trigger('click')
    expect(wrapper.get('.task-card h3').text()).toBe('Préparer la salle')
    expect(metrique(wrapper, 0).text()).toContain('10:00 – 11:00')
  })

  test('la suppression retire la bonne assignation et diminue le compteur', async () => {
    const wrapper = await monter()
    await selectionner(wrapper)
    await bouton(wrapper, 'Retirer cette assignation').trigger('click')
    expect(apiFetch.mock.calls.some(([, args]) => args?.method === 'DELETE')).toBe(false)
    await bouton(wrapper, 'Confirmer la suppression').trigger('click')
    await flushPromises()
    expect(apiFetch).toHaveBeenCalledWith('/assign/tasks/101', { method: 'DELETE' })
    expect(wrapper.findAll(LIGNE)[0].text()).toContain('2 tâche(s)')
  })

  test('la régénération quotidienne demande confirmation et conserve le nouvel endpoint', async () => {
    const wrapper = await monter()
    await bouton(wrapper, 'horaire de la journée').trigger('click')
    expect(apiFetch.mock.calls.some(([url]) => url === '/assign/day/regenerate')).toBe(false)
    expect(wrapper.get('#titreJour').text()).toContain('Régénérer')
    await bouton(wrapper, 'Régénérer la journée').trigger('click')
    await flushPromises()
    expect(apiFetch).toHaveBeenCalledWith(
      '/assign/day/regenerate',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  test('la réinitialisation hebdomadaire demande confirmation', async () => {
    const wrapper = await monter()
    await bouton(wrapper, 'horaire de la semaine').trigger('click')
    expect(apiFetch.mock.calls.some(([url]) => url === '/assign/week/reset')).toBe(false)
    expect(wrapper.get('#titreReset').text()).toContain('Réinitialiser')
    await bouton(wrapper, 'Réinitialiser la semaine').trigger('click')
    await flushPromises()
    expect(apiFetch).toHaveBeenCalledWith(
      '/assign/week/reset',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  test('un employé exceptionnel apparaît avec zéro tâche', async () => {
    const wrapper = await monter()

    await bouton(wrapper, '+ Ajouter à l').trigger('click')
    await flushPromises()

    await wrapper.get('#ajoutEmploye').setValue('4')

    expect(wrapper.get('#titreAjout').text()).toContain('Ajouter')

    // Soumettre réellement le formulaire
    await wrapper.get(`${DIALOGUE_AJOUT} form`).trigger('submit')
    await flushPromises()

    expect(apiFetch).toHaveBeenCalledWith(
      '/assign/employees/day',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"accountId":4'),
      }),
    )

    expect(wrapper.findAll(LIGNE)).toHaveLength(3)

    expect(wrapper.findAll(LIGNE)[2].text()).toContain('0 tâche(s)')
  })

  test('changer le poste du jour déclenche PATCH et actualise la liste', async () => {
    const wrapper = await monter()
    await wrapper.findAll(LIGNE)[0].get(SELECT_POSTE).setValue('8')
    await flushPromises()
    expect(apiFetch).toHaveBeenCalledWith(
      '/assign/employees/1/day/poste',
      expect.objectContaining({ method: 'PATCH', body: expect.stringContaining('"posteId":8') }),
    )
    expect(wrapper.findAll(LIGNE)[0].get(SELECT_POSTE).element.value).toBe('8')
  })
})