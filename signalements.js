// Vea suivi : signalements (carte sur l'accueil, liste sur vea_number.html)
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, onSnapshot, doc, getDoc, getDocs, updateDoc,
  writeBatch, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = getApps().length ? getApp() : initializeApp({
  apiKey: "AIzaSyCY5GYE-TeUEVu6rkYQcwIkELmTM-mPZEc",
  authDomain: "v-ea-fb4c4.firebaseapp.com",
  projectId: "v-ea-fb4c4"
});
const db = getFirestore(app);
const ADMIN = "exaucekabule2@gmail.com";
const SITE = "https://vea-market.duckdns.org";
// ⚠️ Mets ici l'adresse de ton Worker Cloudflare (cloudinary-worker.js)
const WORKER = "https://vea-cloudinary.vea-payment.workers.dev";
const MOTIFS = { arnaque: "Arnaque ou faux paiement", inapproprie: "Contenu inapproprié", interdit: "Produit interdit", faux: "Fausse annonce", usurpation: "Usurpation d'identité", autre: "Autre" };
const DRAPEAU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h12l-2 4 2 4H5"/></svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const style = document.createElement("style");
style.textContent = `
.sg-carte{order:-1;grid-column:1/-1;display:flex;align-items:center;gap:16px;padding:16px 18px;border-radius:20px;text-decoration:none;color:var(--tx);background:var(--carte);border:1px solid var(--bord);box-shadow:var(--ombre);transition:transform .2s,border-color .2s}
.sg-carte:hover{transform:translateY(-3px);border-color:var(--rose)}
.sg-carte:active{transform:scale(.98)}
.sg-ico{position:relative;flex:none;width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:var(--rose);background:color-mix(in srgb,var(--rose) 16%,var(--carte))}
.sg-ico svg{width:26px;height:26px}
.sg-badge{position:absolute;top:-7px;right:-7px;min-width:24px;height:24px;padding:0 6px;border-radius:12px;display:grid;place-items:center;background:#dc2626;color:#fff;font-size:.75rem;font-weight:800;border:2px solid var(--carte)}
.sg-badge[hidden]{display:none}
.sg-txt{flex:1;min-width:0}
.sg-txt b{display:block;font-size:1.05rem}
.sg-txt span{color:var(--mut);font-size:.82rem}
.sg-fleche{font-size:1.5rem;color:var(--mut)}
.sg-section{margin-bottom:24px;scroll-margin-top:12px}
.sg-section h2{display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:1.1rem;color:var(--tx)}
.sg-section h2 svg{width:20px;height:20px;color:var(--rose)}
.sg-liste{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}
.sg-item,.sg-vide{background:var(--carte);color:var(--tx);border:1px solid var(--bord);border-radius:18px;padding:14px;box-shadow:var(--ombre)}
.sg-item{border-left:5px solid var(--rose);display:flex;flex-direction:column;gap:6px;overflow-wrap:anywhere}
.sg-item small{color:var(--mut)}
.sg-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:6px}
.sg-actions a,.sg-actions button,.sg-actions select{flex:1;text-align:center;padding:10px;border-radius:12px;border:1px solid var(--bord);background:var(--carte);color:var(--tx);font:700 .82rem inherit;font-family:inherit;cursor:pointer;text-decoration:none}
.sg-actions button{background:var(--tx);color:var(--carte)}
.sg-actions .sg-rouge{flex-basis:100%;background:#dc2626;border-color:#dc2626;color:#fff}
.sg-actions .sg-orange{background:#ea580c;border-color:#ea580c;color:#fff}
.sg-actions button:disabled{opacity:.5;cursor:wait}
@media(max-width:959px){.sg-carte{gap:12px;padding:12px;border-radius:16px}.sg-ico{width:42px;height:42px}.sg-ico svg{width:20px;height:20px}.sg-txt b{font-size:.92rem}}`;
document.head.appendChild(style);

// ----- Où sommes-nous ? -----
const grille = document.getElementById("v-resume");            // page d'accueil
const total = document.querySelector(".page .total");          // vea_number.html
let carte, liste;

if (grille) {
  carte = document.createElement("a");
  carte.className = "sg-carte";
  carte.href = "vea_number.html#signalements";
  carte.innerHTML = `<div class="sg-ico">${DRAPEAU}<span class="sg-badge" hidden></span></div>
    <div class="sg-txt"><b>Signalements</b><span>Chargement...</span></div><span class="sg-fleche" aria-hidden="true">›</span>`;
  grille.appendChild(carte);
}
if (total) {
  const section = document.createElement("section");
  section.className = "sg-section";
  section.id = "signalements";
  section.innerHTML = `<h2>${DRAPEAU}<span>Signalements</span></h2><div class="sg-liste"><p class="sg-vide">Chargement...</p></div>`;
  total.before(section);
  liste = section.querySelector(".sg-liste");
}

async function nomDe(col, id) {
  try {
    const s = await getDoc(doc(db, col, id));
    return s.exists() ? (s.data().nom || s.data().shopName || s.data().displayName || "Sans nom") : null;
  } catch (_) { return null; }
}

