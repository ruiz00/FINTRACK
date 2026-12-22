import express from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { all, get } from '../db.js';
import { cycleScope } from '../permissions.js';

export default function rapportsRoutes() {
  const r = express.Router();

  async function fetchData(type, cycle, debut, fin) {
    const args = [];
    let cond = '';
    if (cycle) { cond += ' AND cycle = ?'; args.push(cycle); }
    if (debut) { cond += ' AND date_op >= ?'; args.push(debut); }
    if (fin) { cond += ' AND date_op <= ?'; args.push(fin); }

    if (type === 'recettes') {
      return await all(
        `SELECT reference, date_op, libelle, categorie, montant, cycle, mode_paiement
         FROM operations WHERE type='recette' AND annule=0${cond} ORDER BY date_op`, args);
    }
    if (type === 'depenses') {
      return await all(
        `SELECT reference, date_op, libelle, categorie, montant, cycle, statut, mode_paiement
         FROM operations WHERE type='depense' AND annule=0${cond} ORDER BY date_op`, args);
    }
    if (type === 'global') {
      const rec = await get(
        `SELECT COALESCE(SUM(montant),0) as s FROM operations
         WHERE annule=0 AND type='recette' AND statut IN ('valide','paye')${cond}`, args);
      const dep = await get(
        `SELECT COALESCE(SUM(montant),0) as s FROM operations
         WHERE annule=0 AND type='depense' AND statut='paye'${cond}`, args);
      return [{ recettes: rec.s, depenses: dep.s, solde: rec.s - dep.s }];
    }
    return [];
  }

  r.get('/:type.:format', async (req, res) => {
    const { type, format } = req.params;
    const scope = cycleScope(req.user);
    const cycle = scope ?? (req.query.cycle ? Number(req.query.cycle) : null);
    const { debut, fin } = req.query;
    const data = await fetchData(type, cycle, debut, fin);

    if (format === 'json') return res.json(data);

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(type);
      if (data.length > 0) {
        ws.columns = Object.keys(data[0]).map(k => ({ header: k, key: k }));
        data.forEach(row => ws.addRow(row));
      }
      res.setHeader('Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${type}.xlsx"`);
      await wb.xlsx.write(res);
      return res.end();
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${type}.pdf"`);
      doc.pipe(res);
      doc.fontSize(18).text(`FINTRACK — Rapport ${type}`, { align: 'center' });
      doc.moveDown();
      if (data.length === 0) {
        doc.fontSize(12).text('Aucune donnée');
      } else {
        doc.fontSize(10);
        for (const row of data) {
          doc.text(JSON.stringify(row));
          doc.moveDown(0.3);
        }
      }
      doc.end();
    }
  });

  return r;
}