import fs from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
const K = 0.75; // 1 px = 0,75 pt
export const fmt = n => new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g, ' ') + ' XAF';
export const jma = d => d ? d.split('-').reverse().join('/') : '';
export async function preparer({ image, largeur, hauteur, logo }) {
  const pdf = await PDFDocument.create();
  const fond = await pdf.embedPng(await fs.readFile(new URL('../templates/' + image, import.meta.url)));
  const marque = await pdf.embedPng(await fs.readFile(new URL('../templates/logo.png', import.meta.url)));
  const normal = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = () => { const p = pdf.addPage([largeur * K, hauteur * K]); p.drawImage(fond, { x: 0, y: 0, width: largeur * K, height: hauteur * K });
    if (logo) {
      const { x, y, largeur: l, hauteur: h, marge } = logo;
      const [r, g, b] = [1, 3, 5].map(i => parseInt(logo.fond.slice(i, i + 2), 16) / 255);
      p.drawRectangle({ x: x * K, y: (hauteur - y - h) * K, width: l * K, height: h * K, color: rgb(r, g, b) });
      const e = Math.min((l - 2 * marge) / marque.width, (h - 2 * marge) / marque.height), lw = marque.width * e, lh = marque.height * e;
      p.drawImage(marque, { x: (x + (l - lw) / 2) * K, y: (hauteur - y - (h + lh) / 2) * K, width: lw * K, height: lh * K });
    }
    return p; };
  const ecrire = (p, valeur, c) => {
    const font = c.font === 'bold' ? bold : normal;
    // Les polices standard ne gèrent que le latin : le reste devient « ? »
    let t = [...((c.prefixe || '') + (valeur ?? ''))].map(ch => { if (/\s/.test(ch)) return ' '; try { font.encodeText(ch); return ch; } catch { return '?'; } }).join('');
    let size = c.size;
    const w = () => font.widthOfTextAtSize(t, size);
    if (c.max) { while (w() > c.max && size > Math.max(8, c.size - 4)) size -= 0.5; if (w() > c.max) { while (t && w() > c.max - size) t = t.slice(0, -1); t += '…'; } }
    const x = c.x - (c.align === 'center' ? w() / 2 : c.align === 'right' ? w() : 0);
    const n = parseInt((c.color || '#10243f').slice(1), 16);
    p.drawText(t, { x: x * K, y: (hauteur - c.y) * K, size: size * K, font, color: rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255) });
  };
  return { pdf, page, ecrire };
}
export const entete = (ecrire, p, pos, par) => {
  ecrire(p, par.nom_association, pos.nom_association);
  ecrire(p, par.adresse, pos.adresse);
  ecrire(p, [par.telephone, par.email].filter(Boolean).join(' - '), pos.coordonnees);
};
