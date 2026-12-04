import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

const form_scan_result = bd.define(
  "form_scan_result",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    formScanId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    formScanPageId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    pageNumber: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    entityType: {
      type: DataTypes.ENUM("work_day_task", "work_day_sub_task", "work_day"),
      allowNull: false,
    },
    entityId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    taskId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    occurrenceId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    subTaskId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    elementType: {
      type: DataTypes.ENUM("checkbox", "comment"),
      allowNull: false,
    },
    label: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    recognizedChecked: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    checkboxStatus: {
      type: DataTypes.ENUM("checked", "unchecked", "uncertain"),
      allowNull: true,
    },
    recognizedComment: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ocrStatus: {
      type: DataTypes.ENUM("recognized", "empty", "low_confidence", "failed"),
      allowNull: true,
    },
    confidence: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    needsReview: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    correctedChecked: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    correctedComment: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    isModifiedByUser: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    croppedImageUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    boundingBox: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    appliedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    indexes: [
      { fields: ["formScanId"] },
      { fields: ["formScanPageId"] },
      { fields: ["entityType", "entityId"] },
    ],
  },
);

export { form_scan_result };
