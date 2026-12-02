import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getEmployeEnService,
  getEmployeTaches,
  getHistoryDay,
} from "../controllers/historiqueController.mjs";

import {
  Compte,
  Task,
  occurrence_de_tache,
  sous_tache,
  work_day,
  work_day_task,
  work_day_sub_task,
} from "../models/bd_index.mjs";

// Simulation de Sequelize.
// Aucune connexion ni modification de PostgreSQL.
vi.mock("../models/bd_index.mjs", () => ({
  Compte: {
    findAll: vi.fn(),
  },
  Task: {},
  occurrence_de_tache: {},
  sous_tache: {},
  work_day: {
    findOne: vi.fn(),
  },
  work_day_task: {
    findAll: vi.fn(),
  },
  work_day_sub_task: {},
}));

const DATE = "2026-11-12";

function creerReponse() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
}

async function appeler(fonction, req) {
  const res = creerReponse();
  const next = vi.fn();

  await fonction(req, res, next);

  return { res, next };
}

function utilisateur(id = 7, role = "personnel_de_terrain") {
  return { id, role };
}

function jourHistorique() {
  return {
    id: 80,
    accountId: 7,
    date: DATE,
    isSubmitted: true,
    comment: "Fin de journée",
    commentImages: ["photo-jour.jpg"],
    tasks: [
      {
        id: 123,
        comment: "Tâche effectuée",
        commentImages: ["photo-tache.png"],
        task: {
          id: 42,
          title: "Entretien",
        },
        occurrence: {
          id: 19,
          heureDebut: "08:00:00",
          heureFin: "09:00:00",
        },
        subTasks: [
          {
            id: 456,
            comment: "Sous-tâche terminée",
            commentImages: ["photo-sous-tache.webp"],
            subTask: {
              id: 3,
              titre: "Nettoyer",
            },
          },
        ],
      },
    ],
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  Compte.findAll.mockResolvedValue([]);
  work_day_task.findAll.mockResolvedValue([]);
  work_day.findOne.mockResolvedValue(null);
});

// ==================================================
// GET EMPLOYE EN SERVICE
// ==================================================

