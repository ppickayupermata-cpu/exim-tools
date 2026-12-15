import * as XLSX from 'xlsx'

// Ubah satu order dari aplikasi menjadi baris untuk exportOrdersXlsx.
export const orderToRow = (o) => ({
  po: o.po_buyer, buyer: o.buyer, so: o.so_sap, month: o.month, qty: o.qty, wh: o.wh_qty, sisa: Math.max(0, o.qty - o.wh_qty), sched: o.sched,
  pecah: o.broken_qty || 0, rWh: o.broken_wh || 0, rVendor: o.broken_vendor || 0, rRr: o.broken_rr || 0, rDone: o.broken_done || 0,
  pecahDate: o.broken_date || '', pecahNote: o.broken_note || '',
})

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
    ...(o.pecah !== undefined ? { 'TOTAL REVISI': o.pecah, 'DI WH': o.rWh, 'DI VENDOR': o.rVendor, 'DI RR': o.rRr, 'KEMBALI KE WH': o.rDone, 'TGL REVISI': o.pecahDate, 'KET REVISI': o.pecahNote } : {}),
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 10 }, { wch: 8 }, ...(list[0]?.wh !== undefined ? [{ wch: 8 }, { wch: 8 }] : []), { wch: 14 }, ...(list[0]?.pecah !== undefined ? [{ wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 13 }, { wch: 24 }] : [])]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Filtered')
  XLSX.writeFile(wb, fileName)
}

// Unduh data rinci satu PO (semua kolom seperti di halaman Data Rinci).
export function exportRinciXlsx(rows, po, so) {
  const data = rows.map((r, i) => ({
    NO: i + 1,
    'NO. PO BUYER': po,
    'NO. SO SAP': so,
    'KODE MATERIAL': r.kode,
    DESKRIPSI: r.deskripsi,
    'KETERANGAN BUYER': r.ket,
    QTY: r.qty,
    SATUAN: r.unit,
    TEBAL: r.tebal,
    LEBAR: r.lebar,
    TINGGI: r.tinggi,
    'QTY WH': r.wh_qty ?? 0,
    SISA: r.qty === null ? '' : Math.max(0, r.qty - (r.wh_qty || 0)),
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 44 }, { wch: 40 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 9 }, { wch: 8 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data Rinci')
  XLSX.writeFile(wb, `data-rinci-${po}-${so}.xlsx`)
}
