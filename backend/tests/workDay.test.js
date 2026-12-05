
import {
  describe,
  expect,
  it,
  beforeAll,
  beforeEach,
  afterEach,
} from "vitest";
import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

import bd from "../models/bd.mjs";
import {
  Compte,
  Task,
  occurrence_de_tache,
  sous_tache,
  task_priority,
  work_day,
  work_day_task,
  work_day_sub_task,
} from "../models/bd_index.mjs";

import app from "../app.mjs";

describe("Tests en lien avec les journées de travail", function () {
  const DATE = "2026-11-12";
  const RUN_ID = randomUUID();

  const EMAIL_EMPLOYE = `employe.work_day.${RUN_ID}@example.com`;
  const EMAIL_AUTRE = `autre.work_day.${RUN_ID}@example.com`;
  const TITRE_TACHE = `Vitest tâche journée ${RUN_ID}`;

  let employe, autreEmploye, token;
  let tache, priorite, occurrence, sousTache;
  let day, autreDay, dayTask, daySubTask;

  function mine(date) {
    return request(app)
      .get("/api/work_day/mine" + (date ? "?date=" + date : ""))
      .set("Authorization", "Bearer " + token);
  }

  function dateDemain() {
    const date = new Date();
    date.setDate(date.getDate() + 1);

    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }

  async function submit(id, body = {}) {
    return request(app)
      .post(`/api/work_day/submit/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send(body);
  }

  function save(id, body) {
    return request(app)
      .patch("/api/work_day/" + id)
      .set("Authorization", "Bearer " + token)
      .send(body);
  }

  // ---------------------------------------------------------
  // Création des fausses instances Sequelize
  // ---------------------------------------------------------

  function creerFausseJournee(id, accountId, date) {
    return {
      id,
      accountId,
      date,
      comment: null,
      isSubmitted: false,

      update: vi.fn(async function (values) {
        Object.assign(this, values);
        return this;
      }),

      reload: vi.fn(async function () {
        return this;
      }),

      toJSON: function () {
        return {
          id: this.id,
          accountId: this.accountId,
          date: this.date,
          comment: this.comment,
          isSubmitted: this.isSubmitted,

          tasks: (this.tasks || []).map(function (task) {
            return {
              id: task.id,
              workDayId: task.workDayId,
              taskId: task.taskId,
              occurrenceId: task.occurrenceId,
              isCompleted: task.isCompleted,
              comment: task.comment,

              task: task.task?.toJSON
                ? task.task.toJSON()
                : task.task,

              occurrence: task.occurrence?.toJSON
                ? task.occurrence.toJSON()
                : task.occurrence,

              subTasks: (task.subTasks || []).map(function (sub) {
                return {
                  id: sub.id,
                  workDayTaskId: sub.workDayTaskId,
                  subTaskId: sub.subTaskId,
                  isCompleted: sub.isCompleted,
                  comment: sub.comment,

                  subTask: sub.subTask?.toJSON
                    ? sub.subTask.toJSON()
                    : sub.subTask,
                };
              }),
            };
          }),
        };
      },
    };
  }

  function creerFausseTache(id, workDayId, task, occurrence) {
    return {
      id,
      workDayId,
      taskId: task.id,
      occurrenceId: occurrence.id,
      task,
      occurrence,
      isCompleted: false,
      comment: null,
      subTasks: [],

      update: vi.fn(async function (values) {
        Object.assign(this, values);
        return this;
      }),

      reload: vi.fn(async function () {
        return this;
      }),
    };
  }

  function creerFausseSousTache(id, workDayTaskId, subTask) {
    return {
      id,
      workDayTaskId,
      subTaskId: subTask.id,
      subTask,
      isCompleted: false,
      comment: null,

      update: vi.fn(async function (values) {
        Object.assign(this, values);
        return this;
      }),

      reload: vi.fn(async function () {
        return this;
      }),
    };
  }

  // ---------------------------------------------------------
  // Configuration des mocks
  // ---------------------------------------------------------

  function configurerMocks() {
    // Recherche d'une journée par date ou par identifiant.
    vi.spyOn(work_day, "findOne").mockImplementation(async function (options) {
      const where = options.where;

      if (where.date !== undefined) {
        return (
          [day, autreDay].find(
            (item) =>
              item &&
              String(item.accountId) === String(where.accountId) &&
              item.date === where.date,
          ) || null
        );
      }

      if (where.id !== undefined) {
        return (
          [day, autreDay].find(
            (item) =>
              item &&
              String(item.id) === String(where.id) &&
              String(item.accountId) === String(where.accountId),
          ) || null
        );
      }

      return null;
    });

    // Récupération des tâches associées à une journée.
    vi.spyOn(work_day_task, "findAll").mockImplementation(async function (options) {
      return [dayTask, autreDay?.tasks?.[0]].filter(
        (item) =>
          item &&
          String(item.workDayId) === String(options.where.workDayId),
      );
    });

    // Récupération d'une tâche précise.
    vi.spyOn(work_day_task, "findOne").mockImplementation(async function (options) {
      return (
        [dayTask, autreDay?.tasks?.[0]].find(
          (item) =>
            item &&
            String(item.id) === String(options.where.id) &&
            String(item.workDayId) === String(options.where.workDayId),
        ) || null
      );
    });

    // Récupération d'une sous-tâche précise.
    vi.spyOn(work_day_sub_task, "findOne").mockImplementation(async function (options) {
      return (
        [daySubTask, autreDay?.tasks?.[0]?.subTasks?.[0]].find(
          (item) =>
            item &&
            String(item.id) === String(options.where.id) &&
            String(item.workDayTaskId) === String(options.where.workDayTaskId),
        ) || null
      );
    });

    // Les transactions exécutent directement leur callback.
    vi.spyOn(bd, "transaction").mockImplementation(async function (callback) {
      return callback({});
    });
  }

  // ---------------------------------------------------------
  // Préparation des tests
  // ---------------------------------------------------------

  beforeAll(async function () {
    await bd.authenticate();
  });

  beforeEach(async function () {
    // Nettoyage des éventuelles données précédentes.
    await Compte.destroy({
      where: { courriel: [EMAIL_EMPLOYE, EMAIL_AUTRE] },
    });

    await Task.destroy({
      where: { title: TITRE_TACHE },
    });

    employe = await Compte.create({
      prenom: "Jean",
      nom: "Test",
      courriel: EMAIL_EMPLOYE,
      motDePasse: "password123",
    });

    autreEmploye = await Compte.create({
      prenom: "Marie",
      nom: "Test",
      courriel: EMAIL_AUTRE,
      motDePasse: "password123",
    });

    token = jwt.sign(
      { id: employe.id, role: employe.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );

    tache = await Task.create({
      title: TITRE_TACHE,
      room: "A-101",
    });

    priorite = await task_priority.create({
      task_priority: "Normale",
      weigth: 2,
    });

    occurrence = await occurrence_de_tache.create({
      tacheId: tache.id,
      journee: "lundi",
      heureDebut: "08:00",
      heureFin: "09:00",
      taskPriorityId: priorite.id,
    });

    sousTache = await sous_tache.create({
      tacheId: tache.id,
      titre: "Vitest sous-tâche",
    });

    // Création des journées simulées.
    day = creerFausseJournee(1001, employe.id, DATE);
    autreDay = creerFausseJournee(1002, autreEmploye.id, DATE);

    // Création de la tâche et de sa sous-tâche simulées.
    dayTask = creerFausseTache(2001, day.id, tache, occurrence);

    daySubTask = creerFausseSousTache(
      3001,
      dayTask.id,
      sousTache,
    );

    dayTask.subTasks.push(daySubTask);
    day.tasks = [dayTask];
    autreDay.tasks = [];

    configurerMocks();
  });

  // ---------------------------------------------------------
  // Nettoyage après chaque test
  // ---------------------------------------------------------

  afterEach(async function () {
    vi.restoreAllMocks();

    if (sousTache) {
      await sous_tache.destroy({
        where: { id: sousTache.id },
      });
    }

    if (occurrence) {
      await occurrence_de_tache.destroy({
        where: { id: occurrence.id },
      });
    }

    if (priorite) {
      await task_priority.destroy({
        where: { id: priorite.id },
      });
    }

    if (tache) {
      await Task.destroy({
        where: { id: tache.id },
      });
    }

    const compteIds = [employe, autreEmploye]
      .filter(Boolean)
      .map((compte) => compte.id);

    if (compteIds.length > 0) {
      await Compte.destroy({
        where: { id: compteIds },
      });
    }

    employe = undefined;
    autreEmploye = undefined;
    token = undefined;

    tache = undefined;
    priorite = undefined;
    occurrence = undefined;
    sousTache = undefined;

    day = undefined;
    autreDay = undefined;
    dayTask = undefined;
    daySubTask = undefined;
  });

  // ---------------------------------------------------------
  // Tests
  // ---------------------------------------------------------

  it("refuse une requête sans token", async function () {
    const response = await request(app).get(
      "/api/work_day/mine?date=" + DATE,
    );

    expect(response.status).toBe(401);
  });

  it("refuse une requête sans date valide", async function () {
    const response = await mine();

    expect(response.status).toBe(400);
  });

  it("retourne 404 quand il n'y a pas de journée pour cette date", async function () {
    const response = await mine("2026-01-01");

    expect(response.status).toBe(404);
  });

  it("retourne la journée avec les trois niveaux de commentaires", async function () {
    await day.update({ comment: "Note du jour" });
    await dayTask.update({ comment: "Note de tâche" });
    await daySubTask.update({ comment: "Note de sous-tâche" });

    const response = await mine(DATE);

    expect(response.status).toBe(200);
    expect(response.body.data.comment).toBe("Note du jour");

    expect(response.body.data.tasks).toHaveLength(1);
    expect(response.body.data.tasks[0].comment).toBe("Note de tâche");

    expect(response.body.data.tasks[0].subTasks[0].comment).toBe(
      "Note de sous-tâche",
    );
  });

  it("enregistre la progression et les commentaires des trois niveaux", async function () {
    const response = await save(day.id, {
      comment: "  Journée calme  ",
      tasks: [
        {
          id: dayTask.id,
          isCompleted: true,
          comment: "Fait",
          subTasks: [
            {
              id: daySubTask.id,
              isCompleted: true,
              comment: "Filtre changé",
            },
          ],
        },
      ],
    });

    expect(response.status).toBe(200);

    await day.reload();
    await dayTask.reload();
    await daySubTask.reload();

    expect(day.comment).toBe("Journée calme");

    expect(dayTask.isCompleted).toBe(true);
    expect(dayTask.comment).toBe("Fait");

    expect(daySubTask.isCompleted).toBe(true);
    expect(daySubTask.comment).toBe("Filtre changé");
  });

  it("ne supprime pas un commentaire absent de la requête", async function () {
    await dayTask.update({ comment: "À garder" });

    await save(day.id, {
      tasks: [
        {
          id: dayTask.id,
          isCompleted: true,
        },
      ],
    });

    await dayTask.reload();

    expect(dayTask.isCompleted).toBe(true);
    expect(dayTask.comment).toBe("À garder");
  });

  it("refuse les modifications après la soumission", async function () {
    const submitted = await submit(day.id, {
      tasks: [
        {
          id: dayTask.id,
          isCompleted: true,
          subTasks: [
            {
              id: daySubTask.id,
              isCompleted: true,
            },
          ],
        },
      ],
    });

    expect(submitted.status).toBe(200);

    await day.reload();

    expect(day.isSubmitted).toBe(true);

    const late = await save(day.id, {
      comment: "Trop tard",
    });

    expect(late.status).toBe(409);

    await day.reload();

    expect(day.comment).toBeNull();
  });

  it("refuse de modifier la journée d'un autre compte", async function () {
    const response = await save(autreDay.id, {
      comment: "Piraté",
    });

    expect(response.status).toBe(404);

    await autreDay.reload();

    expect(autreDay.comment).toBeNull();
  });

  it("refuse de sauvegarder une journée de travail dans le futur", async function () {
    day.date = dateDemain();

    const response = await save(day.id, {
      comment: "Tentative de sauvegarde",
      tasks: [
        {
          id: dayTask.id,
          isCompleted: true,
          comment: "Terminé",
        },
      ],
    });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Impossible de sauvegarder une journée dans le futur.",
    );

    expect(day.comment).toBeNull();
    expect(dayTask.isCompleted).toBe(false);
    expect(dayTask.comment).toBeNull();
  });

  it("refuse de soumettre une journée de travail dans le futur", async function () {
    day.date = dateDemain();

    const response = await submit(day.id, {
      comment: "Tentative de soumission",
      tasks: [
        {
          id: dayTask.id,
          isCompleted: true,
          comment: "Terminé",
          subTasks: [
            {
              id: daySubTask.id,
              isCompleted: true,
              comment: "Terminé",
            },
          ],
        },
      ],
    });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Impossible de soumettre une journée dans le futur.",
    );

    expect(day.isSubmitted).toBe(false);
    expect(day.comment).toBeNull();

    expect(dayTask.isCompleted).toBe(false);
    expect(daySubTask.isCompleted).toBe(false);
  });
});