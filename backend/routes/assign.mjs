import express from "express";
import { isConnected } from "../Middleware/IsConnected.mjs";
import { isAdmin } from "../Middleware/IsAdmin.mjs";

import { controller } from "../controllers/assignController.mjs";

const router = express.Router();

router.use(isConnected);

router.get("/week", controller.listerSemaine);
router.post("/week/generate", controller.genererSemaine);
router.post("/week/reset", controller.reinitialiserSemaine);
router.post("/day/regenerate", controller.regenererJournee);
router.get("/employees/available", controller.listerEmployesAjoutables);
router.post("/employees/day", controller.ajouterEmployeJour);
router.patch("/employees/:accountId/day/poste", controller.changerPosteJour);
router.get("/employees/activity", isAdmin, controller.listerJoursActivite);
router.put(
  "/employees/:accountId/activity",
  isAdmin,
  controller.modifierJoursActivite,
);
router.patch(
  "/employees/:accountId/profile",
  isAdmin,
  controller.modifierProfil,
);

router.get("/", controller.listerJournee);
router.get("/options", controller.listerChoix);
router.post("/automatic", controller.assignerAutomatiquement);
router.post("/manual", controller.assignerManuellement);
router.post("/occurrences", controller.creerOccurrence);
router.patch("/tasks/:workDayTaskId/occurrence", controller.changerOccurrence);
router.delete("/tasks/:workDayTaskId", controller.supprimerAssignation);

export default router;
