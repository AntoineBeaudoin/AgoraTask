<template>
  <section class="container">
    <h1>Gestion de tâches administrative</h1>
    <button @click="addTask" data-target="#taskModal" class="btn btn-primary mx-auto m-3">
      Ajouter une tâche
    </button>
    <button @click="managePriorities" data-target="#taskPriorityModal"
      class="btn btn-outline-secondary mx-auto m-3 ms-3">
      Gérer les priorités
    </button>
    <TaskModal />
    <TaskPriorityModal />
    <TaskDescriptionModal />

    <div class="input-group mb-3">
      <input v-model="motCle" type="text" class="form-control" placeholder="Rechercher une tâche"
        @keyup.enter="filterTasks" />
    </div>

    <div v-if="tasksDisplayed?.length != 0">
      <div v-for="task in tasksDisplayed" :key="task.id" class="card mb-3 shadow-sm">
        <div class="card-body">
          <h2 class="card-title h4 mb-2 text-break">{{ task.title }}</h2>
          <p class="card-text text-secondary mb-3 text-break">{{ task.description }}</p>
          <div class="d-flex flex-wrap gap-2">
            <button @click="updateTask(task.id)" class="btn btn-primary">Modifier la tâche</button>
            <button @click="duplicateTask(task.id)" v-bind:id="task.id"
              class="btn btn-outline-secondary">Dupliquer</button>
            <button @click="taskToDelete = task" class="btn btn-danger">Supprimer</button>
            <button @click="taskDetails(task.id)" class="btn btn-info">Détails</button>
          </div>
        </div>
      </div>
    </div>
    <p v-else class="text-center text-muted">Aucune tâche ne correspond à votre recherche.</p>
    <div v-if="taskToDelete" class="dialog-overlay" @click.self="taskToDelete = null">
      <div class="dialog">
        <h2>Confirmer la suppression</h2>
        <p>
          Voulez-vous vraiment supprimer la tâche
          <strong>{{ taskToDelete.title }}</strong> ?
        </p>
        <div class="dialog-actions">
          <button class="btn btn-outline-secondary" @click="taskToDelete = null">
            Annuler
          </button>
          <button class="btn btn-danger" @click="confirmDeleteTask">
            Supprimer
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { useModalStore } from '@/stores/modalStore'
import { useTaskStore } from '@/stores/taskStore'
import TaskModal from '@/components/tasks/TaskModal.vue'
import TaskPriorityModal from '@/components/tasks/TaskPriorityModal.vue'
import TaskDescriptionModal from '@/components/tasks/TaskDescriptionModal.vue';
import { onMounted, ref, watch } from 'vue'
import { switchIsButtonActiveById } from '@/utils/dom-manipulation'

const taskStore = useTaskStore()
const modalStore = useModalStore()
let motCle = ref('')
let tasksDisplayed = ref([])
const taskToDelete = ref(null)

watch(motCle, () => {
  filterTasks()
})

function filterTasks() {
  if (motCle.value.trim() !== '') {
    tasksDisplayed.value = taskStore.tasks.filter((task) =>
      task.title.toLowerCase().includes(motCle.value.toLowerCase()),
    )
  } else {
    tasksDisplayed.value = taskStore.tasks
  }
}

onMounted(async () => {
  await taskStore.loadTasks()
  tasksDisplayed.value = taskStore.tasks
})

async function confirmDeleteTask() {
  if (!taskToDelete.value) return;

  const taskId = taskToDelete.value.id;

  try {
    await taskStore.deleteTask(taskId);

    taskToDelete.value = null;

    filterTasks();
  } catch (error) {
    console.error("Erreur lors de la suppression de la tâche :", error);
  }
}

async function updateTask(id) {
  let theTask = await taskStore.getTaskById(id)
  modalStore.openEditTask(theTask)
}

async function duplicateTask(id) {
  switchIsButtonActiveById(id)
  await taskStore.duplicateTask(id)
  switchIsButtonActiveById(id)
}

async function addTask() {
  modalStore.openAddTask();
}

async function managePriorities() {
  modalStore.openTaskPriorityModal();
}

async function taskDetails(id) {
  const observableTask = await taskStore.getTaskById(id);
  modalStore.openTaskDescription(observableTask);
}
</script>
