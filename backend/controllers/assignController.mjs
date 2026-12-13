import { creerAssignService } from "../services/assignService.mjs";
import { Op } from "sequelize";
import bd from "../models/bd.mjs";
import * as models from "../models/bd_index.mjs";
export function creerAssignController(service) {
  async function listerJournee(req, res, next) {
    try {
      const data = await service.listerJournee(req.query.date);
      return res.status(200).json({ data });
    } catch (error) {
      return next(error);
    }
  }

  async function listerChoix(req, res, next) {
    try {
      const data = await service.listerChoix(req.query.date);
      return res.status(200).json({ data });
    } catch (error) {
      return next(error);
    }
  }

  async function assignerAutomatiquement(req, res, next) {
    try {
      const data = await service.assignerAutomatiquement(req.body.date);
      return res
        .status(200)
        .json({ message: "Assignations automatiques régénérées.", data });
    } catch (error) {
      return next(error);
    }
  }

  async function assignerManuellement(req, res, next) {
    try {
      const data = await service.assignerManuellement(req.body);
      return res.status(201).json({ message: "Tâche assignée.", data });
    } catch (error) {
      return next(error);
    }
  }

  async function creerOccurrence(req, res, next) {
    try {
      const data = await service.creerOccurrence(req.body);
      return res.status(201).json({ message: "Horaire créé.", data });
    } catch (error) {
      return next(error);
    }
  }

  async function changerOccurrence(req, res, next) {
    try {
      const data = await service.changerOccurrence(
        req.params.workDayTaskId,
        req.body.occurrenceId,
      );
      return res.status(200).json({ message: "Horaire modifié.", data });
    } catch (error) {
      return next(error);
    }
  }

  async function supprimerAssignation(req, res, next) {
    try {
      const data = await service.supprimerAssignation(req.params.workDayTaskId);
      return res.status(200).json({ message: "Assignation supprimée.", data });
    } catch (error) {
      return next(error);
    }
  }

  async function repondre(promise, res, next, statut = 200, message = null) {
    try {
      const data = await promise();
      return res.status(statut).json(message ? { message, data } : { data });
    } catch (error) { return next(error); }
  }

  const listerSemaine = (req, res, next) =>
    repondre(() => service.listerSemaine(req.query.date), res, next);
  const genererSemaine = (req, res, next) =>
    repondre(() => service.genererSemaine(req.body.date), res, next, 201, 'Semaine générée.');
  const reinitialiserSemaine = (req, res, next) =>
    repondre(() => service.reinitialiserSemaine(req.body.date, req.body.confirmation), res, next, 200, 'Semaine réinitialisée.');
  const regenererJournee = (req, res, next) =>
    repondre(() => service.regenererJournee(req.body.date), res, next, 200, 'Journée régénérée.');
  const listerEmployesAjoutables = (req, res, next) =>
    repondre(() => service.listerEmployesAjoutables(req.query.date), res, next);
  const ajouterEmployeJour = (req, res, next) =>
    repondre(() => service.ajouterEmployeJour(req.body), res, next, 201, 'Employé ajouté à la journée.');
  const changerPosteJour = (req, res, next) =>
    repondre(() => service.changerPosteJour({
      date: req.body.date, accountId: req.params.accountId, posteId: req.body.posteId,
    }), res, next, 200, 'Poste de la journée modifié.');
  const listerJoursActivite = (req, res, next) =>
    repondre(() => service.listerJoursActivite(), res, next);
  const modifierJoursActivite = (req, res, next) =>
    repondre(() => service.modifierJoursActivite({
      accountId: req.params.accountId, jours: req.body.jours,
    }), res, next, 200, 'Journées d’activité enregistrées.');
  const modifierProfil = (req, res, next) =>
    repondre(() => service.modifierProfil({
      accountId: req.params.accountId, role: req.body.role, posteId: req.body.posteId,
    }), res, next, 200, 'Profil mis à jour.');

  return {
    listerSemaine,
    genererSemaine,
    reinitialiserSemaine,
    regenererJournee,
    listerEmployesAjoutables,
    ajouterEmployeJour,
    changerPosteJour,
    listerJoursActivite,
    modifierJoursActivite,
    modifierProfil,
    listerJournee,
    listerChoix,
    assignerAutomatiquement,
    assignerManuellement,
    creerOccurrence,
    changerOccurrence,
    supprimerAssignation,
  };
}
const service = creerAssignService({ models, bd, Op });
export const controller = creerAssignController(service);
