import bcrypt from "bcrypt";
import {
  Compte,
  Task,
  TaskImage,
  TaskDocument,
  TaskLink,
  Poste,
  occurrence_de_tache,
  sous_tache,
  TaskPoste,
  task_priority,
  work_day,
  work_day_task,
  work_day_sub_task,
  JourneesActivite,
  planning_semaine,
} from "../models/bd_index.mjs";

let taskPrioritiesId = [];

async function deleteTables() {
  await planning_semaine.destroy({ where: {} });
  await work_day_sub_task.destroy({ where: {} });
  await work_day_task.destroy({ where: {} });
  await work_day.destroy({ where: {} });
  await TaskPoste.destroy({ where: {} });
  await occurrence_de_tache.destroy({ where: {} });
  await sous_tache.destroy({ where: {} });
  await TaskImage.destroy({ where: {} });
  await TaskDocument.destroy({ where: {} });
  await TaskLink.destroy({ where: {} });
  await JourneesActivite.destroy({ where: {} });
  await Compte.destroy({ where: {} });
  await Task.destroy({ where: {} });
  await Poste.destroy({ where: {} });
  await task_priority.destroy({ where: {} });
}

async function seedTaskPriorities() {
  taskPrioritiesId = [];

  let taskPriorities = [
    await task_priority.create({
      task_priority: "Important",
      weigth: 1,
    }),
    await task_priority.create({
      task_priority: "Normale",
      weigth: 2,
    }),
    await task_priority.create({
      task_priority: "Libre",
      weigth: 3,
    }),
  ];

  taskPriorities.map((task) => {
    taskPrioritiesId.push(task.id);
  });
}

/**

 *
 * @async
 * @param {*} req La requête envoyée par le frontend.
 * @param {*} res La réponse à retourner au backend.
 * @returns {*} Cette fonction ne retourne rien.
 */
