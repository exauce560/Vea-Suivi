// Thème partagé par toutes les pages (même réglage que l'accueil)
document.documentElement.dataset.theme = localStorage.getItem("vea_theme")
  || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.addEventListener("click", (e) => {
  if (!e.target.closest("#theme")) return;
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  localStorage.setItem("vea_theme", t);
});