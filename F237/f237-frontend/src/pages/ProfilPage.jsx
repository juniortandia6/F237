// f237-frontend/src/pages/ProfilPage.jsx
// Profil du membre, dans le style des autres pages :
// - bande sombre : avatar, nom, email, date d'inscription + 4 statistiques
// - zone claire : historique des paris (filtres, résultat, points) + colonne (rappel points fictifs, accès rapides)

import { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Trophy, TrendingUp, Calendar, Mail, LogOut, Coins, Target,
  Loader2, AlertCircle, ArrowRight, Dices, CalendarDays, ListChecks, CheckCircle2, XCircle, Clock, RotateCcw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/authService';
import { pariService } from '../services/pariService';
import { locale } from '../i18n';
import theme from '../theme';
import CartePointsFictifs from '../components/CartePointsFictifs';
import { useEcranMobile } from '../hooks/useEcranMobile';

// ── Couleurs de la zone claire (mêmes que les autres pages) ─────────────
const CLAIR = {
  fond: '#eef1ef',
  carte: '#ffffff',
  bord: '#e2e7e4',
  texte: '#141414',
  doux: '#6b7470',
  tuile: '#f2f4f3',
  vert: '#14532f',
};
const CHIFFRES = '"Barlow Condensed", Arial, sans-serif';
const MARQUEUR = 'var(--font-titres)';
const CONTENEUR = { position: 'relative', maxWidth: '1150px', margin: '0 auto', padding: '0 var(--marge-page)', boxSizing: 'content-box' };
const FOND_BANDE = `linear-gradient(120deg, ${theme.greenDeep} 0%, #12462c 45%, #0f3a25 100%)`;

function EclatsBande() {
  return (
    <svg viewBox="0 0 1440 600" preserveAspectRatio="none" aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <polygon points="0,600 0,380 260,0 420,0" fill="#1f9d55" opacity="0.22" />
      <polygon points="160,600 520,0 640,0 330,600" fill="#3ccf7a" opacity="0.10" />
      <polygon points="1440,0 1440,260 1180,600 1010,600" fill="#e1252b" opacity="0.16" />
      <polygon points="1300,0 1440,0 1440,90 1240,420" fill="#fcd116" opacity="0.10" />
      <polygon points="760,600 980,180 1060,180 900,600" fill="#1f9d55" opacity="0.10" />
    </svg>
  );
}

// Carte blanche avec titre (même composant que sur les fiches club / match)
function Carte({ titre, icone: Icone, children, style }) {
  return (
    <div style={{ backgroundColor: CLAIR.carte, border: `1px solid ${CLAIR.bord}`, borderRadius: '16px', overflow: 'hidden', ...style }}>
      {titre && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 20px', borderBottom: `1px solid ${CLAIR.bord}`, fontSize: '16px', fontWeight: 800, color: CLAIR.texte }}>
          {Icone && <Icone size={17} color={CLAIR.vert} />}
          {titre}
        </div>
      )}
      {children}
    </div>
  );
}

