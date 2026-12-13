<template>
  <main class="page">
    <header class="page-header">
      <div class="page-header__text">
        <h1>Gestion des utilisateurs</h1>

        <p>Gérez les comptes, les rôles et l'accès des employés.</p>
      </div>

      <div class="page-header__actions">
        <button class="btn btn-primary" @click="toggleCreateForm">
          {{ showCreateForm ? 'Fermer' : '+ Créer un compte' }}
        </button>
      </div>
    </header>

    <EditPasswordModal />

    <div v-if="showCreateForm" class="panel panel--padded mb-5">
      <div class="section-heading">
        <h2>Créer un compte</h2>

        <p>Ajoutez un nouvel utilisateur et attribuez-lui un rôle.</p>
      </div>

      <form class="create-user-form" @submit.prevent="createAccount">
        <div class="form-grid">
          <div class="form-field">
            <label for="prenom"> Prénom </label>

            <input id="prenom" v-model.trim="newUser.prenom" type="text" placeholder="Prénom"
              :class="{ 'input-error': createErrors.prenom }" />

            <span v-if="createErrors.prenom" class="field-error">
              {{ createErrors.prenom }}
            </span>
          </div>

          <div class="form-field">
            <label for="nom"> Nom </label>

            <input id="nom" v-model.trim="newUser.nom" type="text" placeholder="Nom"
              :class="{ 'input-error': createErrors.nom }" />

            <span v-if="createErrors.nom" class="field-error">
              {{ createErrors.nom }}
            </span>
          </div>

          <div class="form-field">
            <label for="courriel"> Courriel </label>

            <input id="courriel" v-model.trim="newUser.courriel" type="email" placeholder="utilisateur@exemple.com"
              :class="{ 'input-error': createErrors.courriel }" />

            <span v-if="createErrors.courriel" class="field-error">
              {{ createErrors.courriel }}
            </span>
          </div>

          <div class="form-field">
            <label for="role"> Rôle </label>

            <select id="role" v-model="newUser.role" :class="{ 'input-error': createErrors.role }">
              <option value="personnel_de_terrain">Personnel de terrain</option>

              <option value="coordonnateur">Coordonnateur</option>

              <option value="administrateur">Administrateur</option>
            </select>

            <span v-if="createErrors.role" class="field-error">
              {{ createErrors.role }}
            </span>
          </div>

          <div class="form-field form-field--full">
            <label for="mdp"> Mot de passe </label>

            <input id="mdp" v-model="newUser.mdp" type="password" placeholder="Mot de passe initial"
              :class="{ 'input-error': createErrors.mdp }" />

            <span v-if="createErrors.mdp" class="field-error">
              {{ createErrors.mdp }}
            </span>

            <span v-else class="field-hint">
              Minimum 8 caractères avec majuscule, minuscule, chiffre et caractère spécial.
            </span>
          </div>
        </div>

        <div v-if="createErrors.general" class="form-alert">
          {{ createErrors.general }}
        </div>

        <div class="form-actions">
          <button type="button" class="btn btn-outline-secondary" @click="toggleCreateForm">Annuler</button>

          <button type="submit" class="btn btn-primary">Créer le compte</button>
        </div>
      </form>
    </div>

    <div class="filter-tabs">
      <button class="filter-tab" :class="{ 'is-active': displayTitle === 'Employés actifs' }" @click="LoadUsers">
        Employés actifs
      </button>

      <button class="filter-tab" :class="{ 'is-active': displayTitle === 'Employés archivés' }" @click="ArchivedUsers">
        Employés archivés
      </button>

      <button class="filter-tab" :class="{ 'is-active': displayTitle === 'Tous les employés' }" @click="allUsers">
        Tous les employés
      </button>
    </div>

    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>{{ displayTitle }}</h2>

          <p class="panel-subtitle">
            Gérez les utilisateurs correspondant aux filtres sélectionnés.
          </p>
        </div>

        <div class="result-count">{{ displayedUsers.length }} résultat(s)</div>
      </div>

      <div class="panel-toolbar">
        <span class="filter-label"> Filtrer par rôle : </span>

        <button class="filter-chip" :class="{ 'is-active': displayedRole === 'all' }" @click="filterUsersByRole('all')">
          Tous
        </button>

        <button class="filter-chip" :class="{ 'is-active': displayedRole === 'administrateur' }"
          @click="filterUsersByRole('administrateur')">
          Administrateurs
        </button>

        <button class="filter-chip" :class="{ 'is-active': displayedRole === 'coordonnateur' }"
          @click="filterUsersByRole('coordonnateur')">
          Coordonnateurs
        </button>

        <button class="filter-chip" :class="{ 'is-active': displayedRole === 'personnel_de_terrain' }"
          @click="filterUsersByRole('personnel_de_terrain')">
          Personnel de terrain
        </button>
      </div>

      <div v-if="displayedUsers.length === 0" class="empty-state">
        Aucun employé ne correspond aux filtres sélectionnés.
      </div>

      <div v-else class="table-scroll">
        <table class="data-table data-table--wide">
          <thead>
            <tr>
              <th>Nom</th>
              <th>Prénom</th>
              <th>Courriel</th>
              <th>Mot de passe</th>
              <th>Rôle</th>
              <th>Poste</th>
              <th>Statut</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <template v-for="user in displayedUsers" :key="user.id">
              <tr :class="{ 'data-table__row--grouped': hasActivityRow(user) }">
                <td class="data-table__primary">
                  {{ user.nom }}
                </td>

                <td>
                  {{ user.prenom }}
                </td>

                <td class="data-table__muted">
                  {{ user.courriel }}
                </td>

                <td>
                  <div class="inline-controls">
                    <button class="btn btn-success btn-sm" @click="editPasswordUser(user.id)">
                      Modifier le mot de passe
                    </button>
                  </div>
                </td>

                <td>
                  <div class="inline-controls">
                    <select v-model="pendingRoles[user.id]" class="control control--compact"
                      :disabled="user.IsArchived || authStore.isConnectedUser(user.courriel) || savingUsers[user.id]"
                      @change="changerRole(user)">
                      <option value="administrateur">Administrateur</option>
                      <option value="coordonnateur">Coordonnateur</option>
                      <option value="personnel_de_terrain">Personnel de terrain</option>
                    </select>
                  </div>
                </td>

                <td>
                  <div class="inline-controls">
                    <select
                      v-if="user.role === 'personnel_de_terrain' || pendingRoles[user.id] === 'personnel_de_terrain'"
                      v-model="pendingPostes[user.id]" class="control control--compact"
                      :disabled="user.IsArchived || savingUsers[user.id]" @change="changerPoste(user)">
                      <option value="">Aucun Poste</option>

                      <option v-for="poste in displayedPostes" :key="poste.id" :value="String(poste.id)">
                        {{ poste.nom }}
                      </option>
                    </select>

                    <span v-else class="muted">Non-disponible</span>

                    <span v-if="saveErrors[user.id]" class="field-error" role="alert">
                      {{ saveErrors[user.id] }}
                    </span>
                  </div>
                </td>

                <td>
                  <span v-if="!user.IsArchived" class="status-badge status-badge--success"> Actif </span>

                  <span v-else class="status-badge"> Archivé </span>
                </td>

                <td>
                  <button v-if="!user.IsArchived" class="btn btn-outline-danger btn-sm" @click="userToArchive = user">
                    Archiver
                  </button>

                  <button v-else class="btn btn-outline-success btn-sm" @click="archiveUser(user.id, false)">
                    Réactiver
                  </button>
                </td>
              </tr>

              <tr v-if="hasActivityRow(user)" class="data-table__subrow">
                <td colspan="8">
                  <div class="activity-strip" role="group"
                    :aria-label="`Journées d'activité de ${user.prenom} ${user.nom}`">
                    <span class="activity-strip__label">Journées d'activité :</span>
                    <label v-for="jour in JOURS_ACTIVITE" :key="jour" class="activity-strip__day">
                      <input type="checkbox"
                        :checked="Boolean(planningStore.activites.value?.[Number(user.id)]?.[jour])"
                        :disabled="Boolean(savingUsers[user.id])" @change="changerJour(user, jour, $event)" />
                      <span>{{ jour.slice(0, 3).charAt(0).toUpperCase() + jour.slice(1, 3) }}</span>
                    </label>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>
    <div v-if="userToArchive" class="dialog-overlay" @click.self="userToArchive = null">
      <div class="dialog">
        <h2>Confirmer l'archivage</h2>
        <p>
          Voulez-vous vraiment archiver le compte de
          <strong>{{ userToArchive.prenom }} {{ userToArchive.nom }}</strong> ?
        </p>
        <div class="dialog-actions">
          <button class="btn btn-outline-secondary" @click="userToArchive = null">
            Annuler
          </button>
          <button class="btn btn-danger" @click="confirmArchiveUser">
            Archiver
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref } from 'vue'
import { onMounted, reactive } from 'vue'
import { useModalStore } from '@/stores/modalStore.js'
import EditPasswordModal from '@/components/users/EditPasswordModal.vue'
import { useAuthStore } from '@/stores/auth.js'
import { usePosteStore } from '@/stores/posteStore.js'
import { JOURS_ACTIVITE, joursVides, useEmployeePlanningStore } from '@/stores/employeePlanningStore.js'

