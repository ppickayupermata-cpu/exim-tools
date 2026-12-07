import * as XLSX from 'xlsx'

// Unduh daftar PO (hasil filter) sebagai file .xlsx. Kolom mengikuti tabel di aplikasi.
export function exportOrdersXlsx(list, fileName) {
  const data = list.map((o, i) => ({
    NO: i + 1,
    'NO. PO BUYER': o.po,
    BUYER: o.buyer,
    'NO. SO SAP': o.so,
    BULAN: o.month,
    QTY: o.qty,
    ...(o.wh !== undefined ? { WH: o.wh, SISA: o.sisa } : {}),
    'SCHEDULE ABE': o.sched || '',
    ...(o.pecah !== undefined ? { 'KACA PECAH': o.pecah, 'TGL PECAH': o.pecahDate, 'KET PECAH': o.pecahNote } : {}),
    ...(o.rev !== undefined ? { REVISI: o.rev, 'TGL REVISI': o.revDate || '', CLOSE: o.close, 'TGL CLOSE': o.closeDate || '' } : {}),
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 10 }, { wch: 8 }, ...(list[0]?.wh !== undefined ? [{ wch: 8 }, { wch: 8 }] : []), { wch: 14 }, ...(list[0]?.rev !== undefined ? [{ wch: 9 }, { wch: 13 }, { wch: 9 }, { wch: 13 }] : [])]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Filtered')
  XLSX.writeFile(wb, fileName)
}