let version = 0;
const signalements = new Map();
async function dessiner(docs) {
  const v = ++version;
  const cartes = await Promise.all(docs.map(async (d) => {
    const s = d.data();
    signalements.set(d.id, { id: d.id, ...s });
    const vendeur = (await nomDe("vendeurs", s.vendeurId)) || (await nomDe("vendeurs_clients", s.vendeurId)) || "Compte introuvable";
    const article = s.type === "article" ? (await nomDe("produits", s.cibleId)) || "Article supprimé" : "";
    const date = s.createdAt ? s.createdAt.toDate().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "";
    const jours = [1, 3, 7, 15, 30, 90].map((n) => `<option value="${n}"${n === 7 ? " selected" : ""}>${n} jour${n > 1 ? "s" : ""}</option>`).join("");
    return `<article class="sg-item">
      <small>${s.type === "article" ? "Article" : "Compte"} · ${esc(date)}</small>
      <b>${esc(article || vendeur)}</b>
      ${article ? `<small>Boutique : ${esc(vendeur)}</small>` : ""}
      <span>${esc(MOTIFS[s.motif] || s.motif)}</span>
      ${s.detail ? `<small>« ${esc(s.detail)} »</small>` : ""}
      <div class="sg-actions">
        <a target="_blank" rel="noopener" href="${SITE}/${s.type === "article" ? "article.html?id=" : "visit-visit-v.html?vendeurId="}${encodeURIComponent(s.cibleId)}">Voir</a>
        <button data-act="traiter" data-id="${esc(d.id)}">Marquer traité</button>
        ${s.type === "article" ? `<button class="sg-rouge" data-act="supprimer" data-id="${esc(d.id)}">Supprimer l'article</button>` : ""}
        <select aria-label="Durée de la suspension">${jours}</select>
        <button class="sg-orange" data-act="suspendre" data-id="${esc(d.id)}">${s.type === "article" ? "Suspendre le vendeur" : "Suspendre le compte"}</button>
      </div></article>`;
  }));
  if (v !== version) return;
  liste.innerHTML = cartes.join("") || `<p class="sg-vide">Aucun signalement à traiter.</p>`;
}

const traiter = (id) => updateDoc(doc(db, "signalements", id), { statut: "traite" });

async function supprimerArticle(s) {
  const ref = doc(db, "produits", s.cibleId);
  const snap = await getDoc(ref);
  if (!snap.exists()) { await traiter(s.id); alert("Cet article n'existe déjà plus."); return; }
  const p = snap.data();
  if (!confirm(`Supprimer définitivement « ${p.nom || "cet article"} » et ses photos ?`)) return;

  // 1) Les photos dans Cloudinary (si ça échoue, on ne supprime rien)
  const urls = [...new Set([...(p.images || []), p.image].filter((u) => typeof u === "string" && u.includes("res.cloudinary.com")))];
  if (urls.length) {
    const r = await fetch(WORKER, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + await getAuth(app).currentUser.getIdToken() },
      body: JSON.stringify({ urls })
    });
    if (!r.ok) throw new Error("Cloudinary : " + (await r.text()));
  }

  // 2) L'article, l'avis au vendeur et les signalements liés, en une seule fois
  const lies = await getDocs(query(collection(db, "signalements"), where("cibleId", "==", s.cibleId)));
  const lot = writeBatch(db);
  lot.delete(ref);
  lot.set(doc(collection(db, "avis")), {
    uid: p.vendeurId, type: "article_supprime", nom: p.nom || p.type || "Article",
    motif: MOTIFS[s.motif] || s.motif, lu: false, createdAt: serverTimestamp()
  });
  lies.forEach((d) => lot.update(d.ref, { statut: "traite" }));
  await lot.commit();
}

async function suspendre(s, jours) {
  const uid = s.type === "article" ? s.vendeurId : s.cibleId;
  if (!confirm(`Suspendre ce compte pendant ${jours} jour(s) ?`)) return;
  const lot = writeBatch(db);
  lot.set(doc(db, "suspensions", uid), {
    suspendu: true, jours, motif: MOTIFS[s.motif] || s.motif,
    jusqua: Timestamp.fromMillis(Date.now() + jours * 864e5), createdAt: serverTimestamp()
  });
  lot.update(doc(db, "signalements", s.id), { statut: "traite" });
  await lot.commit();
  alert("Compte suspendu.");
}

liste?.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-act]");
  if (!b) return;
  const s = signalements.get(b.dataset.id);
  b.disabled = true;
  try {
    if (b.dataset.act === "traiter") await traiter(s.id);
    else if (b.dataset.act === "supprimer") await supprimerArticle(s);
    else await suspendre(s, Number(b.closest(".sg-actions").querySelector("select").value));
  } catch (err) {
    console.error(err);
    alert("Échec : " + err.message);
  } finally { b.disabled = false; }
});

let premier = true;
onAuthStateChanged(getAuth(app), (u) => {
  if (!u || u.email !== ADMIN) return;
  onSnapshot(query(collection(db, "signalements"), where("statut", "==", "nouveau")), async (snap) => {
    const n = snap.size;
    if (carte) {
      const badge = carte.querySelector(".sg-badge");
      badge.hidden = !n;
      badge.textContent = n > 99 ? "99+" : n;
      carte.querySelector(".sg-txt span").textContent = n ? `${n} à traiter` : "Rien à traiter";
    }
    if (liste) {
      const tries = [...snap.docs].sort((a, b) => (b.data().createdAt?.toMillis() || 0) - (a.data().createdAt?.toMillis() || 0));
      await dessiner(tries);
      if (premier && location.hash === "#signalements") document.getElementById("signalements").scrollIntoView();
      premier = false;
    }
  }, (err) => {
    console.error("signalements :", err);
    const msg = "Lecture impossible : vérifiez les règles Firestore.";
    if (carte) carte.querySelector(".sg-txt span").textContent = msg;
    if (liste) liste.innerHTML = `<p class="sg-vide">${msg}</p>`;
  });
});