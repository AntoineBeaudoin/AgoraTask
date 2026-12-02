import {
  JOURS_ACTIVITE, dateUTC, debutSemaine, datesSemaine, jourISO,
} from './planningDates.mjs';

// Aucun import de Sequelize ici : dépendances injectées pour les tests.
export function creerPlanningService({
  models, bd, Op, AssignError, creerAssignation, supprimerAutomatiques,
}) {
  const {
    Compte, Poste, Task, JourneesActivite, planning_semaine,
    occurrence_de_tache, sous_tache, work_day, work_day_task, work_day_sub_task,
  } = models;

  const erreur = (code, message) => { throw new AssignError(code, message); };
  const jourValide = (date) => {
    try { dateUTC(date); } catch (e) { erreur(400, e.message); }
    return jourISO(date);
  };
  const identifiant = (id, nom) => {
    if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0 || id == null || id === '') {
      erreur(400, `${nom} invalide.`);
    }
    return Number(id);
  };

  async function verrouillerSemaine(date, transaction) {
    const semaineDebut = debutSemaine(date);
    // La ligne de planification est notre verrou commun aux mutations d'une semaine.
    const [marqueur] = await planning_semaine.findOrCreate({
      where: { semaineDebut },
      defaults: { generatedAt: null },
      transaction,
    });
    const verrou = await planning_semaine.findByPk(semaineDebut, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    return verrou ?? marqueur;
  }

  async function templateActif(transaction) {
    return Compte.findAll({
      where: {
        IsArchived: false,
        role: 'personnel_de_terrain',
        posteId: { [Op.ne]: null },
      },
      include: [
        { model: JourneesActivite, as: 'journeesActivite', required: false },
        { model: Poste, as: 'poste', required: true, where: { archived: false } },
      ],
      transaction,
    });
  }

  async function supprimerToutesLesJournees(dates, transaction) {
    const jours = await work_day.findAll({
      where: { date: { [Op.in]: dates } }, attributes: ['id'], transaction,
    });
    const ids = jours.map((j) => j.id);
    if (!ids.length) return { journees: 0, taches: 0 };
    const taches = await work_day_task.findAll({
      where: { workDayId: { [Op.in]: ids } }, attributes: ['id'], transaction,
    });
    const idsTaches = taches.map((t) => t.id);
    if (idsTaches.length) {
      await work_day_sub_task.destroy({
        where: { workDayTaskId: { [Op.in]: idsTaches } }, transaction,
      });
      await work_day_task.destroy({
        where: { id: { [Op.in]: idsTaches } }, transaction,
      });
    }
    await work_day.destroy({ where: { id: { [Op.in]: ids } }, transaction });
    return { journees: ids.length, taches: idsTaches.length };
  }

  async function construireJournees(dates, transaction) {
    const employes = await templateActif(transaction);
    const lignes = [];
    for (const employe of employes) {
      for (const date of dates) {
        if (employe.journeesActivite?.[jourISO(date)] === true) {
          lignes.push({
            accountId: employe.id, date, posteId: employe.posteId,
            isExceptional: false, needsRegeneration: false, isSubmitted: false,
          });
        }
      }
    }
    if (!lignes.length) return [];
    return work_day.bulkCreate(lignes, { transaction, returning: true });
  }

  async function creerTachesDesJournees(jours, transaction) {
    const ids = [...new Set(jours.map((j) => j.posteId).filter(Boolean))];
    if (!ids.length) return { creees: 0, ignorees: 0 };
    const postes = await Poste.findAll({
      where: { id: { [Op.in]: ids }, archived: false },
      include: [{
        model: Task, as: 'tasks', required: false, where: { archived: false },
        through: { attributes: [] },
        include: [
          { model: occurrence_de_tache, as: 'occurrences', required: false },
          { model: sous_tache, as: 'sous_taches', required: false },
        ],
      }], transaction,
    });
    const postesParId = new Map(postes.map((p) => [Number(p.id), p]));
    let creees = 0, ignorees = 0;
    for (const jour of jours) {
      const poste = postesParId.get(Number(jour.posteId));
      for (const tache of poste?.tasks ?? []) {
        const plages = [...(tache.occurrences ?? [])]
          .filter((horaire) => Boolean(horaire.heureDebut && horaire.heureFin))
          .sort((a, b) =>
            Number(b.journee === jourISO(jour.date)) - Number(a.journee === jourISO(jour.date)) ||
            String(a.heureDebut).localeCompare(String(b.heureDebut)) ||
            Number(a.id) - Number(b.id),
          );
        let creee = null;
        for (const horaire of plages) {
          // Une mauvaise plage historique ne doit pas bloquer toute la semaine.
          try {
            creee = await creerAssignation({
              accountId: jour.accountId, date: jour.date, taskId: tache.id,
              horaire, sousTaches: tache.sous_taches ?? [],
              isAutomatic: true, transaction,
            });
          } catch (e) {
            if (e.statusCode === 400) continue;
            throw e;
          }
          if (creee) break;
        }
        if (creee) creees++;
        else ignorees++;
      }
    }
    return { creees, ignorees };
  }

  async function executerPlanification(dates, marqueur, transaction) {
    const supprimees = await supprimerToutesLesJournees(dates, transaction);
    const jours = await construireJournees(dates, transaction);
    const taches = await creerTachesDesJournees(jours, transaction);
    await marqueur.update({ generatedAt: new Date() }, { transaction });
    return {
      semaineDebut: dates[0], semaineFin: dates[6],
      joursCrees: jours.length, anciennesJournees: supprimees.journees,
      anciennesTaches: supprimees.taches, ...taches,
    };
  }

  async function genererSemaine(date) {
    jourValide(date);
    return bd.transaction(async (transaction) => {
      const marqueur = await verrouillerSemaine(date, transaction);
      if (marqueur.generatedAt) {
        erreur(409, 'Cette semaine existe déjà : utilisez Réinitialiser la semaine.');
      }
      const dates = datesSemaine(date);
      const deja = await work_day.count({
        where: { date: { [Op.in]: dates } }, transaction,
      });
      if (deja) {
        erreur(409, 'Des journées existent déjà dans cette semaine. Réinitialisation explicite requise.');
      }
      return executerPlanification(dates, marqueur, transaction);
    });
  }

  async function reinitialiserSemaine(date, confirmation) {
    jourValide(date);
    if (confirmation !== 'REINITIALISER') {
      erreur(400, 'Confirmation explicite requise : REINITIALISER.');
    }
    return bd.transaction(async (transaction) => {
      const marqueur = await verrouillerSemaine(date, transaction);
      return executerPlanification(datesSemaine(date), marqueur, transaction);
    });
  }

  async function regenererJournee(date) {
    jourValide(date);
    return bd.transaction(async (transaction) => {
      const marqueur = await verrouillerSemaine(date, transaction);
      if (!marqueur.generatedAt) erreur(409, 'Générez la semaine avant de régénérer une journée.');
      const jours = await work_day.findAll({
        where: { date }, transaction, lock: transaction.LOCK.UPDATE,
      });
      // Uniquement les tâches automatiques. Les tâches manuelles subsistent.
      const supprimees = await supprimerAutomatiques(date, transaction);
      const resultat = await creerTachesDesJournees(jours, transaction);
      await work_day.update(
        { needsRegeneration: false }, { where: { date }, transaction },
      );
      return { date, supprimees, ...resultat };
    });
  }

  async function listerSemaine(date) {
    jourValide(date);
    const debut = debutSemaine(date);
    const dates = datesSemaine(date);
    const [marqueur, jours] = await Promise.all([
      planning_semaine.findByPk(debut),
      work_day.findAll({
        where: { date: { [Op.in]: dates } },
        include: [{ model: work_day_task, as: 'tasks', attributes: ['id', 'isCompleted', 'isAutomatic'], required: false }],
      }),
    ]);
    return {
      semaineDebut: debut, semaineFin: dates[6], generee: Boolean(marqueur?.generatedAt),
      jours: dates.map((jour) => {
        const liste = jours.filter((j) => j.date === jour);
        const taches = liste.flatMap((j) => j.tasks ?? []);
        return {
          date: jour, journee: jourISO(jour), employes: liste.length,
          taches: taches.length, terminees: taches.filter((t) => t.isCompleted).length,
          aRegenerer: liste.some((j) => j.needsRegeneration),
        };
      }),
    };
  }

  async function listerEmployesAjoutables(date) {
    const journee = jourValide(date);
    const [employes, planifies] = await Promise.all([
      templateActif(),
      work_day.findAll({ where: { date }, attributes: ['accountId'] }),
    ]);
    const presents = new Set(planifies.map((j) => Number(j.accountId)));
    return employes.filter((c) =>
      !presents.has(Number(c.id)) && c.journeesActivite?.[journee] !== true,
    );
  }

  async function ajouterEmployeJour({ date, accountId }) {
    const journee = jourValide(date);
    const id = identifiant(accountId, 'Employé');
    return bd.transaction(async (transaction) => {
      const marqueur = await verrouillerSemaine(date, transaction);
      if (!marqueur.generatedAt) erreur(409, 'Générez la semaine avant un ajout exceptionnel.');
      const compte = await Compte.findByPk(id, {
        include: [
          { model: JourneesActivite, as: 'journeesActivite', required: false },
          { model: Poste, as: 'poste', required: false },
        ], transaction,
      });
      if (!compte || compte.IsArchived || compte.role !== 'personnel_de_terrain' ||
          !compte.posteId || compte.poste?.archived || !compte.poste) {
        erreur(403, 'Employé de terrain avec poste actif requis.');
      }
      if (compte.journeesActivite?.[journee] === true) {
        erreur(409, 'Cet employé est déjà prévu dans le modèle de ce jour.');
      }
      const [ligne, creee] = await work_day.findOrCreate({
        where: { accountId: id, date },
        defaults: {
          posteId: compte.posteId, isExceptional: true,
          needsRegeneration: true, isSubmitted: false,
        }, transaction,
      });
      if (!creee) erreur(409, 'Cet employé est déjà présent dans la journée.');
      return ligne;
    });
  }

  async function changerPosteJour({ date, accountId, posteId }) {
    jourValide(date);
    const id = identifiant(accountId, 'Employé');
    const nouveau = posteId === null ? null : identifiant(posteId, 'Poste');
    return bd.transaction(async (transaction) => {
      const marqueur = await verrouillerSemaine(date, transaction);
      if (!marqueur.generatedAt) erreur(409, 'Générez la semaine avant de changer un poste.');
      const ligne = await work_day.findOne({
        where: { accountId: id, date }, transaction, lock: transaction.LOCK.UPDATE,
      });
      if (!ligne) erreur(404, 'Employé absent de cette journée.');
      if (nouveau !== null) {
        const poste = await Poste.findOne({
          where: { id: nouveau, archived: false }, transaction,
        });
        if (!poste) erreur(404, 'Poste introuvable ou archivé.');
      }
      if (Number(ligne.posteId) === Number(nouveau) && (ligne.posteId == null) === (nouveau == null)) {
        return ligne;
      }
      await ligne.update({ posteId: nouveau, needsRegeneration: true }, { transaction });
      return ligne;
    });
  }

  async function listerJoursActivite() {
    return JourneesActivite.findAll();
  }

  async function modifierJoursActivite({ accountId, jours }) {
    const id = identifiant(accountId, 'Employé');
    if (!jours || typeof jours !== 'object' || Array.isArray(jours) ||
        Object.keys(jours).sort().join(',') !== [...JOURS_ACTIVITE].sort().join(',') ||
        JOURS_ACTIVITE.some((j) => typeof jours[j] !== 'boolean')) {
      erreur(400, 'Les sept journées doivent être renseignées par des booléens.');
    }
    return bd.transaction(async (transaction) => {
      const compte = await Compte.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!compte) erreur(404, 'Compte introuvable.');
      if (compte.role !== 'personnel_de_terrain' || compte.IsArchived) {
        erreur(403, 'Les journées d’activité concernent les employés de terrain actifs.');
      }
      await JourneesActivite.upsert({ compteId: id, ...jours }, { transaction });
      return JourneesActivite.findByPk(id, { transaction });
    });
  }

  async function modifierProfil({ accountId, role, posteId }) {
    const id = identifiant(accountId, 'Employé');
    const roles = ['administrateur', 'coordonnateur', 'personnel_de_terrain'];
    const changeRole = role !== undefined;
    const changePoste = posteId !== undefined;
    if (!changeRole && !changePoste) erreur(400, 'Aucune modification fournie.');
    if (changeRole && !roles.includes(role)) erreur(400, 'Rôle invalide.');
    return bd.transaction(async (transaction) => {
      const compte = await Compte.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!compte) erreur(404, 'Compte introuvable.');
      const roleFinal = role ?? compte.role;
      const donnees = { role: roleFinal };
      if (roleFinal !== 'personnel_de_terrain') {
        donnees.posteId = null;
        await JourneesActivite.destroy({ where: { compteId: id }, transaction });
      } else {
        const posteFinal = changePoste ? (posteId === null ? null : identifiant(posteId, 'Poste')) : compte.posteId;
        if (posteFinal !== null) {
          const poste = await Poste.findOne({ where: { id: posteFinal, archived: false }, transaction });
          if (!poste) erreur(404, 'Poste introuvable ou archivé.');
        }
        donnees.posteId = posteFinal;
        await JourneesActivite.findOrCreate({ where: { compteId: id }, transaction });
      }
      await compte.update(donnees, { transaction });
      return { id: compte.id, role: roleFinal, posteId: donnees.posteId };
    });
  }

  return {
    // Utilisé par les autres opérations de work_day_task pour sérialiser
    // leurs écritures avec une réinitialisation hebdomadaire.
    verrouillerSemaine,
    listerSemaine, genererSemaine, reinitialiserSemaine, regenererJournee,
    listerEmployesAjoutables, ajouterEmployeJour, changerPosteJour,
    listerJoursActivite, modifierJoursActivite, modifierProfil,
  };
}
