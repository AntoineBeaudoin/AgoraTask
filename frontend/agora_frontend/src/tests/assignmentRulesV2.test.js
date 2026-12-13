import { describe, test, expect } from 'vitest'
import { horairesDistincts, horairesChevauchants, verifierChevauchement } from '../utils/assignmentRules.js'

describe('règles des horaires', () => {
  const a = { id: 1, heureDebut: '19:00:00', heureFin: '20:00:00', taskPriorityId: 3 }
  const copie = { id: 2, heureDebut: '19:00', heureFin: '20:00', taskPriorityId: 3 }
  const prioriteDifferente = { ...copie, id: 3, taskPriorityId: 2 }

  test('deux horaires identiques ne figurent qu’une fois dans le sélecteur', () => {
    expect(horairesDistincts([a, copie]).map((x) => x.id)).toEqual([1])
  })

  test('une priorité différente constitue un horaire distinct', () => {
    expect(horairesDistincts([a, prioriteDifferente])).toHaveLength(2)
  })

  test('deux horaires successifs sans chevauchement sont autorisés', () => {
    expect(horairesChevauchants(a, { heureDebut: '20:00', heureFin: '21:00' })).toBe(false)
  })

  test('la vérification exclut seulement la carte qu’on modifie', () => {
    const jours = [{ accountId: 4, tasks: [
      { id: 10, taskId: 6, occurrence: a },
      { id: 11, taskId: 6, occurrence: { heureDebut: '19:30', heureFin: '20:30' } },
    ] }]
    expect(verifierChevauchement(jours, 4, 6, a, 10)).toBe(true)
  })
})
