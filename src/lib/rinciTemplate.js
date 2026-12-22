export function downloadRinciTemplate() {
  const a = document.createElement('a')
  a.href = '/TEMPLATE_DATA_RINCI.xlsx'
  a.download = 'TEMPLATE_DATA_RINCI.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  return { ok: true }
}
