import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export const TEMPLATE_VERSION = 1;
export const PAGE_WIDTH = 612; // US Letter width pour les points PDF
export const PAGE_HEIGHT = 792; // US Letter height pour les points PDF
export const PAGE_MARGIN = 36;
export const FIDUCIAL_SIZE = 12;
export const HEADER_HEIGHT = 82;
export const FOOTER_HEIGHT = 28;
export const CONTENT_TOP = PAGE_MARGIN + HEADER_HEIGHT;
export const CONTENT_BOTTOM = PAGE_HEIGHT - PAGE_MARGIN - FOOTER_HEIGHT;
export const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
export const QR_SIZE = 64;

function getQrSecret() {
  return process.env.FORM_QR_SECRET || process.env.JWT_SECRET || "agoratask-qr-dev-secret";
}

/**
 * Génère un code unique lisable par l'humain pour une journée de travail.
 */
export function generateFormCode(date, workDayId) {
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `FORM-${date}-${workDayId}-${randomSuffix}`;
}

/**
 * Calcule une signature HMAC-SHA256 pour la détection de toute altération des données du code QR.
 */
export function signQrPayload({ formId, pageNumber, templateVersion }) {
  const data = `${formId}:${pageNumber}:${templateVersion}`;
  return crypto
    .createHmac("sha256", getQrSecret())
    .update(data)
    .digest("hex")
    .slice(0, 16);
}

/**
 * Vérifie la signature HMAC d’une charge utile QR décodée.
 */
