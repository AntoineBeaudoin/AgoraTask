import sharp from "sharp";
import { getOpenCvWrapper, extractNormalizedRegion, STANDARD_WIDTH, STANDARD_HEIGHT } from "./opencvPreprocessingService.mjs";

function getThresholds() {
  return {
    minInkRatio: Number(process.env.SCAN_CHECKBOX_MIN_INK_RATIO || 0.055),
    highInkRatio: Number(process.env.SCAN_CHECKBOX_HIGH_INK_RATIO || 0.14),
    minPencilContrast: Number(process.env.SCAN_CHECKBOX_MIN_PENCIL_CONTRAST || 18),
  };
}

/**
 * Analyse une image recadrée d’une case à cocher à l’aide d’OpenCV : 
 * – seuillage adaptatif combiné à la méthode d’Otsu pour préserver les traits de stylo et de crayon
 * – extraction du interne pour exclure les bordures imprimées de la case 
 * – filtrage par composantes connexes ou contours pour ignorer la poussière ou le bruit de l'image 
 * Retourne { checkboxStatus, recognizedChecked, confidence, needsReview, metrics }.
 */
export async function analyzeCheckboxRegion(checkboxBuffer) {
  const { cv } = await getOpenCvWrapper();
  const thresholds = getThresholds();

  const { data, info } = await sharp(checkboxBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgbaMat = cv.matFromImageData({
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  });
  const gray = new cv.Mat();
  const adaptiveBin = new cv.Mat();
  const otsuBin = new cv.Mat();
  const combinedBin = new cv.Mat();

  let interiorRoi = null;
  let interiorGray = null;

  try {
    cv.cvtColor(rgbaMat, gray, cv.COLOR_RGBA2GRAY);

    cv.threshold(gray, otsuBin, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
    cv.adaptiveThreshold(
      gray,
      adaptiveBin,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY_INV,
      15,
      9,
    );
    cv.bitwise_or(otsuBin, adaptiveBin, combinedBin);

    // Extraire les 56% intérieur pour éviter la bordure et son padding
    const marginX = Math.max(2, Math.floor(info.width * 0.24));
    const marginY = Math.max(2, Math.floor(info.height * 0.24));
    const innerW = Math.max(4, info.width - marginX * 2);
    const innerH = Math.max(4, info.height - marginY * 2);

    const roiRect = new cv.Rect(marginX, marginY, innerW, innerH);
    interiorRoi = combinedBin.roi(roiRect);
    interiorGray = gray.roi(roiRect);

    const labels = new cv.Mat();
    const stats = new cv.Mat();
    const centroids = new cv.Mat();
    let significantInkPixels = 0;

    try {
      const numLabels = cv.connectedComponentsWithStats(interiorRoi, labels, stats, centroids);
      for (let i = 1; i < numLabels; i++) {
        const area = stats.intAt(i, cv.CC_STAT_AREA);
        if (area >= 3) {
          significantInkPixels += area;
        }
      }
    } finally {
      labels.delete();
      stats.delete();
      centroids.delete();
    }

    const totalInteriorPixels = innerW * innerH;
    const interiorInkRatio = totalInteriorPixels > 0 ? significantInkPixels / totalInteriorPixels : 0;

    const pixels = [];
    for (let r = 0; r < interiorGray.rows; r++) {
      for (let c = 0; c < interiorGray.cols; c++) {
        pixels.push(interiorGray.ucharAt(r, c));
      }
    }
    pixels.sort((a, b) => a - b);
    const p10 = pixels[Math.floor(pixels.length * 0.1)] ?? 255;
    const p90 = pixels[Math.floor(pixels.length * 0.9)] ?? 255;
    const contrastDelta = Math.max(0, p90 - p10);

    let checkboxStatus = "uncertain";
    let recognizedChecked = null;
    let confidence = 0.5;

    if (interiorInkRatio >= thresholds.highInkRatio && contrastDelta >= thresholds.minPencilContrast) {
      checkboxStatus = "checked";
      recognizedChecked = true;
      confidence = Math.min(0.99, 0.78 + interiorInkRatio * 0.6);
    } else if (
      contrastDelta < thresholds.minPencilContrast * 0.75 ||
      (interiorInkRatio < thresholds.minInkRatio * 0.65 && contrastDelta < thresholds.minPencilContrast * 1.4)
    ) {
      checkboxStatus = "unchecked";
      recognizedChecked = false;
      confidence = Math.min(0.99, 0.96 - interiorInkRatio * 2.5);
    } else if (interiorInkRatio >= thresholds.minInkRatio && contrastDelta >= thresholds.minPencilContrast * 1.5) {
      checkboxStatus = "checked";
      recognizedChecked = true;
      confidence = Math.min(0.92, 0.72 + interiorInkRatio * 0.8);
    } else {
      checkboxStatus = "uncertain";
      recognizedChecked = null;
      confidence = 0.55;
    }

    return {
      checkboxStatus,
      recognizedChecked,
      confidence: Number(confidence.toFixed(3)),
      needsReview: checkboxStatus === "uncertain",
      metrics: {
        interiorInkRatio: Number(interiorInkRatio.toFixed(4)),
        contrastDelta,
      },
    };
  } finally {
    rgbaMat.delete();
    gray.delete();
    adaptiveBin.delete();
    otsuBin.delete();
    combinedBin.delete();
    if (interiorRoi) interiorRoi.delete();
    if (interiorGray) interiorGray.delete();
  }
}

/**
 * Détecte toutes les cases à cocher sur une page de document alignée, à l’aide des coordonnées du modèle.
 */
export async function recognizePageCheckboxes(alignedBuffer, elements, width = STANDARD_WIDTH, height = STANDARD_HEIGHT) {
  const checkboxElements = elements.filter((el) => el.elementType === "checkbox");
  const results = [];

  for (const el of checkboxElements) {
    const croppedBuffer = await extractNormalizedRegion(alignedBuffer, el, 0.22, width, height);
    const analysis = await analyzeCheckboxRegion(croppedBuffer);
    results.push({
      element: el,
      croppedBuffer,
      ...analysis,
    });
  }

  return results;
}

/**
 * Vérifie, à l’aide d’OpenCV, si une zone de commentaire découpée contient de l'écriture manuscrite 
 * (faits au stylo ou au crayon) à l’intérieur (en excluant la bordure imprimée).
 */
export async function hasCommentInk(commentBuffer) {
  const { cv } = await getOpenCvWrapper();
  const { data, info } = await sharp(commentBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgbaMat = cv.matFromImageData({
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  });
  const gray = new cv.Mat();
  const adaptiveBin = new cv.Mat();
  let interiorBin = null;
  let interiorGray = null;

  try {
    cv.cvtColor(rgbaMat, gray, cv.COLOR_RGBA2GRAY);
    cv.adaptiveThreshold(
      gray,
      adaptiveBin,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY_INV,
      15,
      10,
    );

    const marginX = Math.max(4, Math.floor(info.width * 0.08));
    const marginY = Math.max(4, Math.floor(info.height * 0.14));
    const innerW = Math.max(4, info.width - marginX * 2);
    const innerH = Math.max(4, info.height - marginY * 2);
    const roiRect = new cv.Rect(marginX, marginY, innerW, innerH);

    interiorBin = adaptiveBin.roi(roiRect);
    interiorGray = gray.roi(roiRect);

    const pixels = [];
    for (let r = 0; r < interiorGray.rows; r++) {
      for (let c = 0; c < interiorGray.cols; c++) {
        pixels.push(interiorGray.ucharAt(r, c));
      }
    }
    pixels.sort((a, b) => a - b);
    const pDark = pixels[Math.floor(pixels.length * 0.005)] ?? 255;
    const p90 = pixels[Math.floor(pixels.length * 0.9)] ?? 255;
    const contrastDelta = Math.max(0, p90 - pDark);

    const inkPixels = cv.countNonZero(interiorBin);
    const inkRatio = (innerW * innerH) > 0 ? inkPixels / (innerW * innerH) : 0;

    return contrastDelta >= 16 && inkRatio >= 0.004;
  } finally {
    rgbaMat.delete();
    gray.delete();
    adaptiveBin.delete();
    if (interiorBin) interiorBin.delete();
    if (interiorGray) interiorGray.delete();
  }
}
