import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

// Une configuration récurrente par compte de terrain (la semaine type).
const JourneesActivite = bd.define("JourneesActivite", {
  compteId: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
  lundi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  mardi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  mercredi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  jeudi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  vendredi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  samedi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  dimanche: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: "journees_activite" });

export { JourneesActivite };
export default JourneesActivite;