export function verifyQrSignature(payload) {
  if (!payload || typeof payload !== "object") return false;
  const { formId, pageNumber, templateVersion, sig } = payload;
  if (!formId || !Number.isInteger(pageNumber) || !Number.isInteger(templateVersion) || !sig) {
    return false;
  }
  const expected = signQrPayload({ formId, pageNumber, templateVersion });
  const a = Buffer.from(String(sig));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normRect(x, y, width, height) {
  return {
    x: Number((x / PAGE_WIDTH).toFixed(6)),
    y: Number((y / PAGE_HEIGHT).toFixed(6)),
    width: Number((width / PAGE_WIDTH).toFixed(6)),
    height: Number((height / PAGE_HEIGHT).toFixed(6)),
  };
}

function getFiducialMarkers() {
  const rightX = PAGE_WIDTH - PAGE_MARGIN - FIDUCIAL_SIZE;
  const bottomY = PAGE_HEIGHT - PAGE_MARGIN - FIDUCIAL_SIZE;
  return [
    { corner: "topLeft", ...normRect(PAGE_MARGIN, PAGE_MARGIN, FIDUCIAL_SIZE, FIDUCIAL_SIZE) },
    { corner: "topRight", ...normRect(rightX, PAGE_MARGIN, FIDUCIAL_SIZE, FIDUCIAL_SIZE) },
    { corner: "bottomLeft", ...normRect(PAGE_MARGIN, bottomY, FIDUCIAL_SIZE, FIDUCIAL_SIZE) },
    { corner: "bottomRight", ...normRect(rightX, bottomY, FIDUCIAL_SIZE, FIDUCIAL_SIZE) },
  ];
}

function createEmptyPage(pageNumber) {
  return {
    pageNumber,
    templateVersion: TEMPLATE_VERSION,
    fiducials: getFiducialMarkers(),
    elements: [],
    blocks: [],
  };
}

/**
 * Élabore un plan de mise en page multipage déterministe avec des coordonnées normalisées [0..1].
 */
export function buildFormLayoutPlan(workDayData) {
  const tasks = Array.isArray(workDayData?.tasks) ? workDayData.tasks : [];
  const pages = [createEmptyPage(1)];
  let currentPage = pages[0];
  let cursorY = CONTENT_TOP;

  const ensureSpace = (neededHeight) => {
    if (cursorY + neededHeight > CONTENT_BOTTOM) {
      currentPage = createEmptyPage(pages.length + 1);
      pages.push(currentPage);
      cursorY = CONTENT_TOP;
    }
  };

  for (const task of tasks) {
    const taskBlockHeight = 82;
    ensureSpace(taskBlockHeight);

    const cbX = PAGE_MARGIN + 8;
    const cbY = cursorY + 8;
    const cbSize = 14;
    const commentX = PAGE_MARGIN + 28;
    const commentY = cursorY + 34;
    const commentW = CONTENT_WIDTH - 36;
    const commentH = 38;

    currentPage.blocks.push({
      kind: "task",
      y: cursorY,
      height: taskBlockHeight,
      title: task.title || "Tâche",
      heureDebut: task.heureDebut || "",
      heureFin: task.heureFin || "",
      room: task.room || "",
      checkbox: { x: cbX, y: cbY, size: cbSize },
      commentBox: { x: commentX, y: commentY, width: commentW, height: commentH },
    });

    currentPage.elements.push(
      {
        entityType: "work_day_task",
        entityId: task.tacheAFaireId,
        taskId: task.id,
        occurrenceId: task.occurrenceId ?? null,
        subTaskId: null,
        elementType: "checkbox",
        label: task.title || "Tâche",
        ...normRect(cbX, cbY, cbSize, cbSize),
      },
      {
        entityType: "work_day_task",
        entityId: task.tacheAFaireId,
        taskId: task.id,
        occurrenceId: task.occurrenceId ?? null,
        subTaskId: null,
        elementType: "comment",
        label: `Commentaire – ${task.title || "Tâche"}`,
        ...normRect(commentX, commentY, commentW, commentH),
      },
    );

    cursorY += taskBlockHeight + 6;

    for (const sub of task.sousTaches || []) {
      const subHeight = 68;
      ensureSpace(subHeight);

      const subCbX = PAGE_MARGIN + 28;
      const subCbY = cursorY + 6;
      const subCommentX = PAGE_MARGIN + 48;
      const subCommentY = cursorY + 26;
      const subCommentW = CONTENT_WIDTH - 56;
      const subCommentH = 34;

      currentPage.blocks.push({
        kind: "subtask",
        y: cursorY,
        height: subHeight,
        title: sub.titre || "Sous-tâche",
        checkbox: { x: subCbX, y: subCbY, size: cbSize },
        commentBox: { x: subCommentX, y: subCommentY, width: subCommentW, height: subCommentH },
      });

      currentPage.elements.push(
        {
          entityType: "work_day_sub_task",
          entityId: sub.workDaySubTaskId,
          taskId: task.id,
          occurrenceId: task.occurrenceId ?? null,
          subTaskId: sub.id,
          elementType: "checkbox",
          label: `${task.title || "Tâche"} > ${sub.titre || "Sous-tâche"}`,
          ...normRect(subCbX, subCbY, cbSize, cbSize),
        },
        {
          entityType: "work_day_sub_task",
          entityId: sub.workDaySubTaskId,
          taskId: task.id,
          occurrenceId: task.occurrenceId ?? null,
          subTaskId: sub.id,
          elementType: "comment",
          label: `Commentaire – ${sub.titre || "Sous-tâche"}`,
          ...normRect(subCommentX, subCommentY, subCommentW, subCommentH),
        },
      );

      cursorY += subHeight + 4;
    }
  }

  const dailyHeight = 76;
  ensureSpace(dailyHeight);
  const dailyBoxX = PAGE_MARGIN + 8;
  const dailyBoxY = cursorY + 20;
  const dailyBoxW = CONTENT_WIDTH - 16;
  const dailyBoxH = 48;

  currentPage.blocks.push({
    kind: "daily_comment",
    y: cursorY,
    height: dailyHeight,
    title: "Commentaire général de la journée",
    commentBox: { x: dailyBoxX, y: dailyBoxY, width: dailyBoxW, height: dailyBoxH },
  });

  currentPage.elements.push({
    entityType: "work_day",
    entityId: workDayData.workDayId,
    taskId: null,
    occurrenceId: null,
    subTaskId: null,
    elementType: "comment",
    label: "Commentaire de la journée",
    ...normRect(dailyBoxX, dailyBoxY, dailyBoxW, dailyBoxH),
  });

  return {
    templateVersion: TEMPLATE_VERSION,
    pageWidth: PAGE_WIDTH,
    pageHeight: PAGE_HEIGHT,
    pageCount: pages.length,
    pages,
  };
}

function drawFiducials(doc) {
  const rightX = PAGE_WIDTH - PAGE_MARGIN - FIDUCIAL_SIZE;
  const bottomY = PAGE_HEIGHT - PAGE_MARGIN - FIDUCIAL_SIZE;
  doc.save().fillColor("#000000");
  doc.rect(PAGE_MARGIN, PAGE_MARGIN, FIDUCIAL_SIZE, FIDUCIAL_SIZE).fill();
  doc.rect(rightX, PAGE_MARGIN, FIDUCIAL_SIZE, FIDUCIAL_SIZE).fill();
  doc.rect(PAGE_MARGIN, bottomY, FIDUCIAL_SIZE, FIDUCIAL_SIZE).fill();
  doc.rect(rightX, bottomY, FIDUCIAL_SIZE, FIDUCIAL_SIZE).fill();
  doc.restore();
}

function drawPageHeader(doc, { formCode, date, employeeName, pageNumber, pageCount, qrBuffer }) {
  const textX = PAGE_MARGIN + FIDUCIAL_SIZE + 10;
  const headerY = PAGE_MARGIN + 2;

  doc.save();
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#000000");
  doc.text("AgoraTask — Feuille de tâches quotidienne", textX, headerY, {
    width: CONTENT_WIDTH - QR_SIZE - 40,
  });

  doc.font("Helvetica").fontSize(9.5).fillColor("#222222");
  doc.text(`Employé : ${employeeName}   |   Date : ${date}`, textX, headerY + 20);
  doc.text(`Formulaire : ${formCode}   |   Page ${pageNumber} / ${pageCount}`, textX, headerY + 35);
  doc.fontSize(8).fillColor("#555555");
  doc.text("Cochez les cases (stylo ou crayon) et inscrivez vos commentaires dans les cadres prévus.", textX, headerY + 50);

  const qrX = PAGE_WIDTH - PAGE_MARGIN - FIDUCIAL_SIZE - QR_SIZE - 6;
  const qrY = PAGE_MARGIN + 2;
  doc.image(qrBuffer, qrX, qrY, { width: QR_SIZE, height: QR_SIZE });

  doc
    .moveTo(PAGE_MARGIN, CONTENT_TOP - 8)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN, CONTENT_TOP - 8)
    .lineWidth(0.75)
    .strokeColor("#444444")
    .stroke();
  doc.restore();
}

