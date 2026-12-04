import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

const printed_form = bd.define(
  "printed_form",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    formCode: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    workDayId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    accountId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    templateVersion: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    pageCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    pageWidth: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 612,
    },
    pageHeight: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 792,
    },
    layoutSnapshot: {
      type: DataTypes.JSONB,
      allowNull: false,
    },
    signature: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
  },
  {
    indexes: [{ fields: ["workDayId"] }, { fields: ["accountId", "date"] }],
  },
);

export { printed_form };
