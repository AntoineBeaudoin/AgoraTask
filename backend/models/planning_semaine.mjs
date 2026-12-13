import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

// Marqueur persistant : permet de distinguer Générer de Réinitialiser.
const planning_semaine = bd.define("planning_semaine", {
  semaineDebut: {
    type: DataTypes.DATEONLY,
    primaryKey: true,
    allowNull: false,
  },
  generatedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: "planning_semaines" });

export { planning_semaine };
export default planning_semaine;
