import { createRequire } from "node:module";
import sharp from "sharp";
import jsQR from "jsqr";

const require = createRequire(import.meta.url);
let cvWrapperPromise = null;

export const STANDARD_WIDTH = 1224; // 2x US Letter width (612 * 2)
export const STANDARD_HEIGHT = 1584; // 2x US Letter height (792 * 2)

/**
 * Initialise de manière lazy et met en cache l’environnement d’exécution WASM de @techstark/opencv-js.
 * Retourne un enveloppeur { cv } afin d'éviter de déclencher les fonctions asynchrones Module.then() d’Emscripten.
 */
export async function getOpenCvWrapper() {
  if (!cvWrapperPromise) {
    cvWrapperPromise = (async () => {
      const loaded = require("@techstark/opencv-js");
      if (typeof loaded?.Mat === "function") {
        return { cv: loaded };
      }
      if (loaded && typeof loaded.then === "function") {
        const resolved = await new Promise((resolve, reject) => {
          loaded.then((inst) => resolve({ cv: inst }), reject);
        });
        return resolved;
      }
      return await new Promise((resolve) => {
        loaded.onRuntimeInitialized = () => resolve({ cv: loaded });
      });
    })();
  }
  return cvWrapperPromise;
}

/**
 * Décode un fichier image en pixels bruts RGBA normalisés à l’aide 
 * de Sharp (avec rotation automatique selon les données EXIF).
 */
async function decodeToRgba(imageBuffer, maxDimension = 2200) {
  const pipeline = sharp(imageBuffer)
    .rotate()
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha();

  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  return {
    rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  };
}

/**
 * Essai de décoder un code QR à partir d’un fichier image, en essayant des rotations de 0, 90, 180 et 270 degrés.
 */
export async function decodeQrFromImage(imageBuffer) {
  const rotations = [0, 90, 270, 180];
  for (const angle of rotations) {
    const rotatedBuffer =
      angle === 0
        ? imageBuffer
        : await sharp(imageBuffer).rotate(angle).toBuffer();

    const { rgba, width, height } = await decodeToRgba(rotatedBuffer, 1200);
    const code = jsQR(rgba, width, height, { inversionAttempts: "attemptBoth" });
    if (code?.data) {
      return { rawText: code.data, rotationAngle: angle };
    }
  }
  return null;
}

/**
 * Évalue la netteté de l’image (Laplacian variance) et la résolution minimale à l’aide d’OpenCV.
 */
export async function assessImageQuality(cv, rgbaMat) {
  const minWidth = Number(process.env.SCAN_MIN_WIDTH || 400);
  const minHeight = Number(process.env.SCAN_MIN_HEIGHT || 500);
  const minBlurVariance = Number(process.env.SCAN_MIN_BLUR_VARIANCE || 18);

  if (rgbaMat.cols < minWidth || rgbaMat.rows < minHeight) {
    return {
      ok: false,
      reason: `Résolution insuffisante (${rgbaMat.cols}x${rgbaMat.rows}).`,
      blurVariance: 0,
    };
  }

  const gray = new cv.Mat();
  const laplacian = new cv.Mat();
  const mean = new cv.Mat();
  const stddev = new cv.Mat();

  try {
    cv.cvtColor(rgbaMat, gray, cv.COLOR_RGBA2GRAY);
    cv.Laplacian(gray, laplacian, cv.CV_64F);
    cv.meanStdDev(laplacian, mean, stddev);
    const std = stddev.data64F[0] || 0;
    const blurVariance = Number((std * std).toFixed(2));

    return {
      ok: blurVariance >= minBlurVariance,
      reason: blurVariance >= minBlurVariance ? null : "Image trop floue pour une reconnaissance fiable.",
      blurVariance,
      width: rgbaMat.cols,
      height: rgbaMat.rows,
    };
  } finally {
    gray.delete();
    laplacian.delete();
    mean.delete();
    stddev.delete();
  }
}

function orderQuadPoints(points) {
  const sortedBySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const sortedByDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [
    sortedBySum[0], // haut gauche
    sortedByDiff[0], // haut droit
    sortedBySum[sortedBySum.length - 1], // bas droit
    sortedByDiff[sortedByDiff.length - 1], // bas gauche
  ];
}

/**
 * Détecte le contour de document avec les plus grand 4 coins à l’aide de Canny, findContours et approxPolyDP.
 */
function detectDocumentCorners(cv, grayMat) {
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const dilated = new cv.Mat();
  const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  try {
    cv.GaussianBlur(grayMat, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, 50, 150);
    cv.dilate(edges, dilated, kernel);
    cv.findContours(dilated, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const imageArea = grayMat.cols * grayMat.rows;
    let bestQuad = null;
    let bestArea = 0;

    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      const area = cv.contourArea(contour);
      if (area < imageArea * 0.25 || area > imageArea * 0.99) {
        contour.delete();
        continue;
      }

      const peri = cv.arcLength(contour, true);
      const approx = new cv.Mat();
      cv.approxPolyDP(contour, approx, 0.02 * peri, true);

      if (approx.rows === 4 && area > bestArea) {
        const pts = [];
        for (let r = 0; r < 4; r++) {
          pts.push({
            x: approx.data32S[r * 2],
            y: approx.data32S[r * 2 + 1],
          });
        }
        bestArea = area;
        bestQuad = orderQuadPoints(pts);
      }

      approx.delete();
      contour.delete();
    }

    return bestQuad;
  } finally {
    blurred.delete();
    edges.delete();
    dilated.delete();
    kernel.delete();
    contours.delete();
    hierarchy.delete();
  }
}

