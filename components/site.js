// Подключение хедера
const headerEl = document.getElementById('site-header');
if (headerEl) {
  fetch('/components/header.html')
    .then(res => res.text())
    .then(html => { headerEl.innerHTML = html; });
}

// Если решишь и футер вынести в компонент:
// const footerEl = document.getElementById('site-footer');
// if (footerEl) {
//   fetch('/components/footer.html')
//     .then(res => res.text())
//     .then(html => { footerEl.innerHTML = html; });
// }