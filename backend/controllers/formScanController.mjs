import {
  Task,
  occurrence_de_tache,
  sous_tache,
  work_day,
  work_day_task,
  work_day_sub_task,
  printed_form,
  form_scan,
  form_scan_page,
  form_scan_result,
} from "../models/bd_index.mjs";
import { todayString, validerDate } from "../utils/dateHelpers.mjs";
import {
  TEMPLATE_VERSION,
  generateFormCode,
  signQrPayload,
  generatePrintableFormPdf,
} from "../services/formPdfService.mjs";
import {
  processSingleScanPage,
  finalizeScanStatus,
  confirmScanResults,
} from "../services/scanOrchestrationService.mjs";
import { storeScanImage } from "../services/scanStorageService.mjs";
import { isAzureOcrConfigured } from "../services/azureOcrService.mjs";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function isPrivilegedRole(role) {
  return role === "administrateur" || role === "coordonnateur";
}

function canAccessAccount(reqUser, ownerAccountId) {
  return isPrivilegedRole(reqUser.role) || Number(reqUser.id) === Number(ownerAccountId);
}

function formatWorkDayForPdf(dayInstance) {
  const data = dayInstance.toJSON();
  const activeTasks = (data.tasks || []).filter(
    (t) => t.task && !t.task.archived,
  );
  activeTasks.sort((a, b) =>
    (a.occurrence?.heureDebut ?? "").localeCompare(b.occurrence?.heureDebut ?? ""),
  );

  return {
    workDayId: data.id,
    tasks: activeTasks.map((wt) => {
      const subTasks = [...(wt.subTasks || [])].sort((a, b) => a.id - b.id);
      return {
        id: wt.task.id,
        tacheAFaireId: wt.id,
        occurrenceId: wt.occurrenceId,
        title: wt.task.title,
        room: wt.task.room,
        heureDebut: wt.occurrence?.heureDebut ?? "",
        heureFin: wt.occurrence?.heureFin ?? "",
        sousTaches: subTasks.map((s) => ({
          id: s.subTaskId,
          workDaySubTaskId: s.id,
          titre: s.subTask?.titre ?? "Sous-tâche",
        })),
      };
    }),
  };
}

/**
 * Generates a printable multi-page PDF with QR codes and persists its template coordinates.
 */
