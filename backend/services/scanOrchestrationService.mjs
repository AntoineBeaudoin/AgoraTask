import bd from "../models/bd.mjs";
import { printed_form, form_scan, form_scan_page, form_scan_result, work_day, work_day_task, work_day_sub_task } from "../models/bd_index.mjs";
import { verifyQrSignature } from "./formPdfService.mjs";
import { decodeQrFromImage, preprocessDocumentImage, extractNormalizedRegion } from "./opencvPreprocessingService.mjs";
import { recognizePageCheckboxes, hasCommentInk } from "./checkboxRecognitionService.mjs";
import { extractHandwrittenComment, isAzureOcrConfigured } from "./azureOcrService.mjs";
import { storeScanImage } from "./scanStorageService.mjs";

function isPrivilegedRole(role) {
  return role === "administrateur" || role === "coordonnateur";
}

function parseQrData(rawText) {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Traite une page unique chargée en mémoire via le décodage de codes QR, 
 * l’alignement par OpenCV, la reconnait les cases à cocher par OpenCV et 
 * traite la reconnaissance optique de caractères (OCR) manuscrits via Azure Document Intelligence.
 */
export async function processSingleScanPage({
  scan,
  pageRecord,
  imageBuffer,
  user,
  ocrExtractor = extractHandwrittenComment,
  ocrEnabled = isAzureOcrConfigured(),
}) {
  await pageRecord.update({ status: "processing", errorMessage: null });

  try {
    const qrDecoded = await decodeQrFromImage(imageBuffer);
    if (!qrDecoded) {
      throw new Error("Code QR introuvable ou illisible sur la page.");
    }

    const qrPayload = parseQrData(qrDecoded.rawText);
    if (!qrPayload || !verifyQrSignature(qrPayload)) {
      throw new Error("Code QR invalide ou signature corrompue.");
    }

    const printedForm = await printed_form.findOne({
      where: { formCode: qrPayload.formId },
    });

    if (!printedForm) {
      throw new Error("Formulaire imprimé introuvable dans la base de données.");
    }

    if (
      !isPrivilegedRole(user.role) &&
      Number(printedForm.accountId) !== Number(user.id)
    ) {
      throw new Error("Accès refusé : ce formulaire appartient à un autre employé.");
    }

    if (Number(printedForm.templateVersion) !== Number(qrPayload.templateVersion)) {
      throw new Error("Version de modèle incompatible.");
    }

    if (
      qrPayload.pageNumber < 1 ||
      qrPayload.pageNumber > printedForm.pageCount
    ) {
      throw new Error("Numéro de page invalide pour ce formulaire.");
    }

    if (
      scan.printedFormId &&
      Number(scan.printedFormId) !== Number(printedForm.id)
    ) {
      throw new Error("Cette page appartient à un autre formulaire.");
    }

    // Identifie le printedForm & workDay
    if (!scan.printedFormId) {
      await scan.update({
        printedFormId: printedForm.id,
        workDayId: printedForm.workDayId,
        expectedPageCount: printedForm.pageCount,
      });
    }

    // Valide qu'il n'y a pas de pageNumber dupliqué pour le scan
    const existingDuplicate = await form_scan_page.findOne({
      where: {
        formScanId: scan.id,
        pageNumber: qrPayload.pageNumber,
        status: "processed",
      },
    });
    if (existingDuplicate && existingDuplicate.id !== pageRecord.id) {
      await pageRecord.update({
        printedFormId: printedForm.id,
        pageNumber: qrPayload.pageNumber,
        templateVersion: qrPayload.templateVersion,
        qrPayload,
        status: "duplicate",
        errorMessage: `La page ${qrPayload.pageNumber} a déjà été numérisée dans cette session.`,
      });
      return pageRecord;
    }

    const preprocessed = await preprocessDocumentImage(
      imageBuffer,
      qrDecoded.rotationAngle,
    );

    const processedImageUrl = await storeScanImage(
      preprocessed.alignedBuffer,
      `scans/${scan.id}/page-${qrPayload.pageNumber}-aligned.png`,
      "image/png",
    );

    const pageLayout = (printedForm.layoutSnapshot?.pages || []).find(
      (p) => Number(p.pageNumber) === Number(qrPayload.pageNumber),
    );
    if (!pageLayout) {
      throw new Error("Coordonnées du modèle introuvables pour cette page.");
    }

    await form_scan_result.destroy({ where: { formScanPageId: pageRecord.id } });

    // 1. Reconnaissance OpenCV des checkbox
    const checkboxMatches = await recognizePageCheckboxes(
      preprocessed.alignedBuffer,
      pageLayout.elements,
      preprocessed.width,
      preprocessed.height,
    );

    for (const cb of checkboxMatches) {
      let croppedImageUrl = null;
      if (cb.needsReview) {
        croppedImageUrl = await storeScanImage(
          cb.croppedBuffer,
          `scans/${scan.id}/cb-${cb.element.entityType}-${cb.element.entityId}.png`,
          "image/png",
        );
      }
      await form_scan_result.create({
        formScanId: scan.id,
        formScanPageId: pageRecord.id,
        pageNumber: qrPayload.pageNumber,
        entityType: cb.element.entityType,
        entityId: cb.element.entityId,
        taskId: cb.element.taskId ?? null,
        occurrenceId: cb.element.occurrenceId ?? null,
        subTaskId: cb.element.subTaskId ?? null,
        elementType: "checkbox",
        label: cb.element.label ?? null,
        recognizedChecked: cb.recognizedChecked,
        checkboxStatus: cb.checkboxStatus,
        confidence: cb.confidence,
        needsReview: cb.needsReview,
        croppedImageUrl,
        boundingBox: {
          x: cb.element.x,
          y: cb.element.y,
          width: cb.element.width,
          height: cb.element.height,
        },
      });
    }

    // 2. Détection manuscrite Azure AI Document Intelligence (uniquement si configuré)
    if (ocrEnabled) {
      const checkboxByEntity = new Map(
        checkboxMatches.map((cb) => [
          `${cb.element.entityType}:${cb.element.entityId}`,
          cb,
        ]),
      );
      const commentElements = pageLayout.elements.filter(
        (el) => el.elementType === "comment",
      );
      for (const el of commentElements) {
        const commentBuffer = await extractNormalizedRegion(
          preprocessed.alignedBuffer,
          el,
          0.06,
          preprocessed.width,
          preprocessed.height,
        );

        const boxHasInk = await hasCommentInk(commentBuffer);
        const relatedCheckbox = checkboxByEntity.get(`${el.entityType}:${el.entityId}`);
        const isParentChecked = relatedCheckbox?.recognizedChecked === true;

        let ocr;
        if (!boxHasInk) {
          ocr = {
            comment: null,
            confidence: 1,
            ocrStatus: "empty",
            needsReview: false,
            error: null,
          };
        } else {
          ocr = await ocrExtractor(commentBuffer);
          if (isParentChecked && !ocr.comment && ocr.ocrStatus === "failed") {
            ocr = {
              comment: null,
              confidence: null,
              ocrStatus: "empty",
              needsReview: false,
              error: null,
            };
          }
        }

        let croppedImageUrl = null;
        if (ocr.needsReview) {
          croppedImageUrl = await storeScanImage(
            commentBuffer,
            `scans/${scan.id}/comment-${el.entityType}-${el.entityId}.png`,
            "image/png",
          );
        }

        await form_scan_result.create({
          formScanId: scan.id,
          formScanPageId: pageRecord.id,
          pageNumber: qrPayload.pageNumber,
          entityType: el.entityType,
          entityId: el.entityId,
          taskId: el.taskId ?? null,
          occurrenceId: el.occurrenceId ?? null,
          subTaskId: el.subTaskId ?? null,
          elementType: "comment",
          label: el.label ?? null,
          recognizedComment: ocr.comment,
          ocrStatus: ocr.ocrStatus,
          confidence: ocr.confidence,
          needsReview: ocr.needsReview,
          croppedImageUrl,
          boundingBox: {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
          },
        });
      }
    }

    await pageRecord.update({
      printedFormId: printedForm.id,
      pageNumber: qrPayload.pageNumber,
      templateVersion: qrPayload.templateVersion,
      qrPayload,
      processedImageUrl,
      qualityMetrics: preprocessed.qualityMetrics,
      status: "processed",
      errorMessage: null,
    });

    return pageRecord;
  } catch (err) {
    await pageRecord.update({
      status: "failed",
      errorMessage: err.message || "Erreur lors du traitement de la page.",
    });
    return pageRecord;
  }
}

/**
 * Recalcule l’état de la numérisation et les pages manquantes 
 * pour l’ensemble des pages d’une session de numérisation.
 */
export async function finalizeScanStatus(scan) {
  await scan.reload();
  const pages = await form_scan_page.findAll({
    where: { formScanId: scan.id },
    order: [["pageNumber", "ASC"], ["uploadOrder", "ASC"]],
  });

  const processedPages = new Set(
    pages.filter((p) => p.status === "processed").map((p) => Number(p.pageNumber)),
  );
  const expected = scan.expectedPageCount || 0;
  const missingPages = [];
  for (let p = 1; p <= expected; p++) {
    if (!processedPages.has(p)) missingPages.push(p);
  }

  const hasProcessed = processedPages.size > 0;
  const nextStatus = hasProcessed ? "review_required" : "failed";
  const firstError = pages.find((p) => p.status === "failed")?.errorMessage || null;

  await scan.update({
    status: nextStatus,
    missingPages,
    errorMessage: hasProcessed ? null : firstError,
  });

  return { scan, pages };
}

/**
 * Confirme les résultats d’analyse validés au sein d’une transaction PostgreSQL 
 * et met à jour les enregistrements existants dans work_day_task, work_day_sub_task et work_day.
 */
export async function confirmScanResults({ scanId, user }) {
  return bd.transaction(async (t) => {
    const scan = await form_scan.findByPk(scanId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!scan) {
      const err = new Error("Session de numérisation introuvable.");
      err.statusCode = 404;
      throw err;
    }

    if (!isPrivilegedRole(user.role) && Number(scan.accountId) !== Number(user.id)) {
      const err = new Error("Accès refusé à cette session de numérisation.");
      err.statusCode = 403;
      throw err;
    }

    if (scan.status === "completed") {
      const err = new Error("Cette numérisation a déjà été confirmée.");
      err.statusCode = 409;
      throw err;
    }

    if (scan.status === "cancelled") {
      const err = new Error("Cette numérisation a été annulée.");
      err.statusCode = 409;
      throw err;
    }

    if (!scan.workDayId) {
      const err = new Error("Aucune journée de travail associée à cette numérisation.");
      err.statusCode = 400;
      throw err;
    }

    const workDay = await work_day.findByPk(scan.workDayId, { transaction: t });
    if (!workDay) {
      const err = new Error("Journée de travail introuvable.");
      err.statusCode = 404;
      throw err;
    }

    if (workDay.isSubmitted) {
      const err = new Error("La journée de travail a déjà été soumise.");
      err.statusCode = 409;
      throw err;
    }

    const results = await form_scan_result.findAll({
      where: { formScanId: scan.id },
      transaction: t,
    });

    const now = new Date();
    let updatedEntities = 0;

    for (const resItem of results) {
      if (resItem.elementType === "checkbox") {
        const finalChecked = resItem.isModifiedByUser
          ? resItem.correctedChecked
          : resItem.recognizedChecked;

        if (typeof finalChecked !== "boolean") continue;

        if (resItem.entityType === "work_day_task") {
          const wdt = await work_day_task.findOne({
            where: { id: resItem.entityId, workDayId: workDay.id },
            transaction: t,
          });
          if (wdt) {
            await wdt.update({ isCompleted: finalChecked }, { transaction: t });
            await resItem.update({ appliedAt: now }, { transaction: t });
            updatedEntities++;
          }
        } else if (resItem.entityType === "work_day_sub_task") {
          const wdst = await work_day_sub_task.findOne({
            where: { id: resItem.entityId },
            include: [
              {
                model: work_day_task,
                as: "workDayTask",
                where: { workDayId: workDay.id },
                attributes: [],
              },
            ],
            transaction: t,
          });
          if (wdst) {
            await wdst.update({ isCompleted: finalChecked }, { transaction: t });
            await resItem.update({ appliedAt: now }, { transaction: t });
            updatedEntities++;
          }
        }
      } else if (resItem.elementType === "comment") {
        const rawComment = resItem.isModifiedByUser
          ? resItem.correctedComment
          : resItem.recognizedComment;
        const cleanText =
          typeof rawComment === "string" ? rawComment.trim().slice(0, 1000) : "";

        if (!cleanText) continue;

        if (resItem.entityType === "work_day_task") {
          const wdt = await work_day_task.findOne({
            where: { id: resItem.entityId, workDayId: workDay.id },
            transaction: t,
          });
          if (wdt) {
            await wdt.update({ comment: cleanText }, { transaction: t });
            await resItem.update({ appliedAt: now }, { transaction: t });
            updatedEntities++;
          }
        } else if (resItem.entityType === "work_day_sub_task") {
          const wdst = await work_day_sub_task.findOne({
            where: { id: resItem.entityId },
            include: [
              {
                model: work_day_task,
                as: "workDayTask",
                where: { workDayId: workDay.id },
                attributes: [],
              },
            ],
            transaction: t,
          });
          if (wdst) {
            await wdst.update({ comment: cleanText }, { transaction: t });
            await resItem.update({ appliedAt: now }, { transaction: t });
            updatedEntities++;
          }
        } else if (resItem.entityType === "work_day") {
          if (Number(resItem.entityId) === Number(workDay.id)) {
            await workDay.update({ comment: cleanText }, { transaction: t });
            await resItem.update({ appliedAt: now }, { transaction: t });
            updatedEntities++;
          }
        }
      }
    }

    await scan.update(
      {
        status: "completed",
        confirmedAt: now,
        confirmedById: user.id,
      },
      { transaction: t },
    );

    return { scan, updatedEntities };
  });
}
