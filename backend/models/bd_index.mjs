import bd from "./bd.mjs";
import { Task } from "./task.mjs";
import TaskPoste from "./task_poste.mjs";
import { TaskImage } from "./task_image.mjs";
import { TaskDocument } from "./task_document.mjs";
import { TaskLink } from "./task_link.mjs";
import { occurrence_de_tache } from "./occurrence_de_tache.mjs";
import { sous_tache } from "./sous_taches.mjs";
import Poste from "./poste.mjs";
import Compte from "./compte.mjs";
import { task_priority } from "./task_priority.mjs";
import { work_day } from "./work_day.mjs";
import { work_day_task } from "./work_day_task.mjs";
import { work_day_sub_task } from "./work_day_sub_task.mjs";
import { work_week } from "./work_week.mjs";
import { JourneesActivite } from "./journees_activite.mjs";
import { planning_semaine } from "./planning_semaine.mjs";
import { printed_form } from "./printed_form.mjs";
import { form_scan } from "./form_scan.mjs";
import { form_scan_page } from "./form_scan_page.mjs";
import { form_scan_result } from "./form_scan_result.mjs";

Task.hasMany(TaskImage, {
  foreignKey: "taskId",
  as: "images",
  onDelete: "CASCADE",
});
TaskImage.belongsTo(Task, {
  foreignKey: "taskId",
  as: "task",
});

Task.hasMany(TaskDocument, {
  foreignKey: "taskId",
  as: "documents",
  onDelete: "CASCADE",
});
TaskDocument.belongsTo(Task, {
  foreignKey: "taskId",
  as: "task",
});

Task.hasMany(TaskLink, {
  foreignKey: "taskId",
  as: "externalLinks",
  onDelete: "CASCADE",
});
TaskLink.belongsTo(Task, {
  foreignKey: "taskId",
  as: "task",
});

task_priority.hasMany(Task, {
  foreignKey: "taskPriorityId",
  as: "tasks",
  onDelete: "SET NULL",
  onUpdate: "CASCADE",
});
Task.belongsTo(task_priority, {
  foreignKey: "taskPriorityId",
  as: "priority",
  onDelete: "SET NULL",
  onUpdate: "CASCADE",
});

Task.hasMany(occurrence_de_tache, {
  foreignKey: "tacheId",
  as: "occurrences",
  onDelete: "CASCADE",
});
occurrence_de_tache.belongsTo(Task, {
  foreignKey: "tacheId",
  as: "task",
});

Task.hasMany(sous_tache, {
  foreignKey: "tacheId",
  as: "sous_taches",
  onDelete: "CASCADE",
});
sous_tache.belongsTo(Task, {
  foreignKey: "tacheId",
  as: "task",
});

Poste.hasMany(Compte, {
  foreignKey: "posteId",
  as: "employes",
  onDelete: "SET NULL",
});
Compte.belongsTo(Poste, {
  foreignKey: "posteId",
  as: "poste",
});

Poste.belongsToMany(Task, {
  through: TaskPoste,
  foreignKey: "posteId",
  otherKey: "tacheId",
  as: "tasks",
});
Task.belongsToMany(Poste, {
  through: TaskPoste,
  foreignKey: "tacheId",
  otherKey: "posteId",
  as: "postes",
});

task_priority.hasMany(occurrence_de_tache, {
  foreignKey: "taskPriorityId",
  as: "occurrences",
  onDelete: "SET NULL",
  onUpdate: "CASCADE",
});

occurrence_de_tache.belongsTo(task_priority, {
  foreignKey: "taskPriorityId",
  as: "priority",
  onDelete: "SET NULL",
  onUpdate: "CASCADE",
});

Compte.hasMany(work_day, {
  foreignKey: "accountId",
  as: "workDays",
  onDelete: "CASCADE",
});
work_day.belongsTo(Compte, {
  foreignKey: "accountId",
  as: "account",
});

// Template hebdomadaire (1 compte : 0 ou 1 configuration, cle primaire compteId).
Compte.hasOne(JourneesActivite, {
  foreignKey: "compteId",
  as: "journeesActivite",
  onDelete: "CASCADE",
});
JourneesActivite.belongsTo(Compte, { foreignKey: "compteId", as: "compte" });

// Le poste du jour est indépendant du poste habituel du compte.
Poste.hasMany(work_day, {
  foreignKey: "posteId",
  as: "workDays",
  onDelete: "SET NULL",
});
work_day.belongsTo(Poste, { foreignKey: "posteId", as: "posteDuJour" });

// Template hebdomadaire (1 compte : 0 ou 1 configuration, cle primaire compteId).
Compte.hasOne(JourneesActivite, {
  foreignKey: "compteId",
  as: "journeesActivite",
  onDelete: "CASCADE",
});
JourneesActivite.belongsTo(Compte, { foreignKey: "compteId", as: "compte" });

// Le poste du jour est indépendant du poste habituel du compte.
Poste.hasMany(work_day, {
  foreignKey: "posteId",
  as: "workDays",
  onDelete: "SET NULL",
});
work_day.belongsTo(Poste, { foreignKey: "posteId", as: "posteDuJour" });

Compte.hasMany(work_week, {
  foreignKey: "accountId",
  as: "workWeeks",
  onDelete: "CASCADE",
});

