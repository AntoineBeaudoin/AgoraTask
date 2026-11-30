import dotenv from "dotenv";
dotenv.config();

import express from "express";
import authRoutes from "./routes/auth.mjs";
import taskRoutes from "./routes/task.mjs";
import taskPriorityRoutes from "./routes/taskPriority.mjs";
import posteRoutes from "./routes/poste.mjs";
import bdRoutes from "./routes/bd.mjs";
import cors from "cors";
import bd from "./models/bd.mjs";
import { get404, getErrors } from "./controllers/errorController.mjs";
import adminRoutes from "./routes/admin.mjs";
import "./models/bd_index.mjs";
import histRoutes from "./routes/hist.mjs";
import assignRoutes from "./routes/assign.mjs";
import workDayRoutes from "./routes/work_day.mjs";
import workWeekRoutes from "./routes/work_week.mjs";

const app = express();

app.get("/", (req, res) => {
  res.json({
    message: "Agora API disponible",
  });
});

const allowedOrigins = process.env.FRONTEND_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.use("/api/account", authRoutes);
app.use("/bd", bdRoutes);
app.use("/api/users", adminRoutes);
app.use("/api/task_priority", taskPriorityRoutes);
app.use("/api/task", taskRoutes);
app.use("/api/poste", posteRoutes);
app.use("/api/historique", histRoutes);
app.use("/api/assign", assignRoutes);
app.use("/api/work_day", workDayRoutes);
app.use("/api/work_week", workWeekRoutes);
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Agora API disponible",
  });
});

app.use("/", get404);

app.use(getErrors);

const PORT = process.env.PORT || 5000;

bd.authenticate()
  .then(() => {
    console.log("Connected to PostgreSQL");

    // mettre force à true pour réinitialiser la structure de la BD.
    return bd.sync({ force: false });
  })
  .then(async () => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Database connection failed:", error);
  });

export default app;
