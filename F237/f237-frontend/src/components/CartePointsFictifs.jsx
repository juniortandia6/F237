// f237-frontend/src/components/CartePointsFictifs.jsx
// Encadré qui rappelle que les points F237 sont fictifs (remplace l'ancienne carte « Convertir en FCFA »,
// qui contredisait les conditions d'utilisation et ressemblait à du pari d'argent réel).
// Utilisé sur la page Fantasy (Jouer) et sur le profil.

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import theme from '../theme';

function CartePointsFictifs() {
  const { t } = useTranslation();
  return (
    <div style={{ borderRadius: '16px', overflow: 'hidden', background: 'linear-gradient(135deg, #eaf6ee, #d9efe1)', border: '1px solid #c5e3cf' }}>
      <div style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: theme.greenDeep ?? '#0f3d26', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: '8px' }}>
          <ShieldCheck size={16} /> {t('jouer.pointsFictifs.titre')}
        </div>
        <p style={{ fontSize: '14px', lineHeight: 1.55, color: '#2c4a38', marginBottom: '14px' }}>
          {t('jouer.pointsFictifs.texte')}
        </p>
        <Link to="/conditions" className="group"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 800, color: theme.green, textDecoration: 'none' }}>
          {t('jouer.pointsFictifs.lien')}
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </div>
  );
}

export default CartePointsFictifs;