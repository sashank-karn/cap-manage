import ExcelJS from 'exceljs';
import { Readable } from 'stream';

it('writes a report and reads it using both workbook readers', async () => {
  const report = new ExcelJS.Workbook();
  const sheet = report.addWorksheet('Progress');
  sheet.addRow(['Student', 'Completed']);
  sheet.addRow(['Demo Student', 2]);
  const buffer = Buffer.from(await report.xlsx.writeBuffer());

  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(buffer as any);
  expect(reopened.getWorksheet('Progress')?.getCell('A2').value).toBe('Demo Student');
  expect(reopened.getWorksheet('Progress')?.getCell('B2').value).toBe(2);

  const rows: unknown[][] = [];
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buffer), { worksheets: 'emit', sharedStrings: 'cache' });
  for await (const worksheet of reader) {
    for await (const row of worksheet) rows.push(Array.isArray(row.values) ? row.values.slice(1) : []);
  }
  expect(rows).toEqual([['Student', 'Completed'], ['Demo Student', 2]]);
});
