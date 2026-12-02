import { describe, test, expect, vi } from 'vitest';
import { creerPlanningService } from '../services/planningService.mjs';

const horaire = { id: 8, journee: 'mardi', heureDebut: '08:00', heureFin: '09:00' };
const employe = {
  id: 7, role: 'personnel_de_terrain', posteId: 3, IsArchived: false,
  poste: { id: 3, archived: false },
  journeesActivite: { lundi: true, mardi: true, mercredi: false, jeudi: false, vendredi: false, samedi: false, dimanche: false },
};
const poste = { id: 3, tasks: [{ id: 5, occurrences: [horaire], sous_taches: [{ id: 99 }] }] };
const modele = () => ({
  findAll: vi.fn().mockResolvedValue([]), findOne: vi.fn().mockResolvedValue(null),
  findByPk: vi.fn().mockResolvedValue(null), findOrCreate: vi.fn(),
  count: vi.fn().mockResolvedValue(0), update: vi.fn().mockResolvedValue([1]),
  destroy: vi.fn().mockResolvedValue(0), create: vi.fn(),
  bulkCreate: vi.fn(), upsert: vi.fn(),
});
class AssignError extends Error {
  constructor(statusCode, message) { super(message); this.statusCode = statusCode; }
}

function base() {
  const models = Object.fromEntries([
    'Compte','Poste','Task','JourneesActivite','planning_semaine',
    'occurrence_de_tache','sous_tache','work_day','work_day_task','work_day_sub_task',
  ].map((nom) => [nom, modele()]));
  const marker = { generatedAt: null, update: vi.fn().mockResolvedValue(undefined) };
  models.planning_semaine.findOrCreate.mockResolvedValue([marker, true]);
  models.planning_semaine.findByPk.mockResolvedValue(marker);
  models.Compte.findAll.mockResolvedValue([employe]);
  models.Poste.findAll.mockResolvedValue([poste]);
  models.work_day.bulkCreate.mockImplementation(async (rows) => rows.map((r, i) => ({ ...r, id: i + 1 })));
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const bd = { transaction: vi.fn(async (cb) => cb(transaction)) };
  const Op = { ne: Symbol('ne'), in: Symbol('in') };
  const creerAssignation = vi.fn().mockResolvedValue({ id: 19 });
  const supprimerAutomatiques = vi.fn().mockResolvedValue(3);
  const service = creerPlanningService({ models, bd, Op, AssignError, creerAssignation, supprimerAutomatiques });
  return { models, service, marker, creerAssignation, supprimerAutomatiques };
}

describe('Gestion hebdomadaire — logique isolée', () => {
  test('la génération crée uniquement les work_day cochés dans le template', async () => {
    const { service, models } = base();
    await service.genererSemaine('2026-12-01');
    const lignes = models.work_day.bulkCreate.mock.calls[0][0];
    expect(lignes.map(({ date }) => date)).toEqual(['2026-11-30', '2026-12-01']);
  });

  test('la génération conserve le poste habituel dans chaque work_day', async () => {
    const { service, models } = base();
    await service.genererSemaine('2026-12-01');
    expect(models.work_day.bulkCreate.mock.calls[0][0][0].posteId).toBe(3);
  });

  test('la génération refuse une semaine déjà générée', async () => {
    const { service, marker, models } = base();
    marker.generatedAt = new Date();
    await expect(service.genererSemaine('2026-12-01')).rejects.toMatchObject({ statusCode: 409 });
    expect(models.work_day.destroy).not.toHaveBeenCalled();
  });

  test('réinitialiser exige une confirmation explicite', async () => {
    const { service, models } = base();
    await expect(service.reinitialiserSemaine('2026-12-01', 'oui')).rejects.toMatchObject({ statusCode: 400 });
    expect(models.work_day.destroy).not.toHaveBeenCalled();
  });

  test('réinitialiser supprime aussi les tâches manuelles avant de reconstruire', async () => {
    const { service, models } = base();
    models.work_day.findAll.mockResolvedValue([{ id: 9 }]);
    models.work_day_task.findAll.mockResolvedValue([{ id: 11 }, { id: 12 }]);
    const resultat = await service.reinitialiserSemaine('2026-12-01', 'REINITIALISER');
    expect(models.work_day_task.findAll.mock.calls[0][0].where).toHaveProperty('workDayId');
    expect(models.work_day_task.findAll.mock.calls[0][0].where.isAutomatic).toBeUndefined();
    expect(models.work_day_sub_task.destroy.mock.invocationCallOrder[0])
      .toBeLessThan(models.work_day_task.destroy.mock.invocationCallOrder[0]);
    expect(resultat.anciennesTaches).toBe(2);
  });

  test('la régénération du jour supprime uniquement les tâches automatiques', async () => {
    const { service, models, marker, supprimerAutomatiques } = base();
    marker.generatedAt = new Date();
    models.work_day.findAll.mockResolvedValue([{ id: 15, date: '2026-12-01', accountId: 7, posteId: 3 }]);
    await service.regenererJournee('2026-12-01');
    expect(supprimerAutomatiques).toHaveBeenCalledWith('2026-12-01', expect.any(Object));
    expect(models.work_day.destroy).not.toHaveBeenCalled();
  });

  test('ajouter un employé exceptionnel marque le jour pour régénération', async () => {
    const { service, models, marker } = base();
    marker.generatedAt = new Date();
    models.Compte.findByPk.mockResolvedValue({ ...employe, journeesActivite: { mardi: false } });
    models.work_day.findOrCreate.mockResolvedValue([{ id: 6 }, true]);
    await service.ajouterEmployeJour({ date: '2026-12-01', accountId: 7 });
    expect(models.work_day.findOrCreate.mock.calls[0][0].defaults)
      .toMatchObject({ posteId: 3, isExceptional: true, needsRegeneration: true });
  });

  test('changer le poste d’un jour ne change pas le poste habituel', async () => {
    const { service, models, marker } = base();
    marker.generatedAt = new Date();
    const jour = { posteId: 3, update: vi.fn() };
    models.work_day.findOne.mockResolvedValue(jour);
    models.Poste.findOne.mockResolvedValue({ id: 4 });
    await service.changerPosteJour({ date: '2026-12-01', accountId: 7, posteId: 4 });
    expect(jour.update).toHaveBeenCalledWith(
      { posteId: 4, needsRegeneration: true }, expect.any(Object),
    );
    expect(models.Compte.update).not.toHaveBeenCalled();
  });

  test('changer le rôle hors terrain efface poste et journées d’activité', async () => {
    const { service, models } = base();
    const compte = { id: 7, role: 'personnel_de_terrain', posteId: 3, update: vi.fn() };
    models.Compte.findByPk.mockResolvedValue(compte);
    await service.modifierProfil({ accountId: 7, role: 'coordonnateur' });
    expect(models.JourneesActivite.destroy).toHaveBeenCalledWith(
      { where: { compteId: 7 }, transaction: expect.any(Object) },
    );
    expect(compte.update).toHaveBeenCalledWith(
      { role: 'coordonnateur', posteId: null }, expect.any(Object),
    );
  });

  test('les jours actifs exigent sept booléens', async () => {
    const { service, models } = base();
    await expect(service.modifierJoursActivite({ accountId: 7, jours: { lundi: true } }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(models.JourneesActivite.upsert).not.toHaveBeenCalled();
  });
});
