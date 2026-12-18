import { PDFDocument, PageSizes, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { BillReceipt } from "./bill-receipt";

export async function billReceiptPdf(
  receipt: BillReceipt,
  regularBytes: Uint8Array,
  boldBytes: Uint8Array,
) {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  document.setTitle(`Fondeka - ${receipt.reference}`);
  document.setAuthor("Fondeka");
  const regular = await document.embedFont(regularBytes, { subset: true });
  const bold = await document.embedFont(boldBytes, { subset: true });
  const green = rgb(0.294, 0.431, 0.329),
    ink = rgb(0.09, 0.15, 0.19),
    muted = rgb(0.39, 0.45, 0.41);
  let page = document.addPage(PageSizes.A4),
    y = 0;
  const header = () => {
    page.drawRectangle({ x: 0, y: 834, width: 595, height: 8, color: green });
    page.drawText("Fondeka", { x: 44, y: 786, size: 27, font: bold, color: green });
    page.drawText(receipt.language === "fr" ? "Reçu de paiement" : "Payment receipt", {
      x: 350,
      y: 790,
      size: 13,
      font: regular,
      color: ink,
    });
    y = 748;
  };
  const next = () => {
    page = document.addPage(PageSizes.A4);
    header();
  };
  const wrap = (value: string, width: number, font: PDFFont, size: number) => {
    const lines: string[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (font.widthOfTextAtSize(`${line} ${word}`.trim(), size) <= width) {
          line = `${line} ${word}`.trim();
          continue;
        }
        if (line) {
          lines.push(line);
          line = "";
        }
        for (const char of Array.from(word)) {
          if (font.widthOfTextAtSize(line + char, size) > width && line) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  };
  header();
  page.drawRectangle({ x: 44, y: y - 78, width: 507, height: 78, color: rgb(0.949, 0.969, 0.957) });
  page.drawText(receipt.language === "fr" ? "Confirmé" : "Confirmed", {
    x: 60,
    y: y - 23,
    size: 11,
    font: regular,
    color: green,
  });
  if (receipt.total)
    page.drawText(receipt.total, {
      x: 60,
      y: y - 58,
      size: Math.min(26, 440 / bold.widthOfTextAtSize(receipt.total, 1)),
      font: bold,
      color: ink,
    });
  y -= 103;
  for (const row of receipt.rows) {
    const label = wrap(row.label, 139, regular, 10);
    const value = wrap(row.value, 335, row.token ? bold : regular, row.token ? 12 : 11);
    for (let index = 0; index < Math.max(label.length, value.length); index++) {
      if (y < 70) next();
      if (label[index])
        page.drawText(label[index], { x: 44, y, size: 10, font: regular, color: muted });
      if (value[index])
        page.drawText(value[index], {
          x: 207,
          y,
          size: row.token ? 12 : 11,
          font: row.token ? bold : regular,
          color: ink,
        });
      y -= 16;
    }
    y -= 9;
    page.drawLine({
      start: { x: 44, y },
      end: { x: 551, y },
      thickness: 0.5,
      color: rgb(0.86, 0.9, 0.87),
    });
    y -= 19;
  }
  const pages = document.getPages();
  pages.forEach((current, index) =>
    current.drawText(
      `${receipt.language === "fr" ? "Payé via Fondeka" : "Paid through Fondeka"}  ·  ${index + 1}/${pages.length}`,
      { x: 44, y: 34, size: 9, font: regular, color: muted },
    ),
  );
  return document.save();
}