function drawBlock(doc, block) {
  doc.save();
  if (block.kind === "task") {
    const timeText =
      block.heureDebut && block.heureFin ? `${block.heureDebut} - ${block.heureFin}` : "";
    const roomText = block.room ? `Local : ${block.room}` : "";
    const meta = [timeText, roomText].filter(Boolean).join(" | ");

    doc
      .rect(block.checkbox.x, block.checkbox.y, block.checkbox.size, block.checkbox.size)
      .lineWidth(1.5)
      .strokeColor("#000000")
      .stroke();

    doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#000000");
    doc.text(`${block.title}${meta ? `  (${meta})` : ""}`, block.checkbox.x + 22, block.checkbox.y + 1, {
      width: CONTENT_WIDTH - 36,
      ellipsis: true,
    });

    doc.font("Helvetica").fontSize(8).fillColor("#444444");
    doc.text("Commentaire :", block.commentBox.x, block.commentBox.y - 11);

    doc
      .rect(block.commentBox.x, block.commentBox.y, block.commentBox.width, block.commentBox.height)
      .lineWidth(0.9)
      .strokeColor("#555555")
      .stroke();
  } else if (block.kind === "subtask") {
    doc
      .rect(block.checkbox.x, block.checkbox.y, block.checkbox.size, block.checkbox.size)
      .lineWidth(1.4)
      .strokeColor("#000000")
      .stroke();

    doc.font("Helvetica").fontSize(9.5).fillColor("#111111");
    doc.text(block.title, block.checkbox.x + 20, block.checkbox.y + 2, {
      width: CONTENT_WIDTH - 56,
      ellipsis: true,
    });

    doc
      .rect(block.commentBox.x, block.commentBox.y, block.commentBox.width, block.commentBox.height)
      .lineWidth(0.75)
      .strokeColor("#777777")
      .stroke();
  } else if (block.kind === "daily_comment") {
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text(block.title, block.commentBox.x, block.y + 4);

    doc
      .rect(block.commentBox.x, block.commentBox.y, block.commentBox.width, block.commentBox.height)
      .lineWidth(1)
      .strokeColor("#333333")
      .stroke();
  }
  doc.restore();
}