const modalStore = useModalStore()
const authStore = useAuthStore()
const posteStore = usePosteStore()
const planningStore = useEmployeePlanningStore()

let displayTitle = ref('Employés actifs')
let displayedRole = ref('personnel_de_terrain')
let pendingRoles = ref({})
const pendingPostes = ref({})
const savingUsers = ref({})
const saveErrors = ref({})
const displayedUsers = ref([])
const loadedUsers = ref([])
const displayedPostes = ref([])
const userToArchive = ref(null)

onMounted(() => {
  LoadUsers()
  LoadPostes()
})

async function LoadPostes() {
  try {
    await posteStore.loadPostes('/poste/list', true, false)

    const postes = posteStore.postes
    displayedPostes.value = Array.isArray(postes) ? postes : []
  } catch (error) {
    console.error('Erreur lors du chargement des postes de travail :', error)
    displayedPostes.value = []
  }
}

async function LoadEmployeePostes(users) {
  await Promise.all(
    users.map(async (user) => {
      if (user.role === 'personnel_de_terrain') {
        user.posteId = await posteStore.getEmployeePosteId(user.id)
      } else {
        user.posteId = null
      }

      pendingPostes.value[user.id] = user.posteId == null ? '' : String(user.posteId)
    })
  )
}

async function LoadUsers() {
  displayTitle.value = 'Employés actifs'

  try {
    const data = await planningStore.listerComptes(false)

    loadedUsers.value = data

    await Promise.all([LoadEmployeePostes(loadedUsers.value), planningStore.chargerActivites()])

    ApplyRoleFilter()
  } catch (error) {
    console.error('Erreur lors du chargement des utilisateurs :', error)
  }
}

