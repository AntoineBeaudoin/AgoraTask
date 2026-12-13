import { describe, test, expect } from 'vitest'
import { debutSemaine, datesSemaine, ajouterJours, jourUTC } from '../utils/planningWeek.js'

describe('navigation du planning hebdomadaire', () => {
  test('la semaine commence un lundi, même au changement de mois', () => {
    expect(debutSemaine('2026-12-01')).toBe('2026-11-30')
  })

  test('la semaine contient sept journées, jusqu’au dimanche', () => {
    const semaine = datesSemaine('2026-12-01')
    expect(semaine).toHaveLength(7)
    expect(semaine.at(-1)).toBe('2026-12-06')
  })

  test('la semaine suivante conserve le jour sélectionné', () => {
    expect(ajouterJours('2026-12-01', 7)).toBe('2026-12-08')
  })

  test('une date civile impossible est rejetée', () => {
    expect(() => jourUTC('2026-02-30')).toThrow('Date invalide')
  })
})
