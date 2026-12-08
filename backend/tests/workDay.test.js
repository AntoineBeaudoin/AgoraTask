import {
  describe,
  expect,
  it,
  beforeAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

import bd from "../models/bd.mjs";
import { put, get, del, __testBlobs } from "@vercel/blob";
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
vi.mock("@vercel/blob", () => {
  const blobs = new Map();

  const baseUrl = "https://tests.public.blob.vercel-storage.com/";

  return {
    __testBlobs: blobs,

    put: vi.fn(async (pathname, contents) => {
      blobs.set(pathname, Buffer.from(contents));

      return {
        url: `${baseUrl}${pathname}`,
      };
    }),

    get: vi.fn(async (pathname) => {
      const contents = blobs.get(pathname);

      if (!contents) return null;

      return {
        statusCode: 200,
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(contents));
            controller.close();
          },
        }),
      };
    }),

    del: vi.fn(async (urlOrPathname) => {
      const pathname = String(urlOrPathname).replace(baseUrl, "");

      blobs.delete(pathname);
    }),
  };
});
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

  function creerFausseJournee(id, accountId, date) {
    return {
      id,
      accountId,
      date,
      comment: null,
      commentImages: [],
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
          commentImages: this.commentImages,
          isSubmitted: this.isSubmitted,

          tasks: (this.tasks || []).map(function (task) {
            return {
              id: task.id,
              workDayId: task.workDayId,
              taskId: task.taskId,
              occurrenceId: task.occurrenceId,
              isCompleted: task.isCompleted,
              comment: task.comment,
              commentImages: task.commentImages,

              task: task.task?.toJSON ? task.task.toJSON() : task.task,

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
                  commentImages: sub.commentImages,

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
      commentImages: [],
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
      commentImages: [],

      update: vi.fn(async function (values) {
        Object.assign(this, values);
        return this;
      }),

      reload: vi.fn(async function () {
        return this;
      }),
    };
  }

  function configurerMocks() {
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

    vi.spyOn(work_day, "findByPk").mockImplementation(async function (id) {
      return (
        [day, autreDay].find(
          (item) => item && String(item.id) === String(id),
        ) ?? null
      );
    });

    vi.spyOn(work_day_task, "findByPk").mockImplementation(async function (id) {
      return (
        [dayTask, autreDay?.tasks?.[0]].find(
          (item) => item && String(item.id) === String(id),
        ) ?? null
      );
    });

    vi.spyOn(work_day_sub_task, "findByPk").mockImplementation(
      async function (id) {
        return (
          [daySubTask, autreDay?.tasks?.[0]?.subTasks?.[0]].find(
            (item) => item && String(item.id) === String(id),
          ) ?? null
        );
      },
    );

    vi.spyOn(work_day_task, "findAll").mockImplementation(
      async function (options) {
        return [dayTask, autreDay?.tasks?.[0]].filter(
          (item) =>
            item && String(item.workDayId) === String(options.where.workDayId),
        );
      },
    );

    vi.spyOn(work_day_task, "findOne").mockImplementation(
      async function (options) {
        return (
          [dayTask, autreDay?.tasks?.[0]].find(
            (item) =>
              item &&
              String(item.id) === String(options.where.id) &&
              String(item.workDayId) === String(options.where.workDayId),
          ) || null
        );
      },
    );

    vi.spyOn(work_day_sub_task, "findOne").mockImplementation(
      async function (options) {
        return (
          [daySubTask, autreDay?.tasks?.[0]?.subTasks?.[0]].find(
            (item) =>
              item &&
              String(item.id) === String(options.where.id) &&
              String(item.workDayTaskId) ===
                String(options.where.workDayTaskId),
          ) || null
        );
      },
    );

    vi.spyOn(bd, "transaction").mockImplementation(async function (callback) {
      return callback({ LOCK: { UPDATE: "UPDATE" } });
    });
  }

  beforeAll(async function () {
    await bd.authenticate();
  });

  beforeEach(async function () {
    __testBlobs.clear();

    vi.mocked(put).mockClear();
    vi.mocked(get).mockClear();
    vi.mocked(del).mockClear();
    await Compte.destroy({ where: { courriel: [EMAIL_EMPLOYE, EMAIL_AUTRE] } });
    await Task.destroy({ where: { title: TITRE_TACHE } });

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

    day = creerFausseJournee(1001, employe.id, DATE);
    autreDay = creerFausseJournee(1002, autreEmploye.id, DATE);

    dayTask = creerFausseTache(2001, day.id, tache, occurrence);

    daySubTask = creerFausseSousTache(3001, dayTask.id, sousTache);

    dayTask.subTasks.push(daySubTask);
    day.tasks = [dayTask];
    autreDay.tasks = [];

    configurerMocks();
  });

  afterEach(async function () {
    const imageRoot = fileURLToPath(
      new URL("../uploads/comments/__tests__/", import.meta.url),
    );
    for (const [type, instance] of [
      ["day", day],
      ["day", autreDay],
      ["task", dayTask],
      ["subtask", daySubTask],
    ]) {
      if (instance) {
        await rm(path.join(imageRoot, type, String(instance.id)), {
          recursive: true,
          force: true,
        });
      }
    }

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

  it("refuse une requête sans token", async function () {
    const response = await request(app).get("/api/work_day/mine?date=" + DATE);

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

  it("refuse de sauvegarder une journée future", async function () {
    await day.update({ date: "2099-01-01" });

    const response = await save(day.id, { comment: "À conserver" });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Impossible de sauvegarder une journée dans le futur.",
    );

    await day.reload();
    expect(day.comment).toBeNull();
  });

  it("refuse de soumettre une journée future", async function () {
    await day.update({ date: "2099-01-01" });

    const response = await submit(day.id, { comment: "À conserver" });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Impossible de soumettre une journée dans le futur.",
    );

    await day.reload();
    expect(day.isSubmitted).toBe(false);
  });

  it("refuse de modifier la journée d'un autre compte", async function () {
    const response = await save(autreDay.id, {
      comment: "Piraté",
    });

    expect(response.status).toBe(404);

    await autreDay.reload();

    expect(autreDay.comment).toBeNull();
  });

  describe("Images des commentaires - API work_day", function () {
    const PNG = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
      "base64",
    );

    function autorisation(compte) {
      return jwt.sign(
        { id: compte.id, role: compte.role },
        process.env.JWT_SECRET,
        { expiresIn: "1h" },
      );
    }

    function ajouterImages(
      type,
      id,
      fichiers = [{ nom: "preuve.png", contenu: PNG }],
      auth = token,
    ) {
      let requete = request(app)
        .post(`/api/work_day/images/${type}/${id}`)
        .set("Authorization", `Bearer ${auth}`);

      for (const fichier of fichiers) {
        requete = requete.attach("images", fichier.contenu, {
          filename: fichier.nom,
          contentType: fichier.mime ?? "image/png",
        });
      }

      return requete;
    }

    function lireImage(type, id, nom, auth = token) {
      return request(app)
        .get(`/api/work_day/images/${type}/${id}/${nom}`)
        .set("Authorization", `Bearer ${auth}`);
    }

    function supprimerImage(type, id, nom, auth = token) {
      return request(app)
        .delete(`/api/work_day/images/${type}/${id}/${nom}`)
        .set("Authorization", `Bearer ${auth}`);
    }

    it.each([
      ["journée", "day", () => day],
      ["tâche", "task", () => dayTask],
      ["sous-tâche", "subtask", () => daySubTask],
    ])(
      "ajoute, lit puis supprime une image du commentaire de %s",
      async function (_, type, cible) {
        const instance = cible();

        const ajout = await ajouterImages(type, instance.id);

        expect(ajout.status).toBe(201);
        expect(ajout.body.data.commentImages).toHaveLength(1);

        const [nom] = ajout.body.data.commentImages;
        expect(nom).toMatch(/^[0-9a-f-]{36}\.png$/);

        await instance.reload();
        expect(instance.commentImages).toEqual([nom]);

        const lecture = await lireImage(type, instance.id, nom);

        expect(lecture.status).toBe(200);
        expect(lecture.headers["content-type"]).toMatch(/^image\/png/);
        expect(lecture.headers["x-content-type-options"]).toBe("nosniff");
        expect(lecture.body).toEqual(PNG);

        const suppression = await supprimerImage(type, instance.id, nom);

        expect(suppression.status).toBe(200);
        expect(suppression.body.data.commentImages).toEqual([]);

        await instance.reload();
        expect(instance.commentImages).toEqual([]);

        const blobKey = `comments/${type}/${instance.id}/${nom}`;

        expect(__testBlobs.has(blobKey)).toBe(false);

        expect(del).toHaveBeenCalledWith(
          blobKey,
          expect.objectContaining({
            token: process.env.BLOB_READ_WRITE_TOKEN,
          }),
        );

        expect((await lireImage(type, instance.id, nom)).status).toBe(404);
      },
    );

    it("conserve plusieurs images et les retourne dans getMyDay", async function () {
      const fichiers = [
        { nom: "preuve1.png", contenu: PNG },
        { nom: "preuve2.png", contenu: PNG },
      ];

      const dayReponse = await ajouterImages("day", day.id, fichiers);
      const taskReponse = await ajouterImages("task", dayTask.id);
      const subReponse = await ajouterImages("subtask", daySubTask.id);

      expect(dayReponse.status).toBe(201);
      expect(dayReponse.body.data.commentImages).toHaveLength(2);
      expect(new Set(dayReponse.body.data.commentImages).size).toBe(2);

      expect(taskReponse.status).toBe(201);
      expect(subReponse.status).toBe(201);

      const resultat = await mine(DATE);

      expect(resultat.status).toBe(200);
      expect(resultat.body.data.commentImages).toEqual(
        dayReponse.body.data.commentImages,
      );
      expect(resultat.body.data.tasks[0].commentImages).toEqual(
        taskReponse.body.data.commentImages,
      );
      expect(resultat.body.data.tasks[0].subTasks[0].commentImages).toEqual(
        subReponse.body.data.commentImages,
      );
    });

    it("supprime une photo sans supprimer les autres", async function () {
      const ajout = await ajouterImages("task", dayTask.id, [
        { nom: "a.png", contenu: PNG },
        { nom: "b.png", contenu: PNG },
      ]);

      expect(ajout.status).toBe(201);

      const [premier, second] = ajout.body.data.commentImages;

      const suppression = await supprimerImage("task", dayTask.id, premier);

      expect(suppression.status).toBe(200);
      expect(suppression.body.data.commentImages).toEqual([second]);

      expect((await lireImage("task", dayTask.id, second)).status).toBe(200);
    });

    it("refuse un téléversement sans fichier", async function () {
      const reponse = await ajouterImages("task", dayTask.id, []);

      expect(reponse.status).toBe(400);

      await dayTask.reload();
      expect(dayTask.commentImages).toEqual([]);
    });

    it("refuse un contenu qui n'est pas une image", async function () {
      const reponse = await ajouterImages("task", dayTask.id, [
        {
          nom: "texte.txt",
          contenu: Buffer.from("Ce fichier n'est pas une image."),
          mime: "text/plain",
        },
      ]);

      expect(reponse.status).toBe(400);

      await dayTask.reload();
      expect(dayTask.commentImages).toEqual([]);
    });
    it("ne conserve aucune image si Vercel Blob échoue", async function () {
      vi.mocked(put).mockRejectedValueOnce(new Error("Blob indisponible"));

      const reponse = await ajouterImages("task", dayTask.id);

      expect(reponse.status).toBe(500);

      await dayTask.reload();

      expect(dayTask.commentImages).toEqual([]);
      expect(__testBlobs.size).toBe(0);
    });
    it("interdit les photos d'une journée future", async function () {
      await day.update({ date: "2099-01-01" });

      const reponse = await ajouterImages("day", day.id);

      expect(reponse.status).toBe(403);
      expect(put).not.toHaveBeenCalled();

      await day.reload();

      expect(day.commentImages).toEqual([]);
    });

    it("refuse une image de plus de 5 Mo", async function () {
      const reponse = await ajouterImages("day", day.id, [
        {
          nom: "trop-gros.png",
          contenu: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]),
        },
      ]);

      expect(reponse.status).toBe(413);
    });

    it("limite à cinq fichiers par requête", async function () {
      const fichiers = Array.from({ length: 6 }, (_, index) => ({
        nom: `photo-${index}.png`,
        contenu: PNG,
      }));

      const reponse = await ajouterImages("day", day.id, fichiers);

      expect(reponse.status).toBe(400);

      await day.reload();
      expect(day.commentImages).toEqual([]);
    });

    it("limite à dix images par commentaire", async function () {
      const fichiers = Array.from({ length: 5 }, (_, index) => ({
        nom: `photo-${index}.png`,
        contenu: PNG,
      }));

      expect((await ajouterImages("day", day.id, fichiers)).status).toBe(201);

      expect((await ajouterImages("day", day.id, fichiers)).status).toBe(201);

      const trop = await ajouterImages("day", day.id);

      expect(trop.status).toBe(422);

      await day.reload();
      expect(day.commentImages).toHaveLength(10);
    });
    it("envoie les images vers Vercel Blob", async function () {
      const reponse = await ajouterImages("task", dayTask.id);

      expect(reponse.status).toBe(201);

      const [nom] = reponse.body.data.commentImages;

      expect(put).toHaveBeenCalledWith(
        `comments/task/${dayTask.id}/${nom}`,
        PNG,
        expect.objectContaining({
          access: "public",
          contentType: "image/png",
          addRandomSuffix: false,
        }),
      );

      expect(__testBlobs.has(`comments/task/${dayTask.id}/${nom}`)).toBe(true);
    });

    it("requiert un token pour ajouter, lire ou supprimer", async function () {
      const ajout = await ajouterImages("day", day.id);

      expect(ajout.status).toBe(201);

      const [nom] = ajout.body.data.commentImages;
      const base = `/api/work_day/images/day/${day.id}`;

      expect(
        (await request(app).post(base).attach("images", PNG, "preuve.png"))
          .status,
      ).toBe(401);

      expect((await request(app).get(`${base}/${nom}`)).status).toBe(401);

      expect((await request(app).delete(`${base}/${nom}`)).status).toBe(401);
    });

    it("interdit à un autre employé l'accès aux images", async function () {
      const ajout = await ajouterImages("day", day.id);

      expect(ajout.status).toBe(201);

      const [nom] = ajout.body.data.commentImages;
      const autreToken = autorisation(autreEmploye);

      expect(
        (await ajouterImages("day", day.id, undefined, autreToken)).status,
      ).toBe(403);

      expect((await lireImage("day", day.id, nom, autreToken)).status).toBe(
        403,
      );

      expect(
        (await supprimerImage("day", day.id, nom, autreToken)).status,
      ).toBe(403);

      expect((await lireImage("day", day.id, nom)).status).toBe(200);
    });

    it("refuse un type, un identifiant ou un nom invalide", async function () {
      expect((await ajouterImages("inconnu", day.id)).status).toBe(400);

      expect((await ajouterImages("day", "xyz")).status).toBe(400);

      expect((await lireImage("day", day.id, "introuvable.jpg")).status).toBe(
        404,
      );

      expect(
        (await supprimerImage("day", day.id, "introuvable.jpg")).status,
      ).toBe(400);
    });

    it("refuse de modifier les photos d'une journée future", async function () {
      day.date = dateDemain();

      const response = await ajouterImages("day", day.id);
      expect(response.status).toBe(403);
      expect(day.commentImages).toEqual([]);
    });

    it("conserve les images après sauvegarde et soumission", async function () {
      const ajout = await ajouterImages("task", dayTask.id);

      expect(ajout.status).toBe(201);

      const [nom] = ajout.body.data.commentImages;

      const donnees = {
        comment: "Journée terminée",
        tasks: [
          {
            id: dayTask.id,
            comment: "Tâche effectuée",
            isCompleted: true,
            subTasks: [
              {
                id: daySubTask.id,
                comment: "Fait",
                isCompleted: true,
              },
            ],
          },
        ],
      };

      expect((await save(day.id, donnees)).status).toBe(200);

      expect((await submit(day.id, donnees)).status).toBe(200);

      await dayTask.reload();
      expect(dayTask.commentImages).toEqual([nom]);

      expect((await lireImage("task", dayTask.id, nom)).status).toBe(200);

      expect((await ajouterImages("task", dayTask.id)).status).toBe(409);

      expect((await supprimerImage("task", dayTask.id, nom)).status).toBe(409);

      await dayTask.reload();
      expect(dayTask.commentImages).toEqual([nom]);
    });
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
