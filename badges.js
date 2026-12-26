// Pastilles de nouveautés sur le menu (depuis votre dernière visite de chaque rubrique)
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const app = getApps().length ? getApp() : initializeApp({ apiKey: "AIzaSyCY5GYE-TeUEVu6rkYQcwIkELmTM-mPZEc", authDomain: "v-ea-fb4c4.firebaseapp.com", projectId: "v-ea-fb4c4" });
const ADMIN = "exaucekabule2@gmail.com", DELAI = 120000;
const LIENS = { comptes: "vea_number.html", articles: "article_number.html", boosts: "boost.html", tendances: "tendance_vea.html", pubs: "#pubs", stories: "#stories" };
const lireLocal = (cle) => { try { return JSON.parse(localStorage.getItem(cle)) || {}; } catch (_) { return {}; } };
const garder = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (_) {} };

const style = document.createElement("style");
style.textContent = `nav a,.raccourcis a{position:relative}
.pastille{position:absolute;top:0;left:calc(50% + 4px);min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#e11d48;color:#fff;font:800 10px/17px system-ui,sans-serif;text-align:center}
.raccourcis .pastille{left:auto;right:-3px;top:-5px}
@media(min-width:960px){nav .pastille{position:static;margin-left:auto}}`;
document.head.append(style);

async function lire(jeton, collectionId, champs) {
  const r = await fetch("https://firestore.googleapis.com/v1/projects/v-ea-fb4c4/databases/(default)/documents:runQuery", {
    method: "POST",
    headers: { Authorization: "Bearer " + jeton, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], select: { fields: champs.map((fieldPath) => ({ fieldPath })) } } })
  });
  if (!r.ok) throw new Error(collectionId + " " + r.status);
  return (await r.json()).filter((x) => x.document).map(({ document: d }) => ({
    id: d.name.split("/").pop(),
    ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, Object.values(v)[0]]))
  }));
}

async function relever(user) {
  const jeton = await user.getIdToken();
  const [vc, v, a, produits, stories, pubs] = await Promise.all([
    ...["vendeurs_clients", "vendeurs", "acheteurs"].map((c) => lire(jeton, c, ["boostUntil"])),
    lire(jeton, "produits", ["type", "vendu", "statut", "stock", "isBoosted", "boostUntil"]),
    lire(jeton, "stories", ["expiresAt"]),
    lire(jeton, "pubs", ["statut"])
  ]);
  const comptes = [...vc, ...v, ...a], futur = (d) => Date.parse(d) > Date.now();
  const vendu = (p) => p.vendu === true || p.statut === "vendu" || p.stock === "0";
  const ventes = {};
  produits.filter(vendu).forEach((p) => { const t = String(p.type || "").toLowerCase(); ventes[t] = (ventes[t] || 0) + 1; });
  return {
    comptes: [...new Set(comptes.map((x) => x.id))],
    articles: [...produits.map((p) => p.id), ...produits.filter(vendu).map((p) => "vendu:" + p.id)],
    boosts: [...produits.filter((p) => p.isBoosted === true && futur(p.boostUntil)), ...comptes.filter((x) => futur(x.boostUntil))].map((x) => x.id + ":" + x.boostUntil),
    tendances: [Object.entries(ventes).sort((x, y) => y[1] - x[1]).slice(0, 3).map((x) => x[0]).join("|")],
    stories: stories.filter((s) => futur(s.expiresAt)).map((s) => s.id),
    pubs: pubs.map((p) => p.id)
  };
}

const rubrique = () => Object.keys(LIENS).find((k) => LIENS[k].startsWith("#") ? location.hash === LIENS[k] : location.pathname.endsWith(LIENS[k]));

function afficher(donnees) {
  const vus = lireLocal("vea_badges_vus"), ici = rubrique();
  for (const [nom, cles] of Object.entries(donnees)) {
    if (!vus[nom] || nom === ici) vus[nom] = cles; // première fois, ou rubrique ouverte : tout est vu
    const deja = new Set(vus[nom]);
    const n = cles.filter((c) => !deja.has(c)).length;
    document.querySelectorAll(`nav a[href$="${LIENS[nom]}"], .raccourcis a[href="${LIENS[nom]}"]`).forEach((lien) => {
      lien.querySelector(".pastille")?.remove();
      if (n) lien.insertAdjacentHTML("beforeend", `<span class="pastille" aria-label="${n} nouveau(x)">${n > 99 ? "99+" : n}</span>`);
    });
  }
  garder("vea_badges_vus", vus);
}

onAuthStateChanged(getAuth(app), (user) => {
  if (user?.email !== ADMIN) return;
  const actualiser = async (forcer) => {
    try {
      let cache = lireLocal("vea_badges_cache");
      if (forcer || !cache.t || Date.now() - cache.t > DELAI) {
        cache = { t: Date.now(), donnees: await relever(user) };
        garder("vea_badges_cache", cache);
      }
      afficher(cache.donnees);
    } catch (e) { console.error("pastilles :", e); }
  };
  actualiser(!!rubrique());
  addEventListener("hashchange", () => actualiser(false));
  setInterval(() => { if (!document.hidden) actualiser(false); }, DELAI);
});