work_week.belongsTo(Compte, {
  foreignKey: "accountId",
  as: "account",
});

work_week.hasMany(work_day, {
  foreignKey: "workWeekId",
  as: "workDays",
  onDelete: "CASCADE",
});

work_day.belongsTo(work_week, {
  foreignKey: "workWeekId",
  as: "workWeek",
});

work_day.hasMany(work_day_task, {
  foreignKey: "workDayId",
  as: "tasks",
  onDelete: "CASCADE",
});
work_day_task.belongsTo(work_day, {
  foreignKey: "workDayId",
  as: "workDay",
});

work_day_task.belongsTo(Task, {
  foreignKey: "taskId",
  as: "task",
});
Task.hasMany(work_day_task, {
  foreignKey: "taskId",
  as: "workDayTasks",
});

work_day_task.belongsTo(occurrence_de_tache, {
  foreignKey: "occurrenceId",
  as: "occurrence",
});
occurrence_de_tache.hasMany(work_day_task, {
  foreignKey: "occurrenceId",
  as: "workDayTasks",
});

work_day_task.hasMany(work_day_sub_task, {
  foreignKey: "workDayTaskId",
  as: "subTasks",
  onDelete: "CASCADE",
});
work_day_sub_task.belongsTo(work_day_task, {
  foreignKey: "workDayTaskId",
  as: "workDayTask",
});

work_day_sub_task.belongsTo(sous_tache, {
  foreignKey: "subTaskId",
  as: "subTask",
  onDelete: "RESTRICT",
});
sous_tache.hasMany(work_day_sub_task, {
  foreignKey: "subTaskId",
  as: "workDaySubTasks",
  onDelete: "RESTRICT",
});

work_day.hasMany(printed_form, {
  foreignKey: "workDayId",
  as: "printedForms",
  onDelete: "CASCADE",
});
printed_form.belongsTo(work_day, {
  foreignKey: "workDayId",
  as: "workDay",
});

Compte.hasMany(printed_form, {
  foreignKey: "accountId",
  as: "printedForms",
  onDelete: "CASCADE",
});
printed_form.belongsTo(Compte, {
  foreignKey: "accountId",
  as: "account",
});

printed_form.hasMany(form_scan, {
  foreignKey: "printedFormId",
  as: "scans",
  onDelete: "SET NULL",
});
form_scan.belongsTo(printed_form, {
  foreignKey: "printedFormId",
  as: "printedForm",
});

work_day.hasMany(form_scan, {
  foreignKey: "workDayId",
  as: "scans",
  onDelete: "SET NULL",
});
form_scan.belongsTo(work_day, {
  foreignKey: "workDayId",
  as: "workDay",
});

Compte.hasMany(form_scan, {
  foreignKey: "accountId",
  as: "formScans",
  onDelete: "CASCADE",
});
form_scan.belongsTo(Compte, {
  foreignKey: "accountId",
  as: "account",
});

form_scan.hasMany(form_scan_page, {
  foreignKey: "formScanId",
  as: "pages",
  onDelete: "CASCADE",
});
form_scan_page.belongsTo(form_scan, {
  foreignKey: "formScanId",
  as: "scan",
});

form_scan.hasMany(form_scan_result, {
  foreignKey: "formScanId",
  as: "results",
  onDelete: "CASCADE",
});
form_scan_result.belongsTo(form_scan, {
  foreignKey: "formScanId",
  as: "scan",
});

form_scan_page.hasMany(form_scan_result, {
  foreignKey: "formScanPageId",
  as: "results",
  onDelete: "CASCADE",
});
form_scan_result.belongsTo(form_scan_page, {
  foreignKey: "formScanPageId",
  as: "page",
});

let schemaEnsuredPromise = null;
const originalAuthenticate = bd.authenticate.bind(bd);

async function ensureTaskSchema() {
  await bd.query(
    'ALTER TABLE IF EXISTS "Tasks" ADD COLUMN IF NOT EXISTS "taskPriorityId" INTEGER REFERENCES "task_priorities" ("id") ON UPDATE CASCADE ON DELETE SET NULL;',
  );
  await bd.query(
    'ALTER TABLE IF EXISTS "occurrence_de_taches" ALTER COLUMN "taskPriorityId" DROP NOT NULL;',
  );
  await TaskDocument.sync();
  await TaskLink.sync();
  await printed_form.sync();
  await form_scan.sync();
  await form_scan_page.sync();
  await form_scan_result.sync();
}

bd.authenticate = async function (...args) {
  const result = await originalAuthenticate(...args);
  if (!schemaEnsuredPromise) {
    schemaEnsuredPromise = ensureTaskSchema().catch(() => {
      schemaEnsuredPromise = null;
    });
  }
  await schemaEnsuredPromise;
  return result;
};

export {
  Task,
  TaskImage,
  TaskDocument,
  TaskLink,
  Compte,
  Poste,
  TaskPoste,
  occurrence_de_tache,
  sous_tache,
  task_priority,
  work_day,
  work_day_task,
  work_day_sub_task,
  work_week,
  JourneesActivite,
  planning_semaine,
  printed_form,
  form_scan,
  form_scan_page,
  form_scan_result,
};
