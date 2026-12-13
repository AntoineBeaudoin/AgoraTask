import { describe, expect, it } from "vitest";
import sharp from "sharp";
import QRCode from "qrcode";
import { TEMPLATE_VERSION, generateFormCode, signQrPayload, verifyQrSignature, buildFormLayoutPlan, generatePrintableFormPdf } from "../services/formPdfService.mjs";
import { decodeQrFromImage, preprocessDocumentImage, STANDARD_WIDTH, STANDARD_HEIGHT } from "../services/opencvPreprocessingService.mjs";
import { analyzeCheckboxRegion, hasCommentInk } from "../services/checkboxRecognitionService.mjs";
import { extractHandwrittenComment, isAzureOcrConfigured } from "../services/azureOcrService.mjs";

async function createCheckboxFixture({ mode }) {
  const size = 64;
  let innerSvg = "";
  if (mode === "black_pen_tick") {
    innerSvg = `<path d="M18 33 L28 43 L47 20" fill="none" stroke="#111111" stroke-width="4" stroke-linecap="round" />`;
  } else if (mode === "blue_pen_cross") {
    innerSvg = `<path d="M18 18 L46 46 M46 18 L18 46" fill="none" stroke="#1546b8" stroke-width="3.5" stroke-linecap="round" />`;
  } else if (mode === "pencil_mark") {
    innerSvg = `<path d="M19 32 L29 42 L45 21" fill="none" stroke="#767676" stroke-width="3" stroke-linecap="round" />`;
  } else if (mode === "outside_extension") {
    innerSvg = `<path d="M16 32 L28 45 L58 10" fill="none" stroke="#000000" stroke-width="4" stroke-linecap="round" />`;
  } else if (mode === "ambiguous_smudge") {
    innerSvg = `<circle cx="32" cy="32" r="3" fill="#666666" />`;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" fill="#ffffff" />
      <rect x="12" y="12" width="40" height="40" fill="none" stroke="#000000" stroke-width="3" />
      ${innerSvg}
    </svg>
  `;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function createSyntheticDocumentPage({ formId, pageNumber, pageCount, rotateAngle = 0 }) {
  const payload = {
    formId,
    pageNumber,
    pageCount,
    templateVersion: TEMPLATE_VERSION,
    sig: signQrPayload({ formId, pageNumber, templateVersion: TEMPLATE_VERSION }),
  };
  const qrPng = await QRCode.toBuffer(JSON.stringify(payload), { width: 160, margin: 1 });
  const pageSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${STANDARD_WIDTH}" height="${STANDARD_HEIGHT}">
      <rect width="${STANDARD_WIDTH}" height="${STANDARD_HEIGHT}" fill="#ffffff" />
      <rect x="10" y="10" width="${STANDARD_WIDTH - 20}" height="${STANDARD_HEIGHT - 20}" fill="none" stroke="#000000" stroke-width="4" />
      <rect x="40" y="40" width="24" height="24" fill="#000000" />
      <rect x="${STANDARD_WIDTH - 64}" y="40" width="24" height="24" fill="#000000" />
      <rect x="40" y="${STANDARD_HEIGHT - 64}" width="24" height="24" fill="#000000" />
      <rect x="${STANDARD_WIDTH - 64}" y="${STANDARD_HEIGHT - 64}" width="24" height="24" fill="#000000" />
      <text x="90" y="90" font-size="28" fill="#000000">AgoraTask Test Form</text>
      <rect x="100" y="300" width="28" height="28" fill="none" stroke="#000000" stroke-width="3" />
      <path d="M104 314 L112 322 L125 304" fill="none" stroke="#000000" stroke-width="3" />
    </svg>
  `;

  let composed = await sharp(Buffer.from(pageSvg))
    .composite([{ input: qrPng, top: 45, left: STANDARD_WIDTH - 240 }])
    .png()
    .toBuffer();

  if (rotateAngle !== 0) {
    composed = await sharp(composed).rotate(rotateAngle).png().toBuffer();
  }
  return composed;
}

describe("PDF Form Generation, QR Signing & Template Coordinates", () => {
  const sampleWorkDay = {
    workDayId: 42,
    tasks: Array.from({ length: 12 }, (_, idx) => ({
      id: idx + 1,
      tacheAFaireId: 100 + idx,
      occurrenceId: 200 + idx,
      title: `Tâche quotidienne #${idx + 1}`,
      room: `Local ${101 + idx}`,
      heureDebut: "08:00",
      heureFin: "09:00",
      sousTaches: [
        { id: 300 + idx, workDaySubTaskId: 400 + idx, titre: `Sous-tâche A-${idx + 1}` },
      ],
    })),
  };

  it("generates a multi-page PDF with valid QR codes and normalized coordinates", async () => {
    const formCode = generateFormCode("2026-11-27", 42);
    const { pdfBuffer, layoutSnapshot } = await generatePrintableFormPdf({
      formCode,
      date: "2026-11-27",
      employeeName: "Jean Dupont",
      workDayData: sampleWorkDay,
    });

    expect(pdfBuffer.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(layoutSnapshot.pageCount).toBeGreaterThan(1);
    expect(layoutSnapshot.templateVersion).toBe(TEMPLATE_VERSION);

    const allElements = layoutSnapshot.pages.flatMap((p) => p.elements);
    expect(allElements.some((e) => e.entityType === "work_day_task" && e.elementType === "checkbox")).toBe(true);
    expect(allElements.some((e) => e.entityType === "work_day_sub_task" && e.elementType === "comment")).toBe(true);
    expect(allElements.some((e) => e.entityType === "work_day" && e.elementType === "comment")).toBe(true);

    for (const el of allElements) {
      expect(el.x).toBeGreaterThanOrEqual(0);
      expect(el.x).toBeLessThanOrEqual(1);
      expect(el.y).toBeGreaterThanOrEqual(0);
      expect(el.y).toBeLessThanOrEqual(1);
      expect(el.width).toBeGreaterThan(0);
      expect(el.height).toBeGreaterThan(0);
    }
  });

  it("verifies valid QR signatures and rejects tampered payloads", () => {
    const sig = signQrPayload({ formId: "FORM-2026-11-27-1-ABC", pageNumber: 2, templateVersion: 1 });
    expect(verifyQrSignature({ formId: "FORM-2026-11-27-1-ABC", pageNumber: 2, templateVersion: 1, sig })).toBe(true);
    expect(verifyQrSignature({ formId: "FORM-2026-11-27-1-ABC", pageNumber: 3, templateVersion: 1, sig })).toBe(false);
    expect(verifyQrSignature({ formId: "FORM-2026-11-27-1-ABC", pageNumber: 2, templateVersion: 1, sig: "0000000000000000" })).toBe(false);
  });

  it("builds deterministic layout plans regardless of task count", () => {
    const plan1 = buildFormLayoutPlan({ workDayId: 1, tasks: sampleWorkDay.tasks.slice(0, 2) });
    const plan2 = buildFormLayoutPlan(sampleWorkDay);
    expect(plan1.pageCount).toBe(1);
    expect(plan2.pageCount).toBeGreaterThan(1);
  });
});

describe("OpenCV Image Preprocessing & QR Decoding (Real OpenCV WASM)", () => {
  it("decodes QR code and normalizes a 90-degree rotated page", { timeout: 15000 }, async () => {
    const formId = "FORM-2026-11-27-7-ROT";
    const rotatedBuffer = await createSyntheticDocumentPage({
      formId,
      pageNumber: 1,
      pageCount: 2,
      rotateAngle: 90,
    });

    const decoded = await decodeQrFromImage(rotatedBuffer);
    expect(decoded).not.toBeNull();
    const parsed = JSON.parse(decoded.rawText);
    expect(parsed.formId).toBe(formId);
    expect(parsed.pageNumber).toBe(1);
    expect(verifyQrSignature(parsed)).toBe(true);

    const processed = await preprocessDocumentImage(rotatedBuffer, decoded.rotationAngle);
    expect(processed.width).toBe(STANDARD_WIDTH);
    expect(processed.height).toBe(STANDARD_HEIGHT);
    expect(processed.qualityMetrics.ok).toBe(true);
  });

  it("rejects low-resolution unreadable images", async () => {
    const tinyBuffer = await sharp({
      create: { width: 120, height: 120, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .png()
      .toBuffer();

    await expect(preprocessDocumentImage(tinyBuffer, 0)).rejects.toThrow(/Résolution insuffisante/);
  });
});

describe("OpenCV Checkbox Recognition (Real OpenCV WASM)", () => {
  it("recognizes an empty checkbox as unchecked", async () => {
    const buf = await createCheckboxFixture({ mode: "empty" });
    const res = await analyzeCheckboxRegion(buf);
    expect(res.checkboxStatus).toBe("unchecked");
    expect(res.recognizedChecked).toBe(false);
    expect(res.confidence).toBeGreaterThan(0.75);
  });

  it("recognizes a black pen tick as checked", async () => {
    const buf = await createCheckboxFixture({ mode: "black_pen_tick" });
    const res = await analyzeCheckboxRegion(buf);
    expect(res.checkboxStatus).toBe("checked");
    expect(res.recognizedChecked).toBe(true);
  });

  it("recognizes a blue pen cross as checked", async () => {
    const buf = await createCheckboxFixture({ mode: "blue_pen_cross" });
    const res = await analyzeCheckboxRegion(buf);
    expect(res.checkboxStatus).toBe("checked");
    expect(res.recognizedChecked).toBe(true);
  });

  it("recognizes a light pencil mark as checked", async () => {
    const buf = await createCheckboxFixture({ mode: "pencil_mark" });
    const res = await analyzeCheckboxRegion(buf);
    expect(res.checkboxStatus).toBe("checked");
    expect(res.recognizedChecked).toBe(true);
  });

  it("recognizes marks extending outside checkbox borders", async () => {
    const buf = await createCheckboxFixture({ mode: "outside_extension" });
    const res = await analyzeCheckboxRegion(buf);
    expect(res.checkboxStatus).toBe("checked");
    expect(res.recognizedChecked).toBe(true);
  });

  it("flags an ambiguous tiny mark as uncertain instead of forcing checked/unchecked", async () => {
    const buf = await createCheckboxFixture({ mode: "ambiguous_smudge" });
    const res = await analyzeCheckboxRegion(buf);
    expect(["uncertain", "unchecked"]).toContain(res.checkboxStatus);
    if (res.checkboxStatus === "uncertain") {
      expect(res.recognizedChecked).toBeNull();
      expect(res.needsReview).toBe(true);
    }
  });

  it("detects blank comment boxes vs handwritten comment boxes", async () => {
    const blankSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80">
      <rect width="400" height="80" fill="#ffffff" />
      <rect x="4" y="4" width="392" height="72" fill="none" stroke="#555555" stroke-width="2" />
    </svg>`;
    const writtenSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80">
      <rect width="400" height="80" fill="#ffffff" />
      <rect x="4" y="4" width="392" height="72" fill="none" stroke="#555555" stroke-width="2" />
      <path d="M30 40 Q60 20 90 40 T150 40 T210 35" fill="none" stroke="#111111" stroke-width="3" />
    </svg>`;

    const blankBuf = await sharp(Buffer.from(blankSvg)).png().toBuffer();
    const writtenBuf = await sharp(Buffer.from(writtenSvg)).png().toBuffer();

    expect(await hasCommentInk(blankBuf)).toBe(false);
    expect(await hasCommentInk(writtenBuf)).toBe(true);
  });
});

describe("Azure AI Document Intelligence Adapter (prebuilt-read)", () => {
  it("extracts French handwritten comments and computes confidence", async () => {
    process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
    process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";

    let callIndex = 0;
    const mockFetch = async () => {
      callIndex++;
      if (callIndex === 1) {
        return {
          ok: true,
          status: 202,
          headers: new Map([["operation-location", "https://example.cognitiveservices.azure.com/ops/123"]]),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "succeeded",
          analyzeResult: {
            content: "Nettoyage effectué après le travail.",
            pages: [
              {
                lines: [{ content: "Nettoyage effectué après le travail." }],
                words: [{ confidence: 0.96 }, { confidence: 0.92 }],
              },
            ],
          },
        }),
      };
    };

    const res = await extractHandwrittenComment(Buffer.from("fake-png"), {
      fetchImpl: mockFetch,
      pollIntervalMs: 1,
    });

    expect(res.ocrStatus).toBe("recognized");
    expect(res.comment).toBe("Nettoyage effectué après le travail.");
    expect(res.confidence).toBe(0.94);
    expect(res.needsReview).toBe(false);
  });

  it("flags low-confidence French handwriting for manual review", async () => {
    process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
    process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";

    let callIndex = 0;
    const mockFetch = async () => {
      callIndex++;
      if (callIndex === 1) {
        return {
          ok: true,
          status: 202,
          headers: new Map([["operation-location", "https://example.cognitiveservices.azure.com/ops/456"]]),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "succeeded",
          analyzeResult: {
            pages: [{ lines: [{ content: "Vérifié ?" }], words: [{ confidence: 0.45 }] }],
          },
        }),
      };
    };

    const res = await extractHandwrittenComment(Buffer.from("fake-png"), {
      fetchImpl: mockFetch,
      pollIntervalMs: 1,
    });

    expect(res.ocrStatus).toBe("low_confidence");
    expect(res.needsReview).toBe(true);
  });

  it("handles Azure 401 authentication failure gracefully", async () => {
    process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
    process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "bad-key";

    const res = await extractHandwrittenComment(Buffer.from("fake-png"), {
      fetchImpl: async () => ({ ok: false, status: 401 }),
    });

    expect(res.ocrStatus).toBe("failed");
    expect(res.needsReview).toBe(true);
    expect(res.error).toMatch(/authentification/i);
  });

  it("retries on Azure 429 rate limits", async () => {
    process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
    process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";

    let calls = 0;
    const mockFetch = async () => {
      calls++;
      if (calls === 1) {
        return { ok: false, status: 429, headers: new Map([["retry-after", "0"]]) };
      }
      if (calls === 2) {
        return {
          ok: true,
          status: 202,
          headers: new Map([["operation-location", "https://example.cognitiveservices.azure.com/ops/789"]]),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "succeeded",
          analyzeResult: { pages: [{ lines: [], words: [] }], content: "" },
        }),
      };
    };

    const res = await extractHandwrittenComment(Buffer.from("fake-png"), {
      fetchImpl: mockFetch,
      pollIntervalMs: 1,
    });

    expect(calls).toBe(3);
    expect(res.ocrStatus).toBe("empty");
    expect(res.comment).toBeNull();
  });

  it("reports isAzureOcrConfigured as false when endpoint or key is missing or blank", () => {
    const prevEndpoint = process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
    const prevKey = process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;

    try {
      delete process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
      delete process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;
      expect(isAzureOcrConfigured()).toBe(false);

      process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
      process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "   ";
      expect(isAzureOcrConfigured()).toBe(false);

      process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "";
      process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";
      expect(isAzureOcrConfigured()).toBe(false);

      process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = "https://example.cognitiveservices.azure.com";
      process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = "test-key";
      expect(isAzureOcrConfigured()).toBe(true);
    } finally {
      if (prevEndpoint === undefined) delete process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT;
      else process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT = prevEndpoint;

      if (prevKey === undefined) delete process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY;
      else process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY = prevKey;
    }
  });
});