async function ArchivedUsers() {
  displayTitle.value = 'Employés archivés'

  try {
    const data = await planningStore.listerComptes(true)

    loadedUsers.value = data

    await Promise.all([LoadEmployeePostes(loadedUsers.value), planningStore.chargerActivites()])

    ApplyRoleFilter()
  } catch (error) {
    console.error('Erreur lors du chargement des utilisateurs :', error)
  }
}

async function allUsers() {
  displayTitle.value = 'Tous les employés'

  try {
    const data = await planningStore.listerComptes(null)

    loadedUsers.value = data

    await Promise.all([LoadEmployeePostes(loadedUsers.value), planningStore.chargerActivites()])

    ApplyRoleFilter()
  } catch (error) {
    console.error('Erreur lors du chargement des utilisateurs :', error)
  }
}

async function changerRole(user) {
  const id = Number(user.id)
  const role = pendingRoles.value[id]
  if (role === user.role) return
  savingUsers.value[id] = true
  saveErrors.value[id] = ''
  try {
    const resultat = await planningStore.modifierProfil(id, { role })
    user.role = resultat.role
    user.posteId = resultat.posteId
    pendingPostes.value[id] = resultat.posteId == null ? '' : String(resultat.posteId)
    ApplyRoleFilter()
  } catch (error) {
    pendingRoles.value[id] = user.role
    saveErrors.value[id] = error.message || 'Impossible de modifier le rôle.'
  } finally {
    savingUsers.value[id] = false
  }
}

async function changerPoste(user) {
  const id = Number(user.id)
  const ancien = user.posteId == null ? '' : String(user.posteId)
  const prochain = pendingPostes.value[id]
  if (prochain === ancien) return
  savingUsers.value[id] = true
  saveErrors.value[id] = ''
  try {
    const resultat = await planningStore.modifierProfil(id, {
      posteId: prochain === '' ? null : Number(prochain),
    })
    user.posteId = resultat.posteId
    pendingPostes.value[id] = resultat.posteId == null ? '' : String(resultat.posteId)
  } catch (error) {
    pendingPostes.value[id] = ancien
    saveErrors.value[id] = error.message || 'Impossible de modifier le poste.'
  } finally {
    savingUsers.value[id] = false
  }
}

