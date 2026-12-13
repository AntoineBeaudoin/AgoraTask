import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

const work_day = bd.define(
  "work_day",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    accountId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    // Poste effectivement exercé ce jour-là (peut différer du poste habituel).
    posteId: { type: DataTypes.INTEGER, allowNull: true },
    // Une modification du personnel ou du poste nécessite une régénération du jour.
    needsRegeneration: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    // Présence exceptionnelle hors des jours habituels.
    isExceptional: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    comment: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    commentImages: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    isSubmitted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    workWeekId: {
      type: DataTypes.INTEGER,
      allowNull: true,
  },
  },
  { indexes: [{ unique: true, fields: ["accountId", "date"] }] },
);

export { work_day };
export default work_day;
