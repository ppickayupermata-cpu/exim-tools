try {
  var t = localStorage.getItem('kaca_theme')
  document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : 'default'
} catch (e) {
  document.documentElement.dataset.theme = 'default'
}
