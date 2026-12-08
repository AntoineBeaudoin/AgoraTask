import bd from "../models/bd.mjs";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { put, get, del } from "@vercel/blob";
import { Readable } from "node:stream";
import {
  Task,
  occurrence_de_tache,
  sous_tache,
  work_day,
  work_day_task,
  work_day_sub_task,
} from "../models/bd_index.mjs";
import { validerDate, todayString } from "../utils/dateHelpers.mjs";
import { createHttpError } from "../utils/taskHelpers.mjs";

function cleanComment(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, 1000);
  return text === "" ? null : text;
}

function isFutureWorkDay(date) {
  return String(date) > todayString();
}

/**
 * Retrouve la journée de travail associée à un employé.
 *
 * @export
 * @async
 * @param {*} req La requête envoyée par le frontend.
 * @param {*} res La réponse à retrouner au frontend.
 * @param {*} next Le prochain middleware à appeler, en cas d'erreur.
 * @returns {unknown} La journée de travail associée à l'employé, ou bien une erreur 404.
 */
export async function getMyDay(req, res, next) {
  try {
    const date = req.query.date;
    if (!validerDate(date, next)) return;

    const day = await work_day.findOne({
      where: { accountId: req.user.id, date: date },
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
              include: { model: sous_tache, as: "subTask" },
            },
          ],
        },
      ],
      order: [
        [
          { model: work_day_task, as: "tasks" },
          { model: occurrence_de_tache, as: "occurrence" },
          "heureDebut",
          "ASC",
        ],
        [{ model: work_day_task, as: "tasks" }, "id", "ASC"],
        [
          { model: work_day_task, as: "tasks" },
          { model: work_day_sub_task, as: "subTasks" },
          "id",
          "ASC",
        ],
      ],
    });

    if (!day) {
      return res.status(404).json({
        status: 404,
        message: "Aucune journée pour cette date.",
      });
    }

    const data = day.toJSON();
    data.tasks = data.tasks.filter(function (t) {
      return t.task && !t.task.archived;
    });

    res.status(200).json({
      status: 200,
      message: "Journée récupérée avec succès.",
      data: data,
      path: "/api/work_day/mine",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Soumet la journée de travail du compte connecté.
 * Règles : une tâche ou une sous-tâche non terminée doit avoir un commentaire.
 * Le commentaire global de la journée est optionnel.
 */
export async function submitDay(req, res, next) {
  try {
    const day = await work_day.findOne({
      where: {
        id: req.params.id,
        accountId: req.user.id,
      },
    });

    if (!day) {
      return res.status(404).json({
        status: 404,
        message: "Journée introuvable.",
      });
    }

    if (isFutureWorkDay(day.date)) {
      return res.status(403).json({
        status: 403,
        message: "Impossible de soumettre une journée dans le futur.",
      });
    }

    if (day.isSubmitted) {
      return res.status(409).json({
        status: 409,
        message: "La journée est déjà soumise.",
      });
    }

    await bd.transaction(async function (t) {
      const dailyComment = cleanComment(req.body.comment || "");

      await day.update(
        {
          comment: dailyComment,
        },
        { transaction: t },
      );

      const tasks = await work_day_task.findAll({
        where: { workDayId: day.id },
        include: [
          { model: Task, as: "task" },
          { model: work_day_sub_task, as: "subTasks" },
        ],
        transaction: t,
      });

      const submittedTasks = Array.isArray(req.body.tasks)
        ? req.body.tasks
        : [];

      for (const task of tasks) {
        if (task.task && task.task.archived) continue;

        const submittedTask = submittedTasks.find(
          (item) => item.id === task.id,
        );
        if (submittedTask) {
          const taskUpdates = {
            comment: cleanComment(submittedTask.comment || ""),
          };

          if (submittedTask.isCompleted !== undefined) {
            taskUpdates.isCompleted = submittedTask.isCompleted === true;
          }
          await task.update(taskUpdates, { transaction: t });
        }

        if (!task.isCompleted && !cleanComment(task.comment || "")) {
          throw createHttpError(
            `La tâche "${task.task?.title ?? ""}" doit avoir un commentaire puisqu'elle n'est pas terminée.`,
            422,
          );
        }

        const submittedSubs = submittedTask?.subTasks || [];
        for (const sub of task.subTasks) {
          const submittedSub = submittedSubs.find((item) => item.id === sub.id);
          if (submittedSub) {
            const subUpdates = {
              comment: cleanComment(submittedSub.comment || ""),
            };
            if (submittedSub.isCompleted !== undefined) {
              subUpdates.isCompleted = submittedSub.isCompleted === true;
            }
            await sub.update(subUpdates, { transaction: t });
          }

          if (!sub.isCompleted && !cleanComment(sub.comment || "")) {
            throw createHttpError(
              "Chaque sous-tâche non terminée doit avoir un commentaire.",
              422,
            );
          }
        }
      }

      await day.update(
        {
          isSubmitted: true,
        },
        { transaction: t },
      );
    });

    return res.status(200).json({
      status: 200,
      message: "Journée soumise avec succès.",
      path: "/api/work_day/submit/" + day.id,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Sauvegarde le progrès de la journée de travail d'un employé.
 *
 * @export
 * @async
 * @param {*} req La requête envoyée par le frontend.
 * @param {*} res La réponse à retourner au frontend.
 * @param {*} next Le prochain middleware à appeler, en cas d'erreur.
 * @returns {unknown} Un message de succès si la journée a été sauvegardée, ou bien une erreur.
 */
export async function saveDay(req, res, next) {
  try {
    const day = await work_day.findOne({
      where: { id: req.params.id, accountId: req.user.id },
    });
    if (!day) {
      return res
        .status(404)
        .json({ status: 404, message: "Journée introuvable." });
    }
    if (isFutureWorkDay(day.date)) {
      return res.status(403).json({
        status: 403,
        message: "Impossible de sauvegarder une journée dans le futur.",
      });
    }

    if (day.isSubmitted) {
      return res
        .status(409)
        .json({ status: 409, message: "La journée est déjà soumise." });
    }

    await bd.transaction(async function (t) {
      const dayUpdates = {};
      if (req.body.comment !== undefined) {
        dayUpdates.comment = cleanComment(req.body.comment);
      }
      await day.update(dayUpdates, { transaction: t });

      const items = Array.isArray(req.body.tasks) ? req.body.tasks : [];
      for (let i = 0; i < items.length; i++) {
        const task = await work_day_task.findOne({
          where: { id: items[i].id, workDayId: day.id },
          transaction: t,
        });
        if (!task) continue;

        const taskUpdates = {};
        if (items[i].isCompleted !== undefined) {
          taskUpdates.isCompleted = items[i].isCompleted === true;
        }
        if (items[i].comment !== undefined) {
          taskUpdates.comment = cleanComment(items[i].comment);
        }
        await task.update(taskUpdates, { transaction: t });

        const subs = Array.isArray(items[i].subTasks) ? items[i].subTasks : [];
        for (let j = 0; j < subs.length; j++) {
          const sub = await work_day_sub_task.findOne({
            where: { id: subs[j].id, workDayTaskId: task.id },
            transaction: t,
          });
          if (!sub) continue;

          const subUpdates = {};
          if (subs[j].isCompleted !== undefined) {
            subUpdates.isCompleted = subs[j].isCompleted === true;
          }
          if (subs[j].comment !== undefined) {
            subUpdates.comment = cleanComment(subs[j].comment);
          }
          await sub.update(subUpdates, { transaction: t });
        }
      }
    });

    res.status(200).json({
      status: 200,
      message: "Journée enregistrée.",
      path: "/api/work_day/" + day.id,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

const IMAGE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
const MAX_IMAGES = 10;
const MAX_FILES_PER_REQUEST = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES_PER_REQUEST,
  },
}).array("images", MAX_FILES_PER_REQUEST);

export function recevoirImages(req, res, next) {
  uploader(req, res, (error) => {
    if (!error) return next();

    const code = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    return res.status(code).json({
      message: "Téléversement refusé : " + error.message,
    });
  });
}

function extensionImage(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return "png";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

function blobPath(type, id, name) {
  return `comments/${type}/${id}/${name}`;
}
async function trouverCible(req, transaction, modification = false) {
  const type = req.params.type;
  const id = Number(req.params.id);

  const modeles = {
    day: work_day,
    task: work_day_task,
    subtask: work_day_sub_task,
  };

  if (!modeles[type] || !Number.isSafeInteger(id) || id < 1) {
    throw createHttpError("Type ou identifiant invalide.", 400);
  }

  const options = transaction
    ? { transaction, lock: transaction.LOCK.UPDATE }
    : {};

  const cible = await modeles[type].findByPk(id, options);

  if (!cible) {
    throw createHttpError("Commentaire introuvable.", 404);
  }

  let jour;

  if (type === "day") {
    jour = cible;
  } else if (type === "task") {
    jour = await work_day.findByPk(cible.workDayId, {
      transaction,
    });
  } else {
    const tache = await work_day_task.findByPk(cible.workDayTaskId, {
      transaction,
    });

    jour = tache && (await work_day.findByPk(tache.workDayId, { transaction }));
  }

  if (!jour) {
    throw createHttpError("Journée introuvable.", 404);
  }

  const proprietaire = Number(jour.accountId) === Number(req.user?.id);

  const responsable = ["administrateur", "coordonnateur"].includes(
    req.user?.role,
  );

  if (!proprietaire && !responsable) {
    throw createHttpError("Accès interdit.", 403);
  }

  if (modification && !proprietaire) {
    throw createHttpError("Seul l'employé peut modifier ses photos.", 403);
  }

  if (modification && jour.isSubmitted) {
    throw createHttpError("Journée déjà soumise.", 409);
  }

  if (modification && isFutureWorkDay(jour.date)) {
    throw createHttpError(
      "Impossible de modifier une journée dans le futur.",
      403,
    );
  }

  return { cible, type, id };
}

export async function ajouterImagesCommentaire(req, res, next) {
  const uploadedUrls = [];
  let committed = false;

  try {
    if (!req.files?.length) {
      throw createHttpError("Sélectionne au moins une image.", 400);
    }

    const extensions = req.files.map((file) => extensionImage(file.buffer));

    if (extensions.some((extension) => !extension)) {
      throw createHttpError("Formats acceptés : JPEG, PNG et WebP.", 400);
    }

    const mimeTypes = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };

    const images = await bd.transaction(async (transaction) => {
      const { cible, type, id } = await trouverCible(req, transaction, true);

      const existantes = Array.isArray(cible.commentImages)
        ? cible.commentImages
        : [];

      if (existantes.length + req.files.length > MAX_IMAGES) {
        throw createHttpError("Maximum 10 images par commentaire.", 422);
      }

      const nouvelles = [];

      for (let i = 0; i < req.files.length; i++) {
        const nom = `${randomUUID()}.${extensions[i]}`;

        const blob = await put(blobPath(type, id, nom), req.files[i].buffer, {
          access: "public",
          contentType: mimeTypes[extensions[i]],
          addRandomSuffix: false,
          token: process.env.BLOB_READ_WRITE_TOKEN,
        });

        uploadedUrls.push(blob.url);
        nouvelles.push(nom);
      }

      const resultat = [...existantes, ...nouvelles];

      await cible.update({ commentImages: resultat }, { transaction });

      return resultat;
    });

    committed = true;

    return res.status(201).json({
      message: "Images ajoutées.",
      data: { commentImages: images },
    });
  } catch (error) {
    if (!committed) {
      const cleanup = await Promise.allSettled(
        uploadedUrls.map((url) =>
          del(url, {
            token: process.env.BLOB_READ_WRITE_TOKEN,
          }),
        ),
      );

      for (const result of cleanup) {
        if (result.status === "rejected") {
          console.error("Échec du nettoyage d'une image Blob :", result.reason);
        }
      }
    }

    next(error);
  }
}

export async function lireImageCommentaire(req, res, next) {
  try {
    const { cible, type, id } = await trouverCible(req);

    const nom = req.params.nom;

    const images = Array.isArray(cible.commentImages)
      ? cible.commentImages
      : [];

    if (!IMAGE_NAME.test(nom) || !images.includes(nom)) {
      throw createHttpError("Image introuvable.", 404);
    }

    const result = await get(blobPath(type, id, nom), {
      access: "public",
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });

    if (!result || result.statusCode !== 200 || !result.stream) {
      throw createHttpError("Fichier introuvable.", 404);
    }

    const extension = nom.slice(nom.lastIndexOf("."));

    const mimeType = {
      ".jpg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    }[extension];

    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.type(mimeType);

    const stream = Readable.fromWeb(result.stream);

    stream.on("error", (error) => {
      if (res.headersSent) {
        res.destroy(error);
      } else {
        next(error);
      }
    });

    stream.pipe(res);
  } catch (error) {
    next(error);
  }
}
export async function supprimerImageCommentaire(req, res, next) {
  try {
    const nom = req.params.nom;

    if (!IMAGE_NAME.test(nom)) {
      throw createHttpError("Nom d'image invalide.", 400);
    }

    const { type, id, restantes } = await bd.transaction(
      async (transaction) => {
        const { cible, type, id } = await trouverCible(req, transaction, true);

        const images = Array.isArray(cible.commentImages)
          ? cible.commentImages
          : [];

        if (!images.includes(nom)) {
          throw createHttpError("Image introuvable.", 404);
        }

        const restantes = images.filter((image) => image !== nom);

        await cible.update({ commentImages: restantes }, { transaction });

        return { type, id, restantes };
      },
    );

    try {
      await del(blobPath(type, id, nom), {
        token: process.env.BLOB_READ_WRITE_TOKEN,
      });
    } catch (error) {
      console.error("Image orpheline à nettoyer dans Vercel Blob :", error);
    }

    return res.json({
      message: "Image supprimée.",
      data: { commentImages: restantes },
    });
  } catch (error) {
    next(error);
  }
}