const seedDatabase = async (req, res) => {
  try {
    await deleteTables();
    await seedTaskPriorities();

    const hashedPassword = await bcrypt.hash("Test1234!", 15);

    const posteEntretien = await Poste.create({
      nom: "Entretien",
      description: "Entretien ménager et maintenance du centre.",
    });

    const posteAppariteur = await Poste.create({
      nom: "Appariteur",
      description: "Surveillance et gestion des salles/locaux.",
    });

    const posteAntoine = await Poste.create({
      nom: "Préposé aux installations",
      description:
        "Responsable de la préparation, du rangement et de l'entretien des installations.",
    });

    await Compte.create({
      prenom: "Antoine",
      nom: "Beaudoin",
      courriel: "antoinebeaudoin@icloud.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAntoine.id,
    });

    await Compte.create({
      prenom: "Julien",
      nom: "Morel",
      courriel: "rebcoana@gmail.com",
      motDePasse: hashedPassword,
      role: "administrateur",
      IsArchived: false,
    });

    await Compte.create({
      prenom: "Moussa",
      nom: "Dembélé",
      courriel: "coordo@coordo.com",
      motDePasse: hashedPassword,
      role: "coordonnateur",
      IsArchived: false,
    });

    await Compte.create({
      prenom: "Romain",
      nom: "Bredy",
      courriel: "romain@agoratask.com",
      motDePasse: hashedPassword,
      role: "coordonnateur",
      IsArchived: false,
    });

    await Compte.create({
      prenom: "Clara",
      nom: "Côté",
      courriel: "clara@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Naomi",
      nom: "Tremblay",
      courriel: "naomi@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Zoé",
      nom: "Fortin",
      courriel: "zoe@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Mathieu",
      nom: "Gagné",
      courriel: "mathieu@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Brahim",
      nom: "Bouchard",
      courriel: "brahim@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Sheng",
      nom: "Ming",
      courriel: "shengming@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Colin",
      nom: "Giguère",
      courriel: "admin@admin.com",
      motDePasse: hashedPassword,
      role: "administrateur",
      IsArchived: false,
    });

    await Compte.create({
      prenom: "Philipe",
      nom: "Lavoie",
      courriel: "philipe@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Shelby",
      nom: "Côté",
      courriel: "shelby@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Audrée",
      nom: "Morin",
      courriel: "audree@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Léon",
      nom: "Simard",
      courriel: "leon@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteAppariteur.id,
    });

    await Compte.create({
      prenom: "Mónica",
      nom: "Desrosiers",
      courriel: "monica@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Stéphanie",
      nom: "Lachance",
      courriel: "stephanie@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    await Compte.create({
      prenom: "Sébastien",
      nom: "Roy",
      courriel: "sebastien@agoratask.com",
      motDePasse: hashedPassword,
      role: "personnel_de_terrain",
      IsArchived: false,
      posteId: posteEntretien.id,
    });

    const tachePiscine = await Task.create({
      title: "Entretien de la piscine",
      room: "Mini-piscine / Piscine",
      description: "Back wash et entretien des zones de piscine et vestiaires.",
      recurring: true,
      automaticAssignment: false,
      archived: false,
      taskPriorityId: taskPrioritiesId[1],
    });

    const tacheBoxe = await Task.create({
      title: "Nettoyage de la salle de boxe",
      room: "Salle de boxe",
      description: "Nettoyage des bandages et entretien de la salle de boxe.",
      recurring: true,
      automaticAssignment: false,
      archived: false,
      taskPriorityId: taskPrioritiesId[1],
    });

    const tacheAppariteur = await Task.create({
      title: "Tâches d'appariteur",
      room: "Centre",
      description:
        "Ouverture, fermeture, surveillance et préparation des salles selon l'horaire.",
      recurring: true,
      automaticAssignment: false,
      archived: false,
      taskPriorityId: taskPrioritiesId[1],
    });

    const tacheEntretienGeneral = await Task.create({
      title: "Entretien ménager général",
      room: "Centre",
      description:
        "Balayer, laver, vider les poubelles selon les grilles d'entretien.",
      recurring: true,
      automaticAssignment: false,
      archived: false,
      taskPriorityId: taskPrioritiesId[1],
    });

    const tacheESJM = await Task.create({
      title: "Entretien ESJM",
      room: "ESJM",
      description: "Entretien des locaux ESJM selon les grilles.",
      recurring: true,
      automaticAssignment: false,
      archived: false,
      taskPriorityId: taskPrioritiesId[1],
    });

    await TaskPoste.create({
      posteId: posteEntretien.id,
      tacheId: tachePiscine.id,
    });

    await TaskPoste.create({
      posteId: posteEntretien.id,
      tacheId: tacheBoxe.id,
    });

    await TaskPoste.create({
      posteId: posteEntretien.id,
      tacheId: tacheEntretienGeneral.id,
    });

    await TaskPoste.create({
      posteId: posteEntretien.id,
      tacheId: tacheESJM.id,
    });

    await TaskPoste.create({
      posteId: posteAppariteur.id,
      tacheId: tacheAppariteur.id,
    });

    const jours = [
      "lundi",
      "mardi",
      "mercredi",
      "jeudi",
      "vendredi",
      "samedi",
      "dimanche",
    ];

    for (const journee of jours) {
      await occurrence_de_tache.create({
        heureDebut: "19:00:00",
        heureFin: "20:00:00",
        journee,
        isRequired: true,
        tacheId: tachePiscine.id,
        taskPriorityId: taskPrioritiesId[1],
      });

      await occurrence_de_tache.create({
        heureDebut: "17:00:00",
        heureFin: "18:00:00",
        journee,
        isRequired: true,
        tacheId: tacheEntretienGeneral.id,
        taskPriorityId: taskPrioritiesId[1],
      });

      await occurrence_de_tache.create({
        heureDebut: "06:15:00",
        heureFin: "22:00:00",
        journee,
        isRequired: true,
        tacheId: tacheAppariteur.id,
        taskPriorityId: taskPrioritiesId[1],
      });

      await occurrence_de_tache.create({
        heureDebut: "16:00:00",
        heureFin: "18:00:00",
        journee,
        isRequired: true,
        tacheId: tacheESJM.id,
        taskPriorityId: taskPrioritiesId[1],
      });
    }

    // La tâche de boxe est prévue le mercredi.

    await occurrence_de_tache.create({
      heureDebut: "17:00:00",
      heureFin: "18:00:00",
      journee: "mercredi",
      isRequired: true,
      tacheId: tacheBoxe.id,
      taskPriorityId: taskPrioritiesId[1],
    });

    await sous_tache.create({
      tacheId: tachePiscine.id,
      titre: "Back wash",
      description: "Effectuer le back wash selon la procédure.",
    });

    await sous_tache.create({
      tacheId: tachePiscine.id,
      titre: "Nettoyer les vestiaires",
      description: "Nettoyer les vestiaires de la piscine.",
    });

    await sous_tache.create({
      tacheId: tacheBoxe.id,
      titre: "Nettoyer les bandages",
      description: "Nettoyer/ranger les bandages selon la procédure.",
    });

    await sous_tache.create({
      tacheId: tacheEntretienGeneral.id,
      titre: "Balayer le plancher",
      description: "Balayer les planchers des locaux assignés.",
    });

    await sous_tache.create({
      tacheId: tacheEntretienGeneral.id,
      titre: "Laver le plancher",
      description: "Laver les planchers.",
    });

    await sous_tache.create({
      tacheId: tacheEntretienGeneral.id,
      titre: "Vider les poubelles",
      description: "Vider et remplacer les sacs.",
    });

    res.status(200).json({
      message: "La base de données a été initialisée avec succès.",
    });
  } catch (e) {
    res.status(500).json({
      error: "Internal Server Error",
      message: e.message,
    });
  }
};

export { seedDatabase };
