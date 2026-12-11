import { describe, test, expect } from 'vitest';
import { debutSemaine, datesSemaine, ajouterJours, jourISO } from '../services/planningDates.mjs';

describe('Dates hebdomadaires, sans dépendance', () => {
  test('une semaine commence toujours un lundi', () => {
    expect(debutSemaine('2026-12-01')).toBe('2026-11-30');
  });
  test('la semaine traverse correctement le changement de mois', () => {
    expect(datesSemaine('2026-12-01')).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03',
      '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
  });
  test('la semaine traverse correctement le changement d’année', () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
  });
  test('le jour calculé est indépendant du fuseau du navigateur', () => {
    expect(jourISO('2026-12-01')).toBe('mardi');
  });
  test('une date impossible est rejetée', () => {
    expect(() => debutSemaine('2026-02-30')).toThrow();
  });
});
