// f237-frontend/src/services/pariService.js
// Paris Fantasy (points fictifs). Le joueur est celui du jeton : on n'envoie jamais son id.
import api from './api';

export const pariService = {
  // pronostic : 'dom' / 'nul' / 'ext' ; la cote est relue par le serveur
  placer: (matchId, pronostic, mise) => api.post('/paris', { matchId, pronostic, mise }),
  mesParis: () => api.get('/paris/moi'),
  solde: () => api.get('/paris/solde'),
  // Classement des joueurs : les n premiers + mon rang
  classement: (n = 5) => api.get(`/fantasy/classement?top=${n}`),
};