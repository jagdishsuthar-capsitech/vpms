import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, "..", "uploads", "visitors");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

// Photo = image only; idProofDocument = image OR PDF
const fileFilter = (_req, file, cb) => {
  if (file.fieldname === "photo") {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Photo must be an image"));
    }
  } else if (file.fieldname === "idProofDocument") {
    const isImage = file.mimetype.startsWith("image/");
    const isPdf = file.mimetype === "application/pdf";
    if (!isImage && !isPdf) {
      return cb(new Error("ID document must be an image or PDF"));
    }
  }
  cb(null, true);
};

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter,
});

export const uploadVisitorFiles = upload.fields([
  { name: "photo", maxCount: 1 },
  { name: "idProofDocument", maxCount: 1 },
]);