// Écran centré (chargement / erreur)
function EcranCentre({ children }) {
  return (
    <div style={{ backgroundColor: CLAIR.fond, minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
      {children}
    </div>
  );
}

// ── Historique des paris ────────────────────────────────────────────────
const PAR_PAGE = 10;
const FILTRES = ['tout', 'EnAttente', 'Gagné', 'Perdu', 'Remboursé'];

function LogoMini({ url, nom, taille = 26 }) {
  return url
    ? <img src={url} alt="" style={{ width: taille, height: taille, objectFit: 'contain', flexShrink: 0 }} />
    : <span style={{ width: taille, height: taille, borderRadius: '50%', backgroundColor: CLAIR.tuile, color: CLAIR.doux, fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {nom?.substring(0, 2).toUpperCase()}
      </span>;
}

// Couleur et icône du statut d'un pari
const STATUT = {
  EnAttente: { icone: Clock, fond: '#fff4cc', texte: '#7a5b00', trait: '#f2c200' },
  Gagné: { icone: CheckCircle2, fond: '#e3f4ea', texte: '#14532f', trait: '#1f9d55' },
  Perdu: { icone: XCircle, fond: '#fde8e8', texte: '#9b1c1c', trait: '#e1252b' },
  // Match annulé ou reporté trop longtemps : mise rendue
  Remboursé: { icone: RotateCcw, fond: '#eceff1', texte: '#4b5563', trait: '#9ca3af' },
};

const PETIT_TITRE = { fontSize: '10px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase', color: CLAIR.doux };

// Une équipe dans l'affiche : logo, nom, score (aligné à droite)
function LigneEquipe({ logo, nom, score, gagnante, choisie }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '24px minmax(0,1fr) 22px', alignItems: 'center', gap: '10px' }}>
      <LogoMini url={logo} nom={nom} taille={24} />
      <span style={{
        fontSize: '14px', fontWeight: choisie ? 800 : 600, color: CLAIR.texte,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>{nom}</span>
      <span style={{ fontFamily: CHIFFRES, fontSize: '18px', fontWeight: 800, textAlign: 'right', color: gagnante ? CLAIR.texte : CLAIR.doux }}>
        {score ?? ''}
      </span>
    </div>
  );
}

// Un pari : [date] [affiche] [ton choix] [résultat], dans une carte avec un trait de couleur à gauche
function LignePari({ p }) {
  const { t } = useTranslation();
  const mobile = useEcranMobile();
  const s = STATUT[p.statut] ?? STATUT.EnAttente;
  const IconeStatut = s.icone;
  const joue = p.scoreDomicile != null && p.scoreExterieur != null;
  const d = new Date(p.dateMatch);
  const choix = p.pronostic === 'Domicile' ? { code: '1', nom: p.equipeDomicile }
    : p.pronostic === 'Nul' ? { code: 'X', nom: t('jouer.matchNul') }
    : { code: '2', nom: p.equipeExterieur };

  const points = p.statut === 'Gagné' ? { texte: `+${(p.gainPotentiel ?? 0).toLocaleString(locale())}`, couleur: s.texte, note: t('profil.gagnes') }
    : p.statut === 'Perdu' ? { texte: `−${p.mise.toLocaleString(locale())}`, couleur: s.texte, note: t('profil.perdus') }
    : p.statut === 'Remboursé' ? { texte: `+${p.mise.toLocaleString(locale())}`, couleur: s.texte, note: t('profil.rembourses') }
    : { texte: (p.gainPotentiel ?? 0).toLocaleString(locale()), couleur: CLAIR.texte, note: t('profil.gainPossible') };

  return (
    <Link to={`/matchs/${p.matchId}`} className="transition-all hover:-translate-y-px hover:shadow-md"
      style={{
        display: 'grid', alignItems: 'center',
        gridTemplateColumns: mobile ? '48px minmax(0,1fr)' : '56px minmax(0,1.3fr) minmax(0,1fr) 120px',
        gap: mobile ? '12px 14px' : '20px',
        padding: mobile ? '14px 14px 14px 16px' : '16px 20px 16px 18px',
        borderRadius: '14px', border: `1px solid ${CLAIR.bord}`, borderLeft: `4px solid ${s.trait}`,
        backgroundColor: '#fff', textDecoration: 'none', color: CLAIR.texte,
      }}>
      {/* Date du match */}
      <div style={{ textAlign: 'center', padding: '6px 0', borderRadius: '10px', backgroundColor: CLAIR.tuile }}>
        <div style={{ fontFamily: CHIFFRES, fontSize: '24px', fontWeight: 800, lineHeight: 1 }}>{d.getDate()}</div>
        <div style={{ ...PETIT_TITRE, marginTop: '2px' }}>{d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')}</div>
      </div>

      {/* Affiche : une équipe par ligne, scores alignés */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
        <LigneEquipe logo={p.logoDomicile} nom={p.equipeDomicile} score={joue ? p.scoreDomicile : null}
          gagnante={joue && p.scoreDomicile > p.scoreExterieur} choisie={p.pronostic === 'Domicile'} />
        <LigneEquipe logo={p.logoExterieur} nom={p.equipeExterieur} score={joue ? p.scoreExterieur : null}
          gagnante={joue && p.scoreExterieur > p.scoreDomicile} choisie={p.pronostic === 'Extérieur'} />
      </div>

      {/* Ton choix + mise × cote */}
      <div style={{ minWidth: 0, gridColumn: mobile ? '1 / -1' : 'auto', display: 'flex', flexDirection: mobile ? 'row' : 'column', alignItems: mobile ? 'center' : 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={PETIT_TITRE}>{t('profil.tonChoix')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', minWidth: 0 }}>
            <span style={{ width: '24px', height: '24px', borderRadius: '7px', backgroundColor: CLAIR.vert, color: '#fff', fontSize: '12px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {choix.code}
            </span>
            <span style={{ fontSize: '14px', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{choix.nom}</span>
          </div>
        </div>
        <div style={{ fontSize: '12px', fontWeight: 700, color: CLAIR.doux, whiteSpace: 'nowrap' }}>
          {p.mise} {t('commun.pts')} <span style={{ opacity: 0.6 }}>×</span> {Number(p.cote ?? 0).toFixed(2)}
        </div>
      </div>

      {/* Résultat */}
      <div style={{
        gridColumn: mobile ? '1 / -1' : 'auto',
        display: 'flex', flexDirection: mobile ? 'row' : 'column', alignItems: mobile ? 'center' : 'flex-end',
        justifyContent: 'space-between', gap: '6px',
        paddingTop: mobile ? '10px' : 0, borderTop: mobile ? `1px dashed ${CLAIR.bord}` : 'none',
      }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', backgroundColor: s.fond, color: s.texte, fontSize: '12px', fontWeight: 800 }}>
          <IconeStatut size={13} /> {t(`profil.statuts.${p.statut}`, p.statut)}
        </span>
        <div style={{ textAlign: mobile ? 'right' : 'right' }}>
          <div style={{ fontFamily: CHIFFRES, fontSize: '24px', fontWeight: 800, color: points.couleur, lineHeight: 1 }}>
            {points.texte} <span style={{ fontSize: '12px', color: CLAIR.doux }}>{t('commun.pts')}</span>
          </div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: CLAIR.doux, marginTop: '2px' }}>{points.note}</div>
        </div>
      </div>
    </Link>
  );
}

function HistoriqueParis({ paris }) {
  const { t } = useTranslation();
  const [filtre, setFiltre] = useState('tout');
  const [nb, setNb] = useState(PAR_PAGE);
  const liste = filtre === 'tout' ? paris : paris.filter(p => p.statut === filtre);

  return (
    <>
      {/* Filtres */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', padding: '12px 20px', borderBottom: `1px solid ${CLAIR.bord}` }}>
        {FILTRES.map(f => {
          const actif = filtre === f;
          const n = f === 'tout' ? paris.length : paris.filter(p => p.statut === f).length;
          // « Remboursé » n'apparaît que s'il y a des paris remboursés
          if (f === 'Remboursé' && n === 0 && !actif) return null;
          return (
            <button key={f} onClick={() => { setFiltre(f); setNb(PAR_PAGE); }}
              style={{
                padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', fontSize: '13px', fontWeight: 800,
                border: `1px solid ${actif ? CLAIR.vert : CLAIR.bord}`,
                backgroundColor: actif ? CLAIR.vert : '#fff', color: actif ? '#fff' : CLAIR.doux,
              }}>
              {f === 'tout' ? t('jouer.tout') : t(`profil.statuts.${f}`, f)} · {n}
            </button>
          );
        })}
      </div>

      {liste.length === 0 ? (
        <p style={{ padding: '32px 20px', textAlign: 'center', color: CLAIR.doux, fontSize: '14px' }}>{t('profil.aucunDansFiltre')}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px', backgroundColor: '#f7f9f8' }}>
          {liste.slice(0, nb).map(p => <LignePari key={p.id} p={p} />)}
        </div>
      )}

      {liste.length > nb && (
        <button onClick={() => setNb(n => n + PAR_PAGE)}
          style={{ width: '100%', padding: '14px', border: 'none', borderTop: `1px solid ${CLAIR.bord}`, background: '#fff', cursor: 'pointer', color: CLAIR.vert, fontWeight: 800, fontSize: '14px' }}>
          {t('profil.voirPlus', { count: Math.min(PAR_PAGE, liste.length - nb) })}
        </button>
      )}
    </>
  );
}

// ── Page ────────────────────────────────────────────────────────────────
function ProfilPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  // null = chargement en cours ; sinon { profil } ou { erreur: true }
  const [etat, setEtat] = useState(null);
  // Historique des paris (null = chargement)
  const [paris, setParis] = useState(null);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    authService.getProfil()
      .then(profil => { if (!ignore) setEtat({ profil }); })
      .catch(() => { if (!ignore) setEtat({ erreur: true }); });
    pariService.mesParis()
      .then(liste => { if (!ignore) setParis(liste ?? []); })
      .catch(() => { if (!ignore) setParis([]); });
    return () => { ignore = true; };
  }, [user]);

  // Pas connecté : direction la page de connexion
  if (!user) return <Navigate to="/login" replace />;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (etat === null) {
    return (
      <EcranCentre>
        <p style={{ display: 'flex', alignItems: 'center', gap: '8px', color: CLAIR.doux }}>
          <Loader2 size={18} className="animate-spin" /> {t('profil.chargement')}
        </p>
      </EcranCentre>
    );
  }

  if (etat.erreur || !etat.profil) {
    return (
      <EcranCentre>
        <div style={{ textAlign: 'center' }}>
          <AlertCircle size={40} color={theme.red} style={{ margin: '0 auto 12px' }} />
          <p style={{ fontSize: '18px', fontWeight: 800, color: CLAIR.texte, marginBottom: '10px' }}>{t('profil.erreur')}</p>
          <Link to="/" style={{ color: CLAIR.vert, fontWeight: 700 }}>← {t('nav.accueil')}</Link>
        </div>
      </EcranCentre>
    );
  }

  const profil = etat.profil;
  const solde = profil.soldePoints ?? 0;
  // Statistiques calculées depuis l'historique quand il est chargé
  // (réussite = gagnés / paris réglés : un pari en attente n'est ni gagné ni perdu)
  const nbParis = paris ? paris.length : (profil.nbParis ?? 0);
  const regles = (paris ?? []).filter(p => p.statut === 'Gagné' || p.statut === 'Perdu');
  const reussite = paris
    ? (regles.length ? `${Math.round(100 * regles.filter(p => p.statut === 'Gagné').length / regles.length)}%` : '—')
    : (nbParis > 0 ? `${profil.tauxReussite ?? 0}%` : '—');
  const initiales = `${profil.prenom?.[0] ?? ''}${profil.nom?.[0] ?? ''}`.toUpperCase();
  const depuis = profil.dateInscription
    ? new Date(profil.dateInscription).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  const stats = [
    { icone: Coins, label: t('profil.stats.points'), valeur: solde.toLocaleString(locale()), couleur: theme.yellow, texteIcone: '#3a2c00' },
    { icone: Trophy, label: t('profil.stats.classement'), valeur: profil.classementGeneral ? `#${profil.classementGeneral}` : '—', couleur: theme.greenBright, texteIcone: '#0f3d26' },
    { icone: Target, label: t('profil.stats.paris'), valeur: nbParis, couleur: '#ff6b6f', texteIcone: '#4a0b0d' },
    { icone: TrendingUp, label: t('profil.stats.reussite'), valeur: reussite, couleur: '#8fb3ff', texteIcone: '#0d1f4a' },
  ];

  const raccourcis = [
    { to: '/jouer', icone: Dices, label: t('profil.raccourcis.parier') },
    { to: '/matchs', icone: CalendarDays, label: t('profil.raccourcis.calendrier') },
    { to: '/classement', icone: ListChecks, label: t('profil.raccourcis.classement') },
  ];

  return (
    <div>
      {/* ── ZONE HAUTE ─────────────────────────────────────────────────── */}
      <section style={{ position: 'relative', overflow: 'hidden', background: FOND_BANDE, padding: '48px 0 52px' }}>
        <EclatsBande />
        <div style={CONTENEUR}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px', flexWrap: 'wrap', marginBottom: '32px' }}>
            {/* Avatar + identité */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '24px', minWidth: 0 }}>
              <span style={{
                width: '112px', height: '112px', borderRadius: '50%', flexShrink: 0,
                background: `linear-gradient(135deg, ${theme.green}, #0f3d26)`,
                border: `3px solid ${theme.yellow}`, boxShadow: '0 14px 34px rgba(0,0,0,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontFamily: CHIFFRES, fontSize: '44px', fontWeight: 800, letterSpacing: '1px',
              }}>
                {initiales || '?'}
              </span>
              <div style={{ minWidth: 0 }}>
                <p style={{ color: theme.yellow, fontSize: '13px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '6px' }}>
                  {t('profil.surtitre')}
                </p>
                <h1 style={{ color: '#fff', fontSize: '52px', fontWeight: 400, lineHeight: 1.05, fontFamily: MARQUEUR, marginBottom: '12px' }}>
                  {profil.prenom} {profil.nom}
                </h1>
                <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap' }}>
                  {profil.email && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'rgba(255,255,255,0.8)', fontSize: '14px' }}>
                      <Mail size={15} /> {profil.email}
                    </span>
                  )}
                  {depuis && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'rgba(255,255,255,0.8)', fontSize: '14px' }}>
                      <Calendar size={15} /> {t('profil.membreDepuis', { date: depuis })}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Déconnexion */}
            <button onClick={handleLogout}
              className="transition-colors"
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 20px', borderRadius: '999px', cursor: 'pointer',
                border: '1.5px solid rgba(255,255,255,0.45)', background: 'transparent', color: '#fff', fontSize: '14px', fontWeight: 700,
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}>
              <LogOut size={16} /> {t('profil.deconnexion')}
            </button>
          </div>

          {/* Statistiques */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map(({ icone: Icone, label, valeur, couleur, texteIcone }) => (
              <div key={label} style={{
                display: 'flex', alignItems: 'center', gap: '16px', padding: '18px 20px', borderRadius: '16px',
                backgroundColor: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.13)', backdropFilter: 'blur(6px)',
              }}>
                <span style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: couleur, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icone size={22} color={texteIcone} />
                </span>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'rgba(255,255,255,0.6)', letterSpacing: '1px', textTransform: 'uppercase' }}>{label}</div>
                  <div style={{ fontFamily: CHIFFRES, fontSize: '34px', fontWeight: 800, color: '#fff', lineHeight: 1.05 }}>{valeur}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ZONE BASSE ─────────────────────────────────────────────────── */}
      <section style={{ backgroundColor: CLAIR.fond, minHeight: '420px', padding: '36px 0 64px' }}>
        <div style={CONTENEUR}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" style={{ alignItems: 'start' }}>

            {/* Historique des paris */}
            <Carte titre={t('profil.historique')} icone={Target}>
              {paris === null ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: CLAIR.doux }}>
                  <Loader2 size={20} className="animate-spin" />
                </div>
              ) : paris.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 24px' }}>
                  <span style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#e8f3ec', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                    <Dices size={26} color={CLAIR.vert} />
                  </span>
                  <p style={{ fontSize: '18px', fontWeight: 800, color: CLAIR.texte, marginBottom: '6px' }}>{t('profil.aucunPari')}</p>
                  <p style={{ fontSize: '14px', color: CLAIR.doux, marginBottom: '18px' }}>{t('profil.aucunPariTexte')}</p>
                  <Link to="/jouer" className="transition-all hover:brightness-110"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 22px', borderRadius: '999px',
                      backgroundColor: theme.green, color: '#fff', fontWeight: 800, fontSize: '15px', textDecoration: 'none',
                      boxShadow: '0 8px 20px rgba(31,157,85,0.3)',
                    }}>
                    {t('profil.commencer')} <ArrowRight size={16} />
                  </Link>
                </div>
              ) : (
                <HistoriqueParis paris={paris} />
              )}
            </Carte>

            {/* Colonne de droite */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Rappel : points fictifs (même carte que sur Fantasy) */}
              <CartePointsFictifs />

              {/* Accès rapides */}
              <Carte titre={t('profil.accesRapides')}>
                {raccourcis.map(({ to, icone: Icone, label }, i) => (
                  <Link key={to} to={to} className="group transition-colors hover:bg-[#f7f9f8]"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '12px', padding: '13px 20px',
                      borderTop: i ? `1px solid ${CLAIR.bord}` : 'none', textDecoration: 'none', color: CLAIR.texte,
                    }}>
                    <span style={{ width: '34px', height: '34px', borderRadius: '10px', backgroundColor: '#e8f3ec', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icone size={16} color={CLAIR.vert} />
                    </span>
                    <span style={{ flex: 1, fontSize: '15px', fontWeight: 700 }}>{label}</span>
                    <ArrowRight size={15} color={CLAIR.doux} className="transition-transform group-hover:translate-x-1" />
                  </Link>
                ))}
              </Carte>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}

export default ProfilPage;