export async function printWorkDayFormPdf(req, res, next) {
  try {
    const date = req.query.date ?? todayString();
    if (!validerDate(date, next)) return;

    const targetAccountId =
      isPrivilegedRole(req.user.role) && req.query.accountId
        ? Number(req.query.accountId)
        : req.user.id;

    const day = await work_day.findOne({
      where: { accountId: targetAccountId, date },
      include: [
        {
          model: work_day_task,
          as: "tasks",
          include: [
            { model: Task, as: "task" },
            { model: occurrence_de_tache, as: "occurrence" },
            {
              model: work_day_sub_task,
              as: "subTasks",
              include: [{ model: sous_tache, as: "subTask" }],
            },
          ],
        },
      ],
    });

    if (!day) {
      return res.status(404).json({
        status: 404,
        message: "Aucune journée de travail trouvée pour cette date.",
      });
    }

    const workDayData = formatWorkDayForPdf(day);
    const formCode = generateFormCode(date, day.id);
    const employeeName = `${req.user.prenom || ""} ${req.user.nom || ""}`.trim() || req.user.courriel;

    const { pdfBuffer, layoutSnapshot } = await generatePrintableFormPdf({
      formCode,
      date,
      employeeName,
      workDayData,
    });

    await printed_form.create({
      formCode,
      workDayId: day.id,
      accountId: targetAccountId,
      date,
      templateVersion: TEMPLATE_VERSION,
      pageCount: layoutSnapshot.pageCount,
      pageWidth: layoutSnapshot.pageWidth,
      pageHeight: layoutSnapshot.pageHeight,
      layoutSnapshot,
      signature: signQrPayload({
        formId: formCode,
        pageNumber: 1,
        templateVersion: TEMPLATE_VERSION,
      }),
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${formCode}.pdf"`);
    res.setHeader("X-Form-Code", formCode);
    res.setHeader("Access-Control-Expose-Headers", "X-Form-Code");
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

/**
 * Returns the machine-readable template layout for a printed form.
 */
export async function getFormTemplate(req, res, next) {
  try {
    const form = await printed_form.findOne({
      where: { formCode: req.params.formCode },
    });

    if (!form) {
      return res.status(404).json({
        status: 404,
        message: "Formulaire introuvable.",
      });
    }

    if (!canAccessAccount(req.user, form.accountId)) {
      return res.status(403).json({
        status: 403,
        message: "Accès refusé à ce formulaire.",
      });
    }

    return res.status(200).json({
      status: 200,
      data: {
        formCode: form.formCode,
        workDayId: form.workDayId,
        date: form.date,
        templateVersion: form.templateVersion,
        pageCount: form.pageCount,
        layoutSnapshot: form.layoutSnapshot,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Creates a scanning session, uploads page images, and processes them via OpenCV + Azure OCR.
 */
export async function createScanSession(req, res, next) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res.status(400).json({
        status: 400,
        message: "Veuillez téléverser au moins une image du formulaire.",
      });
    }

    for (const file of files) {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        return res.status(400).json({
          status: 400,
          message: `Format de fichier non supporté (${file.mimetype}). Utilisez JPEG, PNG ou WebP.`,
        });
      }
    }

    const scan = await form_scan.create({
      accountId: req.user.id,
      status: "processing",
    });

    const pageEntries = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const originalUrl = await storeScanImage(
        file.buffer,
        `scans/${scan.id}/original-${i + 1}`,
        file.mimetype,
      );
      const pageRecord = await form_scan_page.create({
        formScanId: scan.id,
        uploadOrder: i + 1,
        status: "uploaded",
        originalImageUrl: originalUrl,
        imageMimeType: file.mimetype,
        imageSizeBytes: file.size,
      });
      pageEntries.push({ pageRecord, buffer: file.buffer });
    }

    const runProcessing = async () => {
      for (const entry of pageEntries) {
        await processSingleScanPage({
          scan,
          pageRecord: entry.pageRecord,
          imageBuffer: entry.buffer,
          user: req.user,
        });
      }
      return finalizeScanStatus(scan);
    };

    const isAsyncMode = req.query.async === "true" || req.body?.async === "true";
    if (isAsyncMode) {
      runProcessing().catch((err) => {
        scan.update({ status: "failed", errorMessage: err.message }).catch(() => { });
      });
      return res.status(202).json({
        status: 202,
        message: "Numérisation reçue, traitement en cours.",
        data: {
          scanId: scan.id,
          status: "processing",
          pageCount: pageEntries.length,
        },
      });
    }

    const { scan: updatedScan, pages } = await runProcessing();
    return res.status(201).json({
      status: 201,
      message: "Numérisation traitée.",
      data: {
        scanId: updatedScan.id,
        status: updatedScan.status,
        workDayId: updatedScan.workDayId,
        expectedPageCount: updatedScan.expectedPageCount,
        missingPages: updatedScan.missingPages,
        errorMessage: updatedScan.errorMessage,
        pages,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function findAuthorizedScan(scanId, user, res) {
  const id = Number(scanId);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ status: 400, message: "Identifiant de numérisation invalide." });
    return null;
  }

  const scan = await form_scan.findByPk(id);
  if (!scan) {
    res.status(404).json({ status: 404, message: "Session de numérisation introuvable." });
    return null;
  }

  if (!canAccessAccount(user, scan.accountId)) {
    res.status(403).json({ status: 403, message: "Accès refusé à cette session." });
    return null;
  }

  return scan;
}

/**
 * Adds additional page images to an existing unconfirmed scanning session.
 */
export async function addScanPages(req, res, next) {
  try {
    const scan = await findAuthorizedScan(req.params.scanId, req.user, res);
    if (!scan) return;

    if (scan.status === "completed" || scan.status === "cancelled") {
      return res.status(409).json({
        status: 409,
        message: "Cette session ne peut plus recevoir de nouvelles pages.",
      });
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res.status(400).json({
        status: 400,
        message: "Veuillez téléverser au moins une image supplémentaire.",
      });
    }

    for (const file of files) {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        return res.status(400).json({
          status: 400,
          message: `Format de fichier non supporté (${file.mimetype}). Utilisez JPEG, PNG ou WebP.`,
        });
      }
    }

    const existingCount = await form_scan_page.count({
      where: { formScanId: scan.id },
    });

    await scan.update({ status: "processing" });

    const pageEntries = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const uploadOrder = existingCount + i + 1;
      const originalUrl = await storeScanImage(
        file.buffer,
        `scans/${scan.id}/original-${uploadOrder}`,
        file.mimetype,
      );
      const pageRecord = await form_scan_page.create({
        formScanId: scan.id,
        uploadOrder,
        status: "uploaded",
        originalImageUrl: originalUrl,
        imageMimeType: file.mimetype,
        imageSizeBytes: file.size,
      });
      pageEntries.push({ pageRecord, buffer: file.buffer });
    }

    for (const entry of pageEntries) {
      await processSingleScanPage({
        scan,
        pageRecord: entry.pageRecord,
        imageBuffer: entry.buffer,
        user: req.user,
      });
    }

    const { scan: updatedScan, pages } = await finalizeScanStatus(scan);
    return res.status(200).json({
      status: 200,
      message: "Pages supplémentaires traitées.",
      data: {
        scanId: updatedScan.id,
        status: updatedScan.status,
        workDayId: updatedScan.workDayId,
        expectedPageCount: updatedScan.expectedPageCount,
        missingPages: updatedScan.missingPages,
        errorMessage: updatedScan.errorMessage,
        pages,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Retrieves scanning session status and page statuses.
 */
export async function getScanStatus(req, res, next) {
  try {
    const scan = await findAuthorizedScan(req.params.scanId, req.user, res);
    if (!scan) return;

    const pages = await form_scan_page.findAll({
      where: { formScanId: scan.id },
      order: [["pageNumber", "ASC"], ["uploadOrder", "ASC"]],
    });

    return res.status(200).json({
      status: 200,
      data: {
        scanId: scan.id,
        status: scan.status,
        workDayId: scan.workDayId,
        expectedPageCount: scan.expectedPageCount,
        missingPages: scan.missingPages,
        errorMessage: scan.errorMessage,
        confirmedAt: scan.confirmedAt,
        pages,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Retrieves recognized checkbox and handwritten comment results grouped by page.
 */
export async function getScanResults(req, res, next) {
  try {
    const scan = await findAuthorizedScan(req.params.scanId, req.user, res);
    if (!scan) return;

    const pages = await form_scan_page.findAll({
      where: { formScanId: scan.id },
      order: [["pageNumber", "ASC"], ["uploadOrder", "ASC"]],
    });

    const results = await form_scan_result.findAll({
      where: { formScanId: scan.id },
      order: [["pageNumber", "ASC"], ["id", "ASC"]],
    });

    return res.status(200).json({
      status: 200,
      data: {
        scanId: scan.id,
        status: scan.status,
        workDayId: scan.workDayId,
        expectedPageCount: scan.expectedPageCount,
        missingPages: scan.missingPages,
        ocrEnabled: isAzureOcrConfigured(),
        pages,
        results,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Updates manually corrected checkbox or comment results before confirmation.
 */
export async function updateScanResults(req, res, next) {
  try {
    const scan = await findAuthorizedScan(req.params.scanId, req.user, res);
    if (!scan) return;

    if (scan.status === "completed" || scan.status === "cancelled") {
      return res.status(409).json({
        status: 409,
        message: "Cette session ne peut plus être modifiée.",
      });
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({
        status: 400,
        message: "Aucune correction fournie.",
      });
    }

    const updated = [];
    for (const item of items) {
      const record = await form_scan_result.findOne({
        where: { id: item.id, formScanId: scan.id },
      });
      if (!record) continue;

      const patch = { isModifiedByUser: true };
      if (record.elementType === "checkbox" && typeof item.correctedChecked === "boolean") {
        patch.correctedChecked = item.correctedChecked;
        patch.needsReview = false;
      }
      if (record.elementType === "comment" && item.correctedComment !== undefined) {
        const clean =
          typeof item.correctedComment === "string"
            ? item.correctedComment.trim().slice(0, 1000)
            : "";
        patch.correctedComment = clean || null;
        patch.needsReview = false;
      }

      await record.update(patch);
      updated.push(record);
    }

    return res.status(200).json({
      status: 200,
      message: "Corrections enregistrées.",
      data: { updatedCount: updated.length, results: updated },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Confirms validated scan results and applies them to PostgreSQL inside a transaction.
 */
export async function confirmScan(req, res, next) {
  try {
    const { scan, updatedEntities } = await confirmScanResults({
      scanId: Number(req.params.scanId),
      user: req.user,
    });

    return res.status(200).json({
      status: 200,
      message: "Résultats confirmés et appliqués à la journée de travail.",
      data: {
        scanId: scan.id,
        status: scan.status,
        workDayId: scan.workDayId,
        updatedEntities,
        confirmedAt: scan.confirmedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Cancels an unconfirmed scanning session without modifying task data.
 */
export async function cancelScan(req, res, next) {
  try {
    const scan = await findAuthorizedScan(req.params.scanId, req.user, res);
    if (!scan) return;

    if (scan.status === "completed") {
      return res.status(409).json({
        status: 409,
        message: "Impossible d'annuler une numérisation déjà confirmée.",
      });
    }

    await scan.update({ status: "cancelled" });
    return res.status(200).json({
      status: 200,
      message: "Session de numérisation annulée.",
      data: { scanId: scan.id, status: scan.status },
    });
  } catch (err) {
    next(err);
  }
}