/**
 * Génère un fichier PDF multipage imprimable contenant des codes QR intégrés. 
 * Retourne à la fois ce fichier PDF et un instantané de la mise en page lisible par machine.
 */
export async function generatePrintableFormPdf({
  formCode,
  date,
  employeeName,
  workDayData,
}) {
  const layoutPlan = buildFormLayoutPlan(workDayData);
  const qrBuffers = [];

  for (const page of layoutPlan.pages) {
    const qrPayload = {
      formId: formCode,
      pageNumber: page.pageNumber,
      pageCount: layoutPlan.pageCount,
      templateVersion: TEMPLATE_VERSION,
      sig: signQrPayload({
        formId: formCode,
        pageNumber: page.pageNumber,
        templateVersion: TEMPLATE_VERSION,
      }),
    };
    const qrBuffer = await QRCode.toBuffer(JSON.stringify(qrPayload), {
      type: "png",
      width: 256,
      margin: 1,
      errorCorrectionLevel: "M",
    });
    qrBuffers.push(qrBuffer);
  }

  const pdfBuffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_WIDTH, PAGE_HEIGHT],
      margin: 0,
      autoFirstPage: false,
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    layoutPlan.pages.forEach((page, index) => {
      doc.addPage({ size: [PAGE_WIDTH, PAGE_HEIGHT], margin: 0 });
      drawFiducials(doc);
      drawPageHeader(doc, {
        formCode,
        date,
        employeeName,
        pageNumber: page.pageNumber,
        pageCount: layoutPlan.pageCount,
        qrBuffer: qrBuffers[index],
      });
      for (const block of page.blocks) {
        drawBlock(doc, block);
      }
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#666666")
        .text(
          `AgoraTask v${TEMPLATE_VERSION} — ${formCode} — Page ${page.pageNumber}/${layoutPlan.pageCount}`,
          PAGE_MARGIN + FIDUCIAL_SIZE + 8,
          PAGE_HEIGHT - PAGE_MARGIN - 12,
          { align: "center", width: CONTENT_WIDTH - (FIDUCIAL_SIZE + 8) * 2 },
        );
    });

    doc.end();
  });

  const layoutSnapshot = {
    templateVersion: layoutPlan.templateVersion,
    pageWidth: layoutPlan.pageWidth,
    pageHeight: layoutPlan.pageHeight,
    pageCount: layoutPlan.pageCount,
    pages: layoutPlan.pages.map((p) => ({
      pageNumber: p.pageNumber,
      templateVersion: p.templateVersion,
      fiducials: p.fiducials,
      elements: p.elements,
    })),
  };

  return { pdfBuffer, layoutSnapshot };
}