/**
 * Applique une correction de perspective OpenCV (getPerspectiveTransform + warpPerspective) 
 * ou redimensionne proprement aux dimensions STANDARD_WIDTH * STANDARD_HEIGHT si l’image est déjà à plat.
 */
function warpOrNormalizeDocument(cv, rgbaMat, corners) {
  const dst = new cv.Mat();
  const dsize = new cv.Size(STANDARD_WIDTH, STANDARD_HEIGHT);

  if (!corners) {
    cv.resize(rgbaMat, dst, dsize, 0, 0, cv.INTER_AREA);
    return { alignedMat: dst, perspectiveCorrected: false };
  }

  const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
    corners[0].x, corners[0].y,
    corners[1].x, corners[1].y,
    corners[2].x, corners[2].y,
    corners[3].x, corners[3].y,
  ]);
  const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0, 0,
    STANDARD_WIDTH - 1, 0,
    STANDARD_WIDTH - 1, STANDARD_HEIGHT - 1,
    0, STANDARD_HEIGHT - 1,
  ]);
  const M = cv.getPerspectiveTransform(srcTri, dstTri);

  try {
    cv.warpPerspective(rgbaMat, dst, M, dsize, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));
    return { alignedMat: dst, perspectiveCorrected: true };
  } finally {
    srcTri.delete();
    dstTri.delete();
    M.delete();
  }
}

/**
 * Améliore le contraste en douceur à l’aide de la méthode CLAHE, 
 * tout en préservant les traits légers du crayon.
 */
function enhanceForRecognition(cv, alignedRgbaMat) {
  const gray = new cv.Mat();
  const enhancedGray = new cv.Mat();
  const clahe = new cv.CLAHE(1.8, new cv.Size(8, 8));
  const outRgba = new cv.Mat();

  try {
    cv.cvtColor(alignedRgbaMat, gray, cv.COLOR_RGBA2GRAY);
    clahe.apply(gray, enhancedGray);
    cv.cvtColor(enhancedGray, outRgba, cv.COLOR_GRAY2RGBA);
    return outRgba;
  } finally {
    gray.delete();
    enhancedGray.delete();
    clahe.delete();
  }
}

/**
 * Chaîne complète de prétraitement OpenCV :
 * 1. Rotation selon les données EXIF ​​et normalisation de l’orientation guidée par un code QR
 * 2. Vérification de la qualité de l’image (résolution et flou)
 * 3. Détection des limites du document (algorithme de Canny et détection de contours)
 * 4. Correction de la perspective (`getPerspectiveTransform` + `warpPerspective`)
 * 5. Amélioration du contraste par CLAHE (ajustement en douceur préservant les traits de crayon)
 */
export async function preprocessDocumentImage(imageBuffer, rotationAngle = 0) {
  const { cv } = await getOpenCvWrapper();
  const orientedBuffer =
    rotationAngle === 0
      ? imageBuffer
      : await sharp(imageBuffer).rotate(rotationAngle).toBuffer();

  const { rgba, width, height } = await decodeToRgba(orientedBuffer, 2200);
  const srcMat = cv.matFromImageData({ data: rgba, width, height });
  const grayMat = new cv.Mat();

  let alignedMat = null;
  let enhancedMat = null;

  try {
    const quality = await assessImageQuality(cv, srcMat);
    if (!quality.ok) {
      const err = new Error(quality.reason);
      err.statusCode = 422;
      err.qualityMetrics = quality;
      throw err;
    }

    cv.cvtColor(srcMat, grayMat, cv.COLOR_RGBA2GRAY);
    const corners = detectDocumentCorners(cv, grayMat);
    const warped = warpOrNormalizeDocument(cv, srcMat, corners);
    alignedMat = warped.alignedMat;
    enhancedMat = enhanceForRecognition(cv, alignedMat);

    const alignedBuffer = await sharp(Buffer.from(alignedMat.data), {
      raw: { width: STANDARD_WIDTH, height: STANDARD_HEIGHT, channels: 4 },
    })
      .png()
      .toBuffer();

    const enhancedBuffer = await sharp(Buffer.from(enhancedMat.data), {
      raw: { width: STANDARD_WIDTH, height: STANDARD_HEIGHT, channels: 4 },
    })
      .png()
      .toBuffer();

    return {
      alignedBuffer,
      enhancedBuffer,
      width: STANDARD_WIDTH,
      height: STANDARD_HEIGHT,
      qualityMetrics: {
        ...quality,
        perspectiveCorrected: warped.perspectiveCorrected,
        detectedCorners: corners,
      },
    };
  } finally {
    srcMat.delete();
    grayMat.delete();
    if (alignedMat) alignedMat.delete();
    if (enhancedMat) enhancedMat.delete();
  }
}

/**
 * Recadre une boîte englobante normalisée [0..1] à partir de l’image du document normalisée.
 */
export async function extractNormalizedRegion(
  imageBuffer,
  normBox,
  paddingRatio = 0,
  imageWidth = STANDARD_WIDTH,
  imageHeight = STANDARD_HEIGHT,
) {
  const rawLeft = Math.floor(normBox.x * imageWidth);
  const rawTop = Math.floor(normBox.y * imageHeight);
  const rawW = Math.ceil(normBox.width * imageWidth);
  const rawH = Math.ceil(normBox.height * imageHeight);

  const padX = Math.round(rawW * paddingRatio);
  const padY = Math.round(rawH * paddingRatio);

  const left = Math.max(0, rawLeft - padX);
  const top = Math.max(0, rawTop - padY);
  const right = Math.min(imageWidth, rawLeft + rawW + padX);
  const bottom = Math.min(imageHeight, rawTop + rawH + padY);

  const width = Math.max(4, right - left);
  const height = Math.max(4, bottom - top);

  return sharp(imageBuffer)
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
}
