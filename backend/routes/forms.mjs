import express from "express";
import multer from "multer";
import * as formScanController from "../controllers/formScanController.mjs";
import { isConnected } from "../Middleware/IsConnected.mjs";

const router = express.Router();

const scanUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 15,
    fileSize: 10 * 1024 * 1024, // 10 MB per page image
  },
});

router.get("/print", isConnected, formScanController.printWorkDayFormPdf);
router.get("/:formCode/template", isConnected, formScanController.getFormTemplate);
router.post("/scan", isConnected, scanUpload.array("pages", 15), formScanController.createScanSession );
router.post("/scan/:scanId/pages", isConnected, scanUpload.array("pages", 15), formScanController.addScanPages );
router.get("/scan/:scanId", isConnected, formScanController.getScanStatus);
router.get("/scan/:scanId/results", isConnected, formScanController.getScanResults);
router.patch("/scan/:scanId/results", isConnected, formScanController.updateScanResults);
router.post("/scan/:scanId/confirm", isConnected, formScanController.confirmScan);
router.post("/scan/:scanId/cancel", isConnected, formScanController.cancelScan);

export default router;
