// f237-frontend/src/services/api.js
// Petit client pour l'API F237 : get / post / put / delete.
// - Envoie le jeton de connexion (localStorage « f237_token ») quand il y en a un :
//   indispensable pour les routes protégées (paris, profil...). Les routes publiques l'ignorent.
// - En cas d'erreur, le message renvoyé par l'API ({ "message": "..." }) est gardé dans
//   err.message (ex. « Solde insuffisant pour miser 50 points. »).

const API_BASE_URL = 'http://localhost:5257/api';
const CLE_JETON = 'f237_token';

function entetes(avecCorps) {
  const h = {};
  if (avecCorps) h['Content-Type'] = 'application/json';
  try {
    const jeton = localStorage.getItem(CLE_JETON);
    if (jeton) h.Authorization = `Bearer ${jeton}`;
  } catch {
    // stockage indisponible : on continue sans jeton
  }
  return h;
}

async function requete(methode, endpoint, corps) {
  const avecCorps = corps !== undefined;
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: methode,
    headers: entetes(avecCorps),
    body: avecCorps ? JSON.stringify(corps) : undefined,
  });

  // Réponse vide (204, ou texte simple) : on ne force pas le JSON
  const texte = await response.text();
  let donnees = null;
  if (texte) {
    try { donnees = JSON.parse(texte); } catch { donnees = texte; }
  }

  if (!response.ok) {
    const message = (donnees && typeof donnees === 'object' && donnees.message)
      || (typeof donnees === 'string' && donnees.length < 300 ? donnees : null)
      || `Erreur: ${response.status}`;
    const erreur = new Error(message);
    erreur.status = response.status;
    erreur.data = donnees;
    throw erreur;
  }
  return donnees;
}

export const api = {
  get: (endpoint) => requete('GET', endpoint),
  post: (endpoint, corps = {}) => requete('POST', endpoint, corps),
  put: (endpoint, corps = {}) => requete('PUT', endpoint, corps),
  delete: (endpoint) => requete('DELETE', endpoint),
};

export default api;