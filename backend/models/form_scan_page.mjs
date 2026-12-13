import { DataTypes } from "sequelize";
import bd from "./bd.mjs";

const form_scan_page = bd.define(
  "form_scan_page",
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
    printedFormId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    pageNumber: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    templateVersion: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    uploadOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    status: {
      type: DataTypes.ENUM(
        "uploaded",
        "processing",
        "processed",
        "failed",
        "duplicate",
      ),
      allowNull: false,
      defaultValue: "uploaded",
    },
    originalImageUrl: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    processedImageUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    imageMimeType: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    imageSizeBytes: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    qrPayload: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    qualityMetrics: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    indexes: [{ fields: ["formScanId"] }, { fields: ["printedFormId", "pageNumber"] }],
  },
);

export { form_scan_page };