async function changerJour(user, jour, evenement) {
  const valeur = evenement.target.checked
  const id = Number(user.id)
  if (savingUsers.value[id]) return
  const precedent = { ...joursVides(), ...planningStore.activites.value[id] }
  const prochain = { ...precedent, [jour]: valeur }
  savingUsers.value[id] = true
  saveErrors.value[id] = ''
  try {
    await planningStore.modifierActivite(id, prochain)
  } catch (error) {
    saveErrors.value[id] = error.message || "Impossible de modifier les journées d'activité."
    evenement.target.checked = precedent[jour]
  } finally {
    savingUsers.value[id] = false
  }
}

async function editPasswordUser(userId) {
  await modalStore.openEditPassword(userId)
}

async function archiveUser(userId, IsArchived) {
  planningStore
    .archiverCompte(userId, IsArchived)
    .then(() => {
      LoadUsers()
    })
    .catch((error) => {
      console.error("Erreur lors de l'archivage de l'utilisateur :", error)
    })
}

async function confirmArchiveUser() {
  if (!userToArchive.value) return

  const userId = userToArchive.value.id

  try {
    await planningStore.archiverCompte(userId, true)

    userToArchive.value = null

    await LoadUsers()
  } catch (error) {
    console.error("Erreur lors de l'archivage de l'utilisateur :", error)
  }
}

function ApplyRoleFilter() {
  if (displayedRole.value === 'all') {
    displayedUsers.value = loadedUsers.value
  } else {
    displayedUsers.value = loadedUsers.value.filter((user) => user.role === displayedRole.value)
  }

  loadedUsers.value.forEach((user) => {
    pendingRoles.value[user.id] = user.role
  })
}

function hasActivityRow(user) {
  return user.role === 'personnel_de_terrain' && !user.IsArchived
}

function filterUsersByRole(role) {
  displayedRole.value = role
  ApplyRoleFilter()
}

const showCreateForm = ref(false)

const newUser = ref({
  nom: '',
  prenom: '',
  courriel: '',
  mdp: '',
  role: 'personnel_de_terrain',
})

const createErrors = reactive({
  nom: '',
  prenom: '',
  courriel: '',
  mdp: '',
  role: '',
  general: '',
})

function resetCreateErrors() {
  createErrors.nom = ''
  createErrors.prenom = ''
  createErrors.courriel = ''
  createErrors.mdp = ''
  createErrors.role = ''
  createErrors.general = ''
}

function resetCreateForm() {
  newUser.value = {
    nom: '',
    prenom: '',
    courriel: '',
    mdp: '',
    role: 'personnel_de_terrain',
  }

  resetCreateErrors()
}

function toggleCreateForm() {
  showCreateForm.value = !showCreateForm.value

  if (!showCreateForm.value) {
    resetCreateForm()
  }
}

function validateCreateForm() {
  resetCreateErrors()

  let isValid = true

  if (!newUser.value.nom.trim()) {
    createErrors.nom = 'Le nom est requis.'
    isValid = false
  }

  if (!newUser.value.prenom.trim()) {
    createErrors.prenom = 'Le prénom est requis.'
    isValid = false
  }

  if (!newUser.value.courriel.trim()) {
    createErrors.courriel = 'Le courriel est requis.'
    isValid = false
  } else {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailRegex.test(newUser.value.courriel)) {
      createErrors.courriel = 'Veuillez entrer une adresse courriel valide.'
      isValid = false
    }
  }

  if (!newUser.value.mdp) {
    createErrors.mdp = 'Le mot de passe est requis.'
    isValid = false
  } else {
    const mdpRegex = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/

    if (!mdpRegex.test(newUser.value.mdp)) {
      createErrors.mdp =
        'Minimum 8 caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial.'
      isValid = false
    }
  }

  const rolesValides = ['administrateur', 'coordonnateur', 'personnel_de_terrain']

  if (!rolesValides.includes(newUser.value.role)) {
    createErrors.role = 'Veuillez sélectionner un rôle valide.'
    isValid = false
  }

  return isValid
}

function createAccount() {
  if (!validateCreateForm()) {
    return
  }

  planningStore
    .creerCompte({ ...newUser.value })
    .then((data) => {
      if (data.status !== 201) {
        createErrors.general = data.message
          ? `${data.status} : ${data.message}`
          : 'Impossible de créer le compte.'
        return
      }

      console.log('Compte créé :', data)

      resetCreateForm()
      LoadUsers()
      showCreateForm.value = false
    })
    .catch((error) => {
      console.error('Erreur lors de la création du compte :', error)
      createErrors.general = 'Une erreur est survenue lors de la création du compte.'
    })
}
</script>
