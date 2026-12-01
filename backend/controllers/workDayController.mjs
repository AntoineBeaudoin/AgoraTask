import bd from "../models/bd.mjs";
import {
  Task,
  occurrence_de_tache,
  sous_tache,
  work_day,
  work_day_task,
  work_day_sub_task,
} from "../models/bd_index.mjs";
import { validerDate } from "../utils/dateHelpers.mjs";
import { createHttpError } from "../utils/taskHelpers.mjs";

function cleanComment(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, 1000);
  return text === "" ? null : text;
}

function isFutureWorkDay(date) {
  const now = new Date();

  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  return date > today;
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