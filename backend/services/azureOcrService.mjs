const DEFAULT_MODEL = "prebuilt-read";
const DEFAULT_API_VERSION = "2024-11-30";
const DEFAULT_TIMEOUT_MS = 25000;
const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_MAX_RETRIES = 2;

function getAzureConfig() {
  const endpoint = (process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT || "").trim().replace(/\/+$/, "");
  const key = (process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY || "").trim();
  const model = process.env.AZURE_DOCUMENT_INTELLIGENCE_MODEL || DEFAULT_MODEL;
  const apiVersion = process.env.AZURE_DOCUMENT_INTELLIGENCE_API_VERSION || DEFAULT_API_VERSION;
  const minConfidence = Number(process.env.SCAN_OCR_MIN_CONFIDENCE || 0.7);
  return { endpoint, key, model, apiVersion, minConfidence };
}

/**
 * Indique si les variables d'environnement Azure Document Intelligence sont configurées.
 */
export function isAzureOcrConfigured() {
  const { endpoint, key } = getAzureConfig();
  return Boolean(endpoint && key);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computeAverageConfidence(analyzeResult) {
  const confidences = [];
  for (const page of analyzeResult?.pages || []) {
    for (const word of page?.words || []) {
      if (typeof word.confidence === "number") {
        confidences.push(word.confidence);
      }
    }
  }
  if (confidences.length === 0) return null;
  const sum = confidences.reduce((acc, v) => acc + v, 0);
  return Number((sum / confidences.length).toFixed(3));
}

function extractLinesText(analyzeResult) {
  const pages = analyzeResult?.pages || [];
  if (pages.length > 0) {
    const lines = [];
    for (const page of pages) {
      for (const line of page.lines || []) {
        if (line.content) lines.push(line.content.trim());
      }
    }
    if (lines.length > 0) {
      return lines.join("\n").trim();
    }
  }
  return typeof analyzeResult?.content === "string" ? analyzeResult.content.trim() : "";
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Soumet une mémoire tampon d’image à Azure AI Document Intelligence (prebuilt-read)
 * et interroge le service jusqu’à ce que l’analyse soit terminée.
 */
export async function extractHandwrittenComment(
  imageBuffer,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
  } = {},
) {
  const config = getAzureConfig();

  if (!config.endpoint || !config.key) {
    return {
      comment: null,
      confidence: null,
      ocrStatus: "failed",
      needsReview: true,
      error: "Configuration Azure Document Intelligence manquante.",
    };
  }

  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    return {
      comment: null,
      confidence: null,
      ocrStatus: "failed",
      needsReview: true,
      error: "Image de commentaire invalide.",
    };
  }

  const analyzeUrl =
    `${config.endpoint}/documentintelligence/documentModels/${encodeURIComponent(config.model)}:analyze` +
    `?api-version=${encodeURIComponent(config.apiVersion)}&locale=fr`;

  let operationLocation = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchWithTimeout(
        fetchImpl,
        analyzeUrl,
        {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": config.key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            base64Source: imageBuffer.toString("base64"),
          }),
        },
        timeoutMs,
      );

      if (response.status === 401 || response.status === 403) {
        return {
          comment: null,
          confidence: null,
          ocrStatus: "failed",
          needsReview: true,
          error: "Échec d'authentification Azure Document Intelligence.",
        };
      }

      if (response.status === 429 || response.status >= 500) {
        if (attempt < maxRetries) {
          const retryAfter = Number(response.headers?.get?.("retry-after") || 1);
          await sleep(Math.min(5000, Math.max(500, retryAfter * 1000)));
          continue;
        }
        return {
          comment: null,
          confidence: null,
          ocrStatus: "failed",
          needsReview: true,
          error: `Service Azure indisponible (HTTP ${response.status}).`,
        };
      }

      if (!response.ok) {
        return {
          comment: null,
          confidence: null,
          ocrStatus: "failed",
          needsReview: true,
          error: `Erreur Azure Document Intelligence (HTTP ${response.status}).`,
        };
      }

      operationLocation = response.headers?.get?.("operation-location") || null;
      break;
    } catch (err) {
      const isTimeout = err?.name === "AbortError";
      if (attempt < maxRetries) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      return {
        comment: null,
        confidence: null,
        ocrStatus: "failed",
        needsReview: true,
        error: isTimeout
          ? "Délai d'attente dépassé lors de l'appel à Azure Document Intelligence."
          : "Erreur réseau lors de l'appel à Azure Document Intelligence.",
      };
    }
  }

  if (!operationLocation) {
    return {
      comment: null,
      confidence: null,
      ocrStatus: "failed",
      needsReview: true,
      error: "En-tête Operation-Location absent de la réponse Azure.",
    };
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const pollResponse = await fetchWithTimeout(
        fetchImpl,
        operationLocation,
        {
          method: "GET",
          headers: {
            "Ocp-Apim-Subscription-Key": config.key,
          },
        },
        timeoutMs,
      );

      if (pollResponse.status === 429) {
        await sleep(pollIntervalMs * 2);
        continue;
      }

      if (!pollResponse.ok) {
        return {
          comment: null,
          confidence: null,
          ocrStatus: "failed",
          needsReview: true,
          error: `Erreur lors de la récupération du résultat Azure (HTTP ${pollResponse.status}).`,
        };
      }

      const payload = await pollResponse.json();
      if (payload.status === "succeeded") {
        const text = extractLinesText(payload.analyzeResult);
        const confidence = computeAverageConfidence(payload.analyzeResult);

        if (!text) {
          return {
            comment: null,
            confidence,
            ocrStatus: "empty",
            needsReview: false,
            error: null,
          };
        }

        const isLowConfidence =
          confidence !== null && confidence < config.minConfidence;

        return {
          comment: text.slice(0, 1000),
          confidence,
          ocrStatus: isLowConfidence ? "low_confidence" : "recognized",
          needsReview: isLowConfidence,
          error: null,
        };
      }

      if (payload.status === "failed") {
        return {
          comment: null,
          confidence: null,
          ocrStatus: "failed",
          needsReview: true,
          error: "L'analyse du document par Azure a échoué.",
        };
      }

      await sleep(pollIntervalMs);
    } catch (err) {
      return {
        comment: null,
        confidence: null,
        ocrStatus: "failed",
        needsReview: true,
        error:
          err?.name === "AbortError"
            ? "Délai d'attente dépassé lors de la lecture du résultat Azure."
            : "Erreur lors de la lecture du résultat Azure.",
      };
    }
  }

  return {
    comment: null,
    confidence: null,
    ocrStatus: "failed",
    needsReview: true,
    error: "Délai d'attente dépassé pour l'analyse OCR Azure.",
  };
}
