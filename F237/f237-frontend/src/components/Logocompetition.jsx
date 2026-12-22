// f237-frontend/src/components/LogoCompetition.jsx
// Logo officiel d'une compétition (MTN Elite One / Elite Two), dans une pastille blanche arrondie.
// Les fichiers sont dans public/competitions/ (copies locales des logos fournis par API-Football :
// l'API demande de stocker ses images chez soi plutôt que de les appeler à chaque affichage).
// Utilisation à titre d'identification seulement : les logos appartiennent à leurs propriétaires.
// Coupe sans logo (Super Coupe) : trophée dans la même pastille.
import { Trophy } from 'lucide-react';
import { TOUTES_COMPETITIONS, COUPES } from '../data/saisons';
import theme from '../theme';

function LogoCompetition({ cle, size = 22 }) {
  const comp = TOUTES_COMPETITIONS.find(c => c.cle === cle);
  if (comp && !comp.logo && COUPES.includes(comp)) {
    return (
      <span aria-hidden="true" style={{
        width: `${size}px`, height: `${size}px`, borderRadius: '6px', backgroundColor: '#fff',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <Trophy size={Math.round(size * 0.62)} color={theme.yellow ?? '#d4a017'} strokeWidth={2.4} style={{ filter: 'drop-shadow(0 0 0.5px #8a6a00)' }} />
      </span>
    );
  }
  if (!comp?.logo) return null;
  return (
    <span style={{
      width: `${size}px`, height: `${size}px`, borderRadius: '6px', backgroundColor: '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden',
    }}>
      <img src={comp.logo} alt="" aria-hidden="true" draggable={false} loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        onError={e => { e.currentTarget.parentElement.style.display = 'none'; }} />
    </span>
  );
}

export default LogoCompetition;