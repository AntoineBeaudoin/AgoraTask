import express from "express";
import * as workDayController from "../controllers/workDayController.mjs";
import { isConnected } from "../Middleware/IsConnected.mjs";

const router = express.Router();

router.get("/mine", isConnected, workDayController.getMyDay);
router.post("/submit/:id", isConnected, workDayController.submitDay);
router.patch("/:id", isConnected, workDayController.saveDay);
// Images associées aux commentaires
router.post(
  "/images/:type/:id",
  isConnected,
  workDayController.recevoirImages,
  workDayController.ajouterImagesCommentaire,
);

router.get(
  "/images/:type/:id/:nom",
  isConnected,
  workDayController.lireImageCommentaire,
);

router.delete(
  "/images/:type/:id/:nom",
  isConnected,
  workDayController.supprimerImageCommentaire,
);

export default router;
