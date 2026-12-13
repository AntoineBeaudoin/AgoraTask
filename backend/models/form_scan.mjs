import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

const form_scan = bd.define(
  "form_scan",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    printedFormId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    workDayId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    accountId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(
        "uploaded",
        "processing",
        "review_required",
        "completed",
        "failed",
        "cancelled",
      ),
      allowNull: false,
      defaultValue: "uploaded",
    },
    expectedPageCount: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    missingPages: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    confirmedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    confirmedById: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    indexes: [{ fields: ["accountId"] }, { fields: ["printedFormId"] }],
  },
);

export { form_scan };
