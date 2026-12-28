import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const passesDir = path.join(__dirname, "..", "uploads", "passes");

export const createPassPdf = (pass, visitor, host, qrDataUrl) =>
  new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: [420, 640], margin: 0 });
      const fileName = `${pass.passCode}.pdf`;
      const filePath = path.join(passesDir, fileName);
      const stream = fs.createWriteStream(filePath);

      doc.pipe(stream);

      doc.rect(0, 0, 420, 100).fill("#1e293b");
      doc
        .fillColor("#ffffff")
        .fontSize(24)
        .text("VISITOR PASS", 0, 30, { align: "center" });
      doc
        .fontSize(11)
        .text("Visitor Pass Management System", 0, 62, { align: "center" });

      doc
        .fillColor("#1e293b")
        .fontSize(20)
        .text(visitor.fullName || "", 0, 130, { align: "center" });
      doc
        .fontSize(11)
        .fillColor("#64748b")
        .text(visitor.email || "", 0, 160, { align: "center" });

      if (qrDataUrl)
        doc.image(qrDataUrl, 130, 200, { width: 160, height: 160 });

      let y = 400;
      const addLine = (label, val) => {
        doc.fillColor("#64748b").fontSize(11).text(label, 40, y);
        doc
          .fillColor("#1e293b")
          .text(String(val ?? "—"), 160, y, { width: 220 });
        y += 22;
      };
      addLine("Pass Code:", pass.passCode);
      addLine("Valid From:", new Date(pass.validFrom).toLocaleString());
      addLine("Valid Until:", new Date(pass.validUntil).toLocaleString());
      addLine("Host:", host?.name || "—");

      doc
        .fillColor("#94a3b8")
        .fontSize(9)
        .text("Present this pass at security for check-in/check-out.", 0, 610, {
          align: "center",
        });

      doc.end();
      stream.on("finish", () => resolve(`/uploads/passes/${fileName}`));
      stream.on("error", reject);
    } catch (err) {
      reject(err);
    }
  });
