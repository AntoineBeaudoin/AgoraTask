# AgoraTask

![CI Status](https://github.com/what128/CONCEPTION_TP2_ANTOINE_JULIEN_JUSTIN/actions/workflows/ci.yml/badge.svg)

Fait par MAJE++

AgoraTask est une application complète de gestion des tâches, des employés et des horaires de travail. Elle permet aux coordonnateurs et aux administrateurs de définir des postes, des tâches avec priorités, occurrences, sous-tâches et pièces jointes, de générer des plans de travail hebdomadaires et quotidiens, ainsi que d'imprimer et de numériser des feuilles de tâches papier avec traitement par code QR et OCR/OMR.

## Application hébergée

- **Application Web (GitHub Pages) :** [https://antoinebeaudoin.github.io/AgoraTask/](https://antoinebeaudoin.github.io/AgoraTask/)
- **API Backend :** Déployée sur Vercel via GitHub Actions (`.github/workflows/cd.yml`).

---

## Stack technologique

### Frontend (`frontend/agora_frontend`)
- **Framework et Build :** Vue 3 (`^3.5.40`), Vite (`^8.3.8`)
- **Routage et Gestion d'état :** Vue Router (`^5.2.0`), Pinia (`^4.0.2`)
- **Interface et Styles :** Bootstrap (`^5.3.8`), Bootstrap Icons (`^1.13.2`)
- **Authentification et Stockage :** `jwt-decode`, `@vercel/blob`
- **Tests et Qualité du code :** Vitest, `@vue/test-utils`, `jsdom`, ESLint, Oxlint, Prettier

### Backend (`backend`)
- **Environnement et Framework :** Node.js (v20), Express 5 (`^5.2.1`)
- **ORM et Base de données :** Sequelize (`^6.37.8`), PostgreSQL (`pg` `^8.23.0`, `pg-hstore`)
- **Authentification et Sécurité :** JSON Web Tokens (`jsonwebtoken`), `bcrypt`, `cors`, `dotenv`
- **Téléversement et Stockage de fichiers :** `multer`, `@vercel/blob`
- **PDF, QR et Traitement de numérisation :** `pdfkit`, `qrcode`, `@techstark/opencv-js`, `jsqr`, `sharp`, Azure Document Intelligence
- **Tests et Développement :** Vitest, Supertest, Nodemon

### Base de données et Infrastructure
- **Base de données :** PostgreSQL 16 (`postgres:16-alpine`)
- **Conteneurs et Serveur Web :** Docker, Docker Compose, Nginx (pour servir le build statique du frontend)
- **CI/CD :** GitHub Actions (vérifications de build CI, déploiement continu vers Vercel et GitHub Releases), GitHub Pages

---

## Démarrage rapide (Installation locale)

### Option 1 : Lancer avec Docker (Recommandé)

**Prérequis :** [Docker](https://www.docker.com/) et Docker Compose.

1. Se placer dans le dossier racine `AgoraTask` et exécuter la commande suivante :
   ```bash
   docker-compose up --build
   ```
2. Cette commande démarre trois conteneurs :
   - **PostgreSQL 16 (`local_db`)** sur le port `5432` (`POSTGRES_USER=root`, `POSTGRES_PASSWORD=secretpassword`, `POSTGRES_DB=app_db`)
   - **Backend Express (`express_backend`)** sur `http://localhost:5000`
   - **Frontend Vue (`vue_frontend`)** via Nginx sur `http://localhost:8080`
3. **Initialiser la base de données** (si la BD n'est pas encore initialisée) :
   Effectuer une requête `POST` sur la route `/bd/seed` :
   ```bash
   curl -X POST http://localhost:5000/bd/seed
   ```

---

### Option 2 : Lancer localement avec npm

**Prérequis :** Node.js (`^22.18.0 || >=24.12.0` recommandé pour le frontend, v20+ pour le backend), npm et une instance PostgreSQL en cours d'exécution.

#### 1. Configuration du Backend
```bash
cd backend
npm install
```

Créer un fichier `.env` à partir de `backend/.env_example` et configurer vos variables d'environnement :
```env
DATABASE_URL="postgresql://DB_USER:DB_USER_PASSWORD@localhost:5432/DB_NAME"
DATABASE_URL_TEST="postgresql://DB_USER:DB_USER_PASSWORD@localhost:5432/DB_NAME_TEST"
PORT=5000
NODE_ENV="development"
JWT_SECRET=votre_secret_jwt
FORM_QR_SECRET=votre_secret_qr
FRONTEND_ORIGINS="http://localhost:5173,http://localhost:8080"
```
*(Des variables optionnelles dans `backend/.env_example` incluent `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` et `AZURE_DOCUMENT_INTELLIGENCE_*` pour le stockage cloud et l'analyse OCR des formulaires numérisés.)*

Lancer le backend :
```bash
# Mode développement (avec nodemon)
npm run dev

# Démarrage standard
npm start

# Démarrage en chargeant directement le fichier .env avec Node
npm run start:local
```

Exécuter les tests du backend (nécessite `DATABASE_URL_TEST` pointant vers une base de données de test distincte) :
```bash
npm test
```

#### 2. Configuration du Frontend
```bash
cd frontend/agora_frontend
npm install
```

Créer un fichier `.env` à partir de `frontend/agora_frontend/.env_example` :
```env
VITE_API_BASE=http://localhost:5000/api
VITE_DOC_EMPLOYEE_URL=https://docs.google.com/document/d/e/EMPLOYEE_DOC_ID/pub
VITE_DOC_ADMIN_URL=https://docs.google.com/document/d/e/ADMIN_DOC_ID/pub
```

Lancer le frontend :
```bash
# Démarrer le serveur de développement Vite
npm run dev

# Compiler pour la production (génère le build dans ../../docs pour GitHub Pages)
npm run build

# Prévisualiser le build de production
npm run preview

# Vérifier et formater le code
npm run lint
npm run format

# Exécuter les tests unitaires du frontend
npm test
```

---

## Schéma de la base de données

La base de données PostgreSQL est gérée avec Sequelize (`backend/models/bd_index.mjs`).

```mermaid
erDiagram
    Poste ||--o{ Compte : "assigne (posteId)"
    Poste }o--o{ Task : "TaskPoste"
    task_priorities ||--o{ Task : "priorise (taskPriorityId)"
    task_priorities ||--o{ occurrence_de_tache : "priorise (taskPriorityId)"

    Task ||--o{ TaskImage : "possede"
    Task ||--o{ TaskDocument : "possede"
    Task ||--o{ TaskLink : "possede"
    Task ||--o{ sous_tache : "contient (tacheId)"
    Task ||--o{ occurrence_de_tache : "planifiee via (tacheId)"

    Compte ||--o| journees_activite : "semaine type (compteId)"
    Compte ||--o{ work_week : "possede (accountId)"
    Compte ||--o{ work_day : "possede (accountId)"
    Poste ||--o{ work_day : "poste du jour (posteId)"
    work_week ||--o{ work_day : "contient (workWeekId)"

    work_day ||--o{ work_day_task : "suit (workDayId)"
    Task ||--o{ work_day_task : "instancie (taskId)"
    occurrence_de_tache ||--o{ work_day_task : "provient de (occurrenceId)"

    work_day_task ||--o{ work_day_sub_task : "suit (workDayTaskId)"
    sous_tache ||--o{ work_day_sub_task : "instancie (subTaskId)"

    work_day ||--o{ printed_form : "genere (workDayId)"
    Compte ||--o{ printed_form : "pour (accountId)"

    printed_form ||--o{ form_scan : "numerise via (printedFormId)"
    work_day ||--o{ form_scan : "lie a (workDayId)"
    Compte ||--o{ form_scan : "soumis par (accountId)"

    form_scan ||--o{ form_scan_page : "contient (formScanId)"
    form_scan ||--o{ form_scan_result : "produit (formScanId)"
    form_scan_page ||--o{ form_scan_result : "extrait de (formScanPageId)"

    Compte {
        int id PK
        string prenom
        string nom
        string courriel UK
        string motDePasse
        enum role "administrateur | coordonnateur | personnel_de_terrain"
        boolean IsArchived
        int posteId FK
    }

    Poste {
        int id PK
        string nom
        string description
        boolean archived
    }

    Task {
        int id PK
        string title
        string room
        text description
        boolean recurring
        boolean automaticAssignment
        boolean archived
        int taskPriorityId FK
    }

    task_priorities {
        int id PK
        string task_priority
        int weigth
    }

    TaskPoste {
        int id PK
        int tacheId FK
        int posteId FK
    }

    sous_tache {
        int id PK
        int tacheId FK
        string titre
        text description
    }

    occurrence_de_tache {
        int id PK
        time heureDebut
        time heureFin
        enum journee "lundi..dimanche"
        boolean isRequired
        int tacheId FK
        int taskPriorityId FK
    }

    TaskImage {
        int id PK
        int taskId FK
        string filename
        string path
        string mimeType
    }

    TaskDocument {
        int id PK
        int taskId FK
        string filename
        string path
        string mimeType
    }

    TaskLink {
        int id PK
        int taskId FK
        string title
        string url
    }

    journees_activite {
        int compteId PK,FK
        boolean lundi
        boolean mardi
        boolean mercredi
        boolean jeudi
        boolean vendredi
        boolean samedi
        boolean dimanche
    }

    planning_semaines {
        dateonly semaineDebut PK
        date generatedAt
    }

    work_week {
        int id PK
        int accountId FK
        dateonly beginningDate
        dateonly endDate
    }

    work_day {
        int id PK
        int accountId FK
        dateonly date
        int posteId FK
        boolean needsRegeneration
        boolean isExceptional
        text comment
        jsonb commentImages
        boolean isSubmitted
        int workWeekId FK
    }

    work_day_task {
        int id PK
        int workDayId FK
        int taskId FK
        int occurrenceId FK
        text comment
        jsonb commentImages
        boolean isCompleted
        boolean isAutomatic
    }

    work_day_sub_task {
        int id PK
        int workDayTaskId FK
        int subTaskId FK
        text comment
        jsonb commentImages
        boolean isCompleted
    }

    printed_form {
        int id PK
        string formCode UK
        int workDayId FK
        int accountId FK
        dateonly date
        int templateVersion
        int pageCount
        int pageWidth
        int pageHeight
        jsonb layoutSnapshot
        string signature
    }

    form_scan {
        int id PK
        int printedFormId FK
        int workDayId FK
        int accountId FK
        enum status "uploaded | processing | review_required | completed | failed | cancelled"
        int expectedPageCount
        jsonb missingPages
        text errorMessage
        date confirmedAt
        int confirmedById
    }

    form_scan_page {
        int id PK
        int formScanId FK
        int printedFormId
        int pageNumber
        int templateVersion
        int uploadOrder
        enum status "uploaded | processing | processed | failed | duplicate"
        text originalImageUrl
        text processedImageUrl
        string imageMimeType
        int imageSizeBytes
        jsonb qrPayload
        jsonb qualityMetrics
        text errorMessage
    }

    form_scan_result {
        int id PK
        int formScanId FK
        int formScanPageId FK
        int pageNumber
        enum entityType "work_day_task | work_day_sub_task | work_day"
        int entityId
        int taskId
        int occurrenceId
        int subTaskId
        enum elementType "checkbox | comment"
        string label
        boolean recognizedChecked
        enum checkboxStatus "checked | unchecked | uncertain"
        text recognizedComment
        enum ocrStatus "recognized | empty | low_confidence | failed"
        float confidence
        boolean needsReview
        boolean correctedChecked
        text correctedComment
        boolean isModifiedByUser
        text croppedImageUrl
        jsonb boundingBox
        date appliedAt
    }
```

### Aperçu des entités
- **Utilisateurs et Rôles :** `Compte`, `Poste`, `journees_activite` (disponibilités hebdomadaires par défaut pour chaque employé).
- **Tâches et Métadonnées :** `Task`, `TaskPoste` (table de jointure M:N), `task_priorities`, `sous_tache`, `occurrence_de_tache`, `TaskImage`, `TaskDocument`, `TaskLink`.
- **Planification et Exécution :** `planning_semaines` (marqueur de génération hebdomadaire), `work_week`, `work_day`, `work_day_task`, `work_day_sub_task`.
- **Formulaires imprimés et Numérisation :** `printed_form`, `form_scan`, `form_scan_page`, `form_scan_result`.

---

## Équipe et contributions

Auteurs:  

Antoine Beaudoin - Full Stack Developer - Deployment & Opd,

Julien Morel - Full Stack - Server-Side Structure,

Moussa Dembélé - Full Stack - Database,

Evann Marck-Alioune Fofana - Full Stack - Client-Side Structure
