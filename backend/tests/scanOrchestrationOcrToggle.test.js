import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const createdResults = [];

vi.mock("../models/bd.mjs", () => ({
  default: { transaction: vi.fn() },
}));

vi.mock("../models/bd_index.mjs", () => ({
  printed_form: {
    findOne: vi.fn(),
  },
  form_scan: {},
  form_scan_page: {
    findOne: vi.fn(async () => null),
  },
  form_scan_result: {
    destroy: vi.fn(async () => 0),
    create: vi.fn(async (payload) => {
      createdResults.push(payload);
      return payload;
    }),
  },
  work_day: {},
  work_day_task: {},
  work_day_sub_task: {},
}));

vi.mock("../services/formPdfService.mjs", () => ({
  verifyQrSignature: vi.fn(() => true),
}));

vi.mock("../services/opencvPreprocessingService.mjs", () => ({
  decodeQrFromImage: vi.fn(async () => ({
    rawText: JSON.stringify({ formId: "FORM-1", pageNumber: 1, templateVersion: 1, sig: "ok" }),
    rotationAngle: 0,
  })),
  preprocessDocumentImage: vi.fn(async () => ({
    alignedBuffer: Buffer.from("aligned"),
    width: 1000,
    height: 1400,
    qualityMetrics: { sharpness: 1 },
  })),
  extractNormalizedRegion: vi.fn(async () => Buffer.from("region")),
}));

vi.mock("../services/checkboxRecognitionService.mjs", () => ({
  recognizePageCheckboxes: vi.fn(async () => [
    {
      element: {
        entityType: "work_day_task",
        entityId: 10,
        taskId: 10,
        elementType: "checkbox",
        label: "Nettoyer la salle",
        x: 0.1,
        y: 0.2,
        width: 0.05,
        height: 0.05,
      },
      recognizedChecked: true,
      checkboxStatus: "checked",
      confidence: 0.95,
      needsReview: false,
      croppedBuffer: Buffer.from("cb"),
    },
  ]),
  hasCommentInk: vi.fn(async () => true),
}));

vi.mock("../services/scanStorageService.mjs", () => ({
  storeScanImage: vi.fn(async (_buf, path) => `https://storage.local/${path}`),
}));

import { printed_form } from "../models/bd_index.mjs";
import { hasCommentInk } from "../services/checkboxRecognitionService.mjs";
import { processSingleScanPage } from "../services/scanOrchestrationService.mjs";

describe("processSingleScanPage Azure OCR gating", () => {
  const prevEndpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
  const prevKey = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;

  beforeEach(() => {
    createdResults.length = 0;
    vi.clearAllMocks();

    printed_form.findOne.mockResolvedValue({
      id: 1,
      workDayId: 5,
      accountId: 7,
      templateVersion: 1,
      pageCount: 1,
      layoutSnapshot: {
        pages: [
          {
            pageNumber: 1,
            elements: [
              {
                entityType: "work_day_task",
                entityId: 10,
                taskId: 10,
                elementType: "checkbox",
                label: "Nettoyer la salle",
                x: 0.1,
                y: 0.2,
                width: 0.05,
                height: 0.05,
              },
              {
                entityType: "work_day_task",
                entityId: 10,
                taskId: 10,
                elementType: "comment",
                label: "Commentaire – Nettoyer la salle",
                x: 0.2,
                y: 0.2,
                width: 0.6,
                height: 0.1,
              },
              {
                entityType: "work_day",
                entityId: 5,
                elementType: "comment",
                label: "Commentaire général",
                x: 0.1,
                y: 0.8,
                width: 0.8,
                height: 0.1,
              },
            ],
          },
        ],
      },
    });
  });

  afterEach(() => {
    if (prevEndpoint === undefined) delete process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
    else process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = prevEndpoint;

    if (prevKey === undefined) delete process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;
    else process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = prevKey;
  });

  it("skips comment analysis and does not create comment results when Azure env vars are missing", async () => {
    delete process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
    delete process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;

    const ocrExtractor = vi.fn();
    const scan = { id: 99, printedFormId: 1, update: vi.fn() };
    const pageRecord = { id: 50, update: vi.fn() };

    await processSingleScanPage({
      scan,
      pageRecord,
      imageBuffer: Buffer.from("page"),
      user: { id: 7, role: "employe" },
      ocrExtractor,
    });

    expect(ocrExtractor).not.toHaveBeenCalled();
    expect(hasCommentInk).not.toHaveBeenCalled();
    expect(createdResults).toHaveLength(1);
    expect(createdResults[0].elementType).toBe("checkbox");
    expect(createdResults.some((r) => r.elementType === "comment")).toBe(false);
    expect(pageRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: "processed" }),
    );
  });

  it("runs comment analysis and creates comment results when Azure env vars are configured", async () => {
    process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
    process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";

    const ocrExtractor = vi.fn(async () => ({
      comment: "RAS",
      confidence: 0.95,
      ocrStatus: "recognized",
      needsReview: false,
      error: null,
    }));
    const scan = { id: 99, printedFormId: 1, update: vi.fn() };
    const pageRecord = { id: 50, update: vi.fn() };

    await processSingleScanPage({
      scan,
      pageRecord,
      imageBuffer: Buffer.from("page"),
      user: { id: 7, role: "employe" },
      ocrExtractor,
    });

    expect(ocrExtractor).toHaveBeenCalledTimes(2);
    expect(hasCommentInk).toHaveBeenCalledTimes(2);
    expect(createdResults).toHaveLength(3);
    expect(createdResults.filter((r) => r.elementType === "comment")).toHaveLength(2);
  });
});