describe("historiqueController - getEmployeEnService", () => {
  it("refuse une date absente", async () => {
    const { res, next } = await appeler(getEmployeEnService, { query: {} });

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );

    expect(Compte.findAll).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  it("refuse une date incorrecte", async () => {
    const { res, next } = await appeler(getEmployeEnService, {
      query: { date: "invalide" },
    });

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );

    expect(res.json).not.toHaveBeenCalled();
  });

  it("récupère les employés et leurs journées à la date demandée", async () => {
    const { res, next } = await appeler(getEmployeEnService, {
      query: { date: DATE },
    });

    expect(Compte.findAll).toHaveBeenCalledOnce();

    const options = Compte.findAll.mock.calls[0][0];

    expect(options.attributes).toEqual({
      exclude: ["motDePasse"],
    });

    expect(options.include).toEqual([
      expect.objectContaining({
        model: work_day,
        as: "workDays",
        required: true,
        where: { date: DATE },
        include: [
          expect.objectContaining({
            model: work_day_task,
            as: "tasks",
            attributes: ["id", "isCompleted"],
          }),
        ],
      }),
    ]);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [],
      }),
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("détecte les employés ayant des tâches non terminées", async () => {
    const donnees = [
      {
        id: 7,
        prenom: "Clara",
        workDays: [
          {
            tasks: [{ isCompleted: true }, { isCompleted: false }],
          },
        ],
      },
      {
        id: 8,
        prenom: "Naomi",
        workDays: [
          {
            tasks: [{ isCompleted: true }],
          },
        ],
      },
      {
        id: 9,
        prenom: "Antoine",
        workDays: [
          {
            tasks: [],
          },
        ],
      },
    ];

    Compte.findAll.mockResolvedValue(
      donnees.map((donnee) => ({
        toJSON: () => structuredClone(donnee),
      })),
    );

    const { res, next } = await appeler(getEmployeEnService, {
      query: { date: DATE },
    });

    const data = res.json.mock.calls[0][0].data;

    expect(data).toEqual([
      {
        id: 7,
        prenom: "Clara",
        aDesTachesNonTerminees: true,
      },
      {
        id: 8,
        prenom: "Naomi",
        aDesTachesNonTerminees: false,
      },
      {
        id: 9,
        prenom: "Antoine",
        aDesTachesNonTerminees: false,
      },
    ]);

    expect(next).not.toHaveBeenCalled();
  });

  it("transmet les erreurs de Sequelize", async () => {
    const erreur = new Error("PostgreSQL indisponible");

    Compte.findAll.mockRejectedValue(erreur);

    const { res, next } = await appeler(getEmployeEnService, {
      query: { date: DATE },
    });

    expect(next).toHaveBeenCalledWith(erreur);
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ==================================================
// GET EMPLOYE TACHES
// ==================================================

describe("historiqueController - getEmployeTaches", () => {
  function requete() {
    return {
      params: {
        compteId: "7",
      },
      query: {
        date: DATE,
      },
    };
  }

  it("refuse une date absente", async () => {
    const { res, next } = await appeler(getEmployeTaches, {
      params: { compteId: "7" },
      query: {},
    });

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );

    expect(work_day_task.findAll).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  it("filtre les tâches par employé et date", async () => {
    const { next } = await appeler(getEmployeTaches, requete());

    const options = work_day_task.findAll.mock.calls[0][0];

    expect(options.order).toEqual([["id", "ASC"]]);

    expect(options.include).toEqual([
      expect.objectContaining({
        model: work_day,
        as: "workDay",
        where: {
          accountId: "7",
          date: DATE,
        },
        attributes: [],
      }),
      expect.objectContaining({
        model: Task,
        as: "task",
      }),
      expect.objectContaining({
        model: occurrence_de_tache,
        as: "occurrence",
      }),
      expect.objectContaining({
        model: work_day_sub_task,
        as: "subTasks",
        include: [
          expect.objectContaining({
            model: sous_tache,
            as: "subTask",
          }),
        ],
      }),
    ]);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
      }),
    );
  });

  it("retourne 404 si aucune tâche n'existe", async () => {
    const { res, next } = await appeler(getEmployeTaches, requete());

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        message: "Employé introuvable.",
      }),
    );

    expect(res.json).not.toHaveBeenCalled();
  });

  it("retourne les tâches, commentaires, images et sous-tâches triées", async () => {
    work_day_task.findAll.mockResolvedValue([
      {
        id: 55,
        isCompleted: false,
        comment: "Travail à reprendre",
        commentImages: ["preuve-tache.png"],
        task: {
          id: 42,
          title: "Entretien",
        },
        occurrence: {
          toJSON: () => ({
            id: 19,
            heureDebut: "08:00:00",
          }),
        },
        subTasks: [
          {
            id: 9,
            subTaskId: 91,
            isCompleted: false,
            comment: "À revoir",
            commentImages: ["preuve-b.jpg"],
            subTask: {
              titre: "B",
              description: "B détail",
            },
          },
          {
            id: 2,
            subTaskId: 92,
            isCompleted: true,
            comment: "Fait",
            commentImages: ["preuve-a.webp"],
            subTask: {
              titre: "A",
              description: "A détail",
            },
          },
        ],
      },
    ]);

    const { res, next } = await appeler(getEmployeTaches, requete());

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 200,
        data: [
          expect.objectContaining({
            id: 55,
            commentaire: "Travail à reprendre",
            commentImages: ["preuve-tache.png"],
            isCompleted: false,
            occurrence_de_tache: {
              id: 19,
              heureDebut: "08:00:00",
              task: {
                id: 42,
                title: "Entretien",
              },
            },
            sous_taches: [
              expect.objectContaining({
                id: 92,
                titre: "A",
                SousTachesAFaire: {
                  isCompleted: true,
                  commentaire: "Fait",
                  commentImages: ["preuve-a.webp"],
                },
              }),
              expect.objectContaining({
                id: 91,
                titre: "B",
                SousTachesAFaire: {
                  isCompleted: false,
                  commentaire: "À revoir",
                  commentImages: ["preuve-b.jpg"],
                },
              }),
            ],
          }),
        ],
      }),
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("accepte une tâche sans occurrence ni sous-tâche", async () => {
    work_day_task.findAll.mockResolvedValue([
      {
        id: 3,
        isCompleted: true,
        comment: null,
        task: {
          id: 10,
          title: "Urgence",
        },
        occurrence: null,
        subTasks: [],
      },
    ]);

    const { res, next } = await appeler(getEmployeTaches, requete());

    expect(res.json.mock.calls[0][0].data[0]).toMatchObject({
      occurrence_de_tache: {
        task: { id: 10 },
      },
      sous_taches: [],
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("transmet les erreurs de consultation", async () => {
    const erreur = new Error("Erreur de requête");

    work_day_task.findAll.mockRejectedValue(erreur);

    const { res, next } = await appeler(getEmployeTaches, requete());

    expect(next).toHaveBeenCalledWith(erreur);
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ==================================================
// GET HISTORY DAY
// ==================================================

describe("historiqueController - getHistoryDay", () => {
  function requete(compteId = "7", user = utilisateur()) {
    return {
      params: { compteId },
      query: { date: DATE },
      user,
    };
  }

  it("refuse une date absente", async () => {
    const req = requete();
    req.query = {};

    const { next, res } = await appeler(getHistoryDay, req);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );

    expect(work_day.findOne).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  it.each(["0", "-2", "abc", "1.5"])(
    "refuse un compteId invalide (%s)",
    async (id) => {
      const { next, res } = await appeler(getHistoryDay, requete(id));

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(work_day.findOne).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    },
  );

  it("interdit à un employé de consulter la journée d'un autre", async () => {
    const { next, res } = await appeler(
      getHistoryDay,
      requete("8", utilisateur(7, "personnel_de_terrain")),
    );

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
      }),
    );

    expect(work_day.findOne).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  it("autorise un employé à consulter sa journée soumise", async () => {
    const valeur = jourHistorique();

    work_day.findOne.mockResolvedValue({
      toJSON: () => valeur,
    });

    const { res, next } = await appeler(getHistoryDay, requete());

    expect(work_day.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          accountId: 7,
          date: DATE,
          isSubmitted: true,
        },
        include: [
          expect.objectContaining({
            model: work_day_task,
            as: "tasks",
            include: [
              expect.objectContaining({
                model: Task,
                as: "task",
              }),
              expect.objectContaining({
                model: occurrence_de_tache,
                as: "occurrence",
              }),
              expect.objectContaining({
                model: work_day_sub_task,
                as: "subTasks",
                include: [
                  expect.objectContaining({
                    model: sous_tache,
                    as: "subTask",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );

    expect(res.json).toHaveBeenCalledWith({
      status: 200,
      data: valeur,
    });

    expect(next).not.toHaveBeenCalled();
  });

  it.each(["administrateur", "coordonnateur"])(
    "autorise un %s à consulter la journée d'un employé",
    async (role) => {
      work_day.findOne.mockResolvedValue({
        toJSON: () => jourHistorique(),
      });

      const { res, next } = await appeler(
        getHistoryDay,
        requete("7", utilisateur(99, role)),
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 200,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    },
  );

  it("renvoie les commentaires et images aux trois niveaux", async () => {
    work_day.findOne.mockResolvedValue({
      toJSON: jourHistorique,
    });

    const { res, next } = await appeler(getHistoryDay, requete());

    const data = res.json.mock.calls[0][0].data;

    expect(data).toMatchObject({
      comment: "Fin de journée",
      commentImages: ["photo-jour.jpg"],
      tasks: [
        {
          comment: "Tâche effectuée",
          commentImages: ["photo-tache.png"],
          subTasks: [
            {
              comment: "Sous-tâche terminée",
              commentImages: ["photo-sous-tache.webp"],
            },
          ],
        },
      ],
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("retourne 404 si la journée soumise n'existe pas", async () => {
    const { next, res } = await appeler(getHistoryDay, requete());

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
      }),
    );

    expect(res.json).not.toHaveBeenCalled();
  });

  it("transmet une erreur lors de la lecture de l'historique", async () => {
    const erreur = new Error("Lecture impossible");

    work_day.findOne.mockRejectedValue(erreur);

    const { next, res } = await appeler(getHistoryDay, requete());

    expect(next).toHaveBeenCalledWith(erreur);
    expect(res.json).not.toHaveBeenCalled();
  });
});
