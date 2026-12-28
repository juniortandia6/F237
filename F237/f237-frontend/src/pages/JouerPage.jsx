// f237-frontend/src/pages/JouerPage.jsx
// Fantasy / paris, dans le style des autres pages :
// - non connecté : bande sombre avec présentation + boutons
// - connecté : bande sombre (salut + stats) puis zone claire (paris + classement des joueurs)
// - paris : une journée = un bloc ; ses matchs défilent à l'horizontale (carrousel, comme l'accueil)

import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { locale } from '../i18n';
import { Trophy, TrendingUp, Users, Plus, Loader2, Gift, Target, Coins, ShieldCheck, ArrowRight, CalendarDays, Info, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { matchService } from '../services/matchService';
import { pariService } from '../services/pariService';
import { COMPETITIONS, SAISONS_DB, ANNEE_ACTUELLE } from '../data/saisons';
import theme from '../theme';
import { useEcranMobile } from '../hooks/useEcranMobile';
import CartePointsFictifs from '../components/CartePointsFictifs';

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

const MISE_MIN = 10;
const MISE_MAX = 500;
const MISE_DEFAUT = 50;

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

const heure = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const jourCourt = (iso) => new Date(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });

// "sam. 7 nov." ou "sam. 7 – dim. 8 nov."
function plageDates(matchs) {
  const premier = new Date(matchs[0].dateMatch);
  const dernier = new Date(matchs[matchs.length - 1].dateMatch);
  if (premier.toDateString() === dernier.toDateString()) return jourCourt(premier);
  return `${premier.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric' })} – ${jourCourt(dernier)}`;
}

const numeroJournee = (m) => {
  const brut = m.journee ?? m.numeroJournee ?? m.round ?? null;
  const n = typeof brut === 'string' ? parseInt(brut.match(/\d+/)?.[0] ?? '', 10) : brut;
  return Number.isFinite(n) ? n : null;
};

// Les 2 prochaines journées d'une compétition, à partir des matchs à venir.
// Avec le numéro de journée : on le suit. Sinon : une journée = un bloc de matchs
// rapprochés (un nouveau bloc commence 4 jours après le premier match du bloc).
function deuxProchainesJournees(matchs) {
  if (matchs.length === 0) return [];
  if (matchs.every(m => numeroJournee(m) != null)) {
    const numeros = [...new Set(matchs.map(numeroJournee))].sort((a, b) => a - b).slice(0, 2);
    return numeros.map(n => ({ numero: n, matchs: matchs.filter(m => numeroJournee(m) === n) }));
  }
  const blocs = [];
  for (const m of matchs) {
    const dernier = blocs[blocs.length - 1];
    if (dernier && new Date(m.dateMatch) - new Date(dernier.matchs[0].dateMatch) < 4 * 86400000) dernier.matchs.push(m);
    else if (blocs.length < 2) blocs.push({ numero: null, matchs: [m] });
    else break;
  }
  return blocs;
}

function Logo({ equipe, taille = 28 }) {
  return equipe?.logoUrl
    ? <img src={equipe.logoUrl} alt="" style={{ width: taille, height: taille, objectFit: 'contain', flexShrink: 0 }} />
    : <span style={{
        width: taille, height: taille, borderRadius: '50%', backgroundColor: CLAIR.tuile, color: CLAIR.doux, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: taille / 3,
      }}>{equipe?.nom?.substring(0, 2).toUpperCase()}</span>;
}

// Cotes 1 / X / 2 du match, venues du backend (mises à jour toutes les 6 h) :
// - p.cotesEstimees = false : moyenne des bookmakers (API-Football, 1 à 7 jours avant le match)
// - p.cotesEstimees = true  : calculées par F237 à partir des résultats de la saison
// null = aucune cote encore (le backend n'a pas encore tourné pour ce match).
// type = clé de traduction jouer.cotes.<type>
function cotesDuMatch(p) {
  if (p.coteDomicile == null || p.coteNul == null || p.coteExterieur == null) return null;
  return [
    { label: '1', cote: Number(p.coteDomicile), type: 'dom' },
    { label: 'X', cote: Number(p.coteNul), type: 'nul' },
    { label: '2', cote: Number(p.coteExterieur), type: 'ext' },
  ];
}

const LARGEUR_CARTE = 272;   // carte d'un match dans le carrousel
const ECART_CARTES = 14;

// Flèches du carrousel (cachées sur téléphone par .fleche-carrousel : on y fait défiler au doigt)
const FLECHE = (cote) => ({
  position: 'absolute', top: '50%', [cote]: '6px', transform: 'translateY(-50%)',
  width: '38px', height: '38px', borderRadius: '50%', backgroundColor: '#fff', border: `1px solid ${CLAIR.bord}`,
  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  boxShadow: '0 4px 14px rgba(20,40,30,0.18)', zIndex: 2,
});

// ── Carte d'un match : heure, équipes, cotes 1 / X / 2, puis mise quand une cote est choisie ──
function CartePari({ p, selection, onSelection, mise, onMise, solde, monPari, onParier, envoi, erreur }) {
  const { t } = useTranslation();
  const miseMax = Math.max(MISE_MIN, Math.min(solde, MISE_MAX));
  const miseActuelle = Math.min(mise ?? MISE_DEFAUT, miseMax);
  const cotes = cotesDuMatch(p);
  const coteChoisie = cotes?.find(c => c.type === selection);
  const gain = coteChoisie ? Math.floor(miseActuelle * coteChoisie.cote) : null;
  const pasAssez = solde < MISE_MIN;
  const nomChoix = selection === 'dom' ? p.equipeDomicile?.nom : selection === 'ext' ? p.equipeExterieur?.nom : t('jouer.matchNul');
  // Pari déjà placé : l'API renvoie Pronostic = "Domicile" / "Nul" / "Extérieur"
  const nomPari = monPari && (monPari.pronostic === 'Domicile' ? p.equipeDomicile?.nom : monPari.pronostic === 'Nul' ? t('jouer.matchNul') : p.equipeExterieur?.nom);

  return (
    <article style={{
      flex: `0 0 ${LARGEUR_CARTE}px`, scrollSnapAlign: 'start', display: 'flex', flexDirection: 'column',
      borderRadius: '14px', border: `1.5px solid ${selection ? theme.green : CLAIR.bord}`,
      backgroundColor: selection ? '#f6faf7' : CLAIR.carte, overflow: 'hidden',
      boxShadow: selection ? '0 8px 20px rgba(31,157,85,0.14)' : '0 1px 2px rgba(20,40,30,0.05)',
      transition: 'border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease',
    }}>
      {/* Affiche : logo – heure – logo, comme les cartes « Prochains matchs » de l'accueil */}
      <Link to={`/matchs/${p.id}`} title={t('jouer.voirMatch')} style={{ textDecoration: 'none', color: CLAIR.texte, padding: '14px 14px 10px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: '8px' }}>
          <span style={{ display: 'flex', justifyContent: 'center' }}><Logo equipe={p.equipeDomicile} taille={42} /></span>
          <span style={{ textAlign: 'center' }}>
            <span style={{ display: 'block', fontFamily: CHIFFRES, fontSize: '24px', fontWeight: 800, lineHeight: 1 }}>{heure(p.dateMatch)}</span>
            <span style={{ display: 'block', marginTop: '3px', fontSize: '11px', fontWeight: 700, color: CLAIR.doux, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              {new Date(p.dateMatch).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </span>
          <span style={{ display: 'flex', justifyContent: 'center' }}><Logo equipe={p.equipeExterieur} taille={42} /></span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
          {[p.equipeDomicile, p.equipeExterieur].map((e, i) => (
            <span key={i} title={e?.nom} style={{
              fontSize: '14px', fontWeight: 800, lineHeight: 1.25, textAlign: 'center',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: '35px',
            }}>{e?.nom}</span>
          ))}
        </div>
      </Link>

      {/* Pari déjà placé sur ce match : récapitulatif à la place des cotes */}
      {monPari ? (
        <div style={{ margin: '0 12px 12px', padding: '12px', borderRadius: '10px', backgroundColor: '#e8f3ec', border: `1px solid ${theme.green}33`, display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center', textAlign: 'center' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: CLAIR.vert }}>
            <CheckCircle2 size={15} /> {t('jouer.pariPlace')}
          </span>
          <span style={{ fontSize: '13px', fontWeight: 700, color: CLAIR.texte, lineHeight: 1.35 }}>
            {t('jouer.recapPari', { n: monPari.mise, choix: nomPari, cote: Number(monPari.cote ?? 0).toFixed(2) })}
          </span>
          <span style={{ fontSize: '12px', fontWeight: 700, color: CLAIR.doux }}>{t('jouer.gainPotentiel', { n: monPari.gainPotentiel })}</span>
        </div>
      ) : !cotes ? (
        <div style={{ margin: '0 12px 12px', padding: '12px 8px', borderRadius: '10px', backgroundColor: CLAIR.tuile, textAlign: 'center', fontSize: '12px', fontWeight: 700, color: CLAIR.doux, lineHeight: 1.35 }}>
          {p.equipeDomicile?.division === 1 ? t('jouer.pasDeCotesEliteTwo') : t('jouer.cotesBientot')}
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', padding: '0 12px 12px' }}>
        {cotes.map(c => {
          const actif = selection === c.type;
          return (
            <button key={c.type} onClick={() => onSelection(c.type)} aria-pressed={actif}
              className="transition-all hover:-translate-y-px"
              title={t(`jouer.cotes.${c.type}`)}
              style={{
                padding: '8px 4px', borderRadius: '10px', cursor: 'pointer', textAlign: 'center',
                border: `1.5px solid ${actif ? theme.green : CLAIR.bord}`,
                backgroundColor: actif ? theme.green : CLAIR.tuile,
                color: actif ? '#fff' : CLAIR.texte,
                boxShadow: actif ? '0 6px 14px rgba(31,157,85,0.28)' : 'none',
              }}>
              <div style={{ fontSize: '11px', fontWeight: 800, opacity: actif ? 0.85 : 0.55 }}>{c.label}</div>
              <div style={{ fontFamily: CHIFFRES, fontSize: '20px', fontWeight: 800, lineHeight: 1.05 }}>{c.cote.toFixed(2)}</div>
            </button>
          );
        })}
      </div>
      )}

      {/* Source des cotes : bookmakers ou calcul F237 */}
      {cotes && !monPari && (
        <div title={t(p.cotesEstimees ? 'jouer.sourceCotes.f237Info' : 'jouer.sourceCotes.bookmakerInfo')}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', margin: '-4px 12px 10px', fontSize: '11px', fontWeight: 700, color: CLAIR.doux }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: p.cotesEstimees ? theme.yellow : theme.green }} />
          {t(p.cotesEstimees ? 'jouer.sourceCotes.f237' : 'jouer.sourceCotes.bookmaker')}
        </div>
      )}

      {/* Mise + validation (seulement quand une cote est choisie) */}
      {selection && cotes && !monPari && (
        <div style={{ padding: '12px', borderTop: `1px solid ${CLAIR.bord}`, backgroundColor: '#fff', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {pasAssez ? (
            <p style={{ fontSize: '13px', color: theme.red, fontWeight: 600 }}>{t('jouer.soldeInsuffisant', { n: MISE_MIN })}</p>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: CLAIR.doux, letterSpacing: '0.6px' }}>{t('jouer.miseMaj')}</span>
                <input type="range" min={MISE_MIN} max={miseMax} step={10} value={miseActuelle}
                  onChange={e => onMise(Number(e.target.value))}
                  style={{ flex: 1, minWidth: 0, accentColor: theme.green }} aria-label={t('jouer.montantMise')} />
                <span style={{ minWidth: '52px', textAlign: 'right', fontFamily: CHIFFRES, fontSize: '19px', fontWeight: 800, color: CLAIR.texte }}>
                  {miseActuelle} <span style={{ fontSize: '12px', color: CLAIR.doux }}>{t('commun.pts')}</span>
                </span>
              </div>
              <button className="transition-all hover:brightness-110"
                onClick={() => onParier(miseActuelle)} disabled={envoi}
                style={{
                  padding: '10px 12px', borderRadius: '12px', border: 'none', cursor: envoi ? 'wait' : 'pointer', opacity: envoi ? 0.7 : 1,
                  backgroundColor: theme.green, color: '#fff', fontSize: '13px', fontWeight: 800, lineHeight: 1.3,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px',
                  boxShadow: '0 8px 18px rgba(31,157,85,0.3)',
                }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', textAlign: 'center' }}>
                  {envoi ? t('jouer.envoiEnCours') : t('jouer.parier', { n: miseActuelle, choix: nomChoix })}
                  {envoi ? <Loader2 size={15} className="animate-spin" style={{ flexShrink: 0 }} /> : <ArrowRight size={15} style={{ flexShrink: 0 }} />}
                </span>
                <span style={{ padding: '2px 9px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.2)', fontSize: '12px' }}>
                  {t('jouer.gainPotentiel', { n: gain })}
                </span>
              </button>
              {erreur && <p role="alert" style={{ fontSize: '12px', color: theme.red, fontWeight: 700, textAlign: 'center' }}>{erreur}</p>}
            </>
          )}
        </div>
      )}
    </article>
  );
}

// ── Une journée d'une compétition : en-tête vert puis matchs en carrousel horizontal ──
function BlocJournee({ competition, journee, rang, enfants }) {
  const { t } = useTranslation();
  const mobile = useEcranMobile();
  const rangeeRef = useRef(null);
  const [gauche, setGauche] = useState(false);
  const [droite, setDroite] = useState(false);

  // Flèches visibles seulement s'il reste des cartes de ce côté
  const maj = useCallback(() => {
    const el = rangeeRef.current;
    if (!el) return;
    setGauche(el.scrollLeft > 8);
    setDroite(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    maj();
    window.addEventListener('resize', maj);
    return () => window.removeEventListener('resize', maj);
  }, [maj, journee.matchs.length]);

  const defiler = (dir) => rangeeRef.current?.scrollBy({ left: dir * (LARGEUR_CARTE + ECART_CARTES) * 2, behavior: 'smooth' });

  const titre = journee.numero != null
    ? t('matchs.journee', { n: journee.numero })
    : rang === 0 ? t('jouer.prochaineJournee') : t('jouer.journeeSuivante');
  return (
    <div style={{ backgroundColor: CLAIR.carte, border: `1px solid ${CLAIR.bord}`, borderRadius: '16px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(20,40,30,0.04)' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap',
        padding: mobile ? '12px 14px' : '12px 20px', background: `linear-gradient(90deg, ${CLAIR.vert}, #1c6b3e)`, color: '#fff',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ padding: '3px 9px', borderRadius: '6px', backgroundColor: 'rgba(255,255,255,0.16)', fontSize: '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase' }}>
            MTN {competition}
          </span>
          <span style={{ fontSize: '16px', fontWeight: 800 }}>{titre}</span>
        </div>
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'rgba(255,255,255,0.8)', textTransform: 'capitalize' }}>
          <CalendarDays size={14} /> {plageDates(journee.matchs)}
          <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.16)', fontSize: '12px', fontWeight: 700, textTransform: 'none' }}>
            {t('matchs.nbMatchs', { count: journee.matchs.length })}
          </span>
        </span>
      </div>

      {/* Carrousel horizontal des matchs */}
      <div style={{ position: 'relative', backgroundColor: '#f7f9f8' }}>
        <div ref={rangeeRef} onScroll={maj}
          style={{
            display: 'flex', alignItems: 'flex-start', gap: `${ECART_CARTES}px`,
            overflowX: 'auto', scrollbarWidth: 'none', scrollSnapType: 'x mandatory',
            padding: mobile ? '14px' : '16px 18px', scrollPaddingLeft: mobile ? '14px' : '18px',
          }}>
          {enfants}
        </div>
        {gauche && (
          <button onClick={() => defiler(-1)} aria-label={t('commun.precedent')} className="fleche-carrousel" style={FLECHE('left')}>
            <ChevronLeft size={20} color="#222" />
          </button>
        )}
        {droite && (
          <button onClick={() => defiler(1)} aria-label={t('commun.suivant')} className="fleche-carrousel" style={FLECHE('right')}>
            <ChevronRight size={20} color="#222" />
          </button>
        )}
      </div>
    </div>
  );
}

// ── Une ligne du classement des joueurs ──────────────────────────────────
const NB_CLASSEMENT = 5;
const COULEURS_AVATAR = ['#1a7a3c', '#CE1126', '#b8960c', '#1a3a7a', '#7a1a6b', '#0f6b6b', '#8a4b14'];

function LigneJoueur({ a, premier = false }) {
  const { t } = useTranslation();
  const couleur = a.estMoi ? '#141414' : COULEURS_AVATAR[Math.abs(a.id) % COULEURS_AVATAR.length];
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '12px', padding: '11px 20px',
      borderTop: premier ? 'none' : `1px solid ${CLAIR.bord}`,
      backgroundColor: a.estMoi ? '#e8f3ec' : 'transparent',
    }}>
      <span style={{ width: '22px', fontSize: '13px', fontWeight: 800, color: a.rang <= 3 ? CLAIR.vert : CLAIR.doux }}>{a.rang}</span>
      <span style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: couleur, color: '#fff', fontSize: '11px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {a.initiales}
      </span>
      <span style={{ flex: 1, minWidth: 0, fontSize: '15px', fontWeight: a.estMoi ? 800 : 600, color: a.estMoi ? CLAIR.vert : CLAIR.texte, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {a.nom}{a.estMoi && <span style={{ fontSize: '11px', fontWeight: 700, color: CLAIR.doux }}> ({t('jouer.toi')})</span>}
      </span>
      <span style={{ fontFamily: CHIFFRES, fontSize: '19px', fontWeight: 800, color: a.estMoi ? CLAIR.vert : CLAIR.texte }}>{a.points.toLocaleString(locale())}</span>
    </div>
  );
}

// ── Page non connecté ───────────────────────────────────────────────────
// Textes : jouer.avantages.<cle>.titre / .texte
const AVANTAGES = [
  { icone: Gift, cle: 'points' },
  { icone: Target, cle: 'parie' },
  { icone: Trophy, cle: 'grimpe' },
  { icone: ShieldCheck, cle: 'gratuit' },
];

function Presentation() {
  const mobile = useEcranMobile();
  const { t } = useTranslation();
  return (
    <section style={{ position: 'relative', overflow: 'hidden', background: FOND_BANDE, minHeight: 'calc(100vh - 100px)', display: 'flex', alignItems: 'center', padding: '56px 0' }}>
      <EclatsBande />
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2" style={{ ...CONTENEUR, width: '100%', alignItems: 'center' }}>
        <div>
          <p style={{ color: theme.yellow, fontSize: '13px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '10px' }}>
            Fantasy F237
          </p>
          <h1 style={{ color: '#fff', fontSize: mobile ? '36px' : '60px', fontWeight: 400, lineHeight: 1.05, marginBottom: '16px', fontFamily: MARQUEUR }}>
            {t('jouer.slogan')}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: '17px', lineHeight: 1.55, maxWidth: '480px', marginBottom: '30px' }}>
            {t('jouer.intro')}
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link to="/register" className="transition-all hover:brightness-110"
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 26px', borderRadius: '999px',
                backgroundColor: theme.green, color: '#fff', fontWeight: 800, fontSize: '16px', textDecoration: 'none',
                boxShadow: '0 8px 20px rgba(31,157,85,0.35)',
              }}>
              {t('jouer.inscrire')} <ArrowRight size={18} />
            </Link>
            <Link to="/login" className="transition-colors"
              style={{
                padding: '14px 26px', borderRadius: '999px', border: '1.5px solid rgba(255,255,255,0.5)',
                color: '#fff', fontWeight: 800, fontSize: '16px', textDecoration: 'none',
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}>
              {t('jouer.connecter')}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {AVANTAGES.map(({ icone: Icone, cle }) => (
            <div key={cle} style={{
              padding: '22px', borderRadius: '16px',
              backgroundColor: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.13)', backdropFilter: 'blur(4px)',
            }}>
              <span style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: 'rgba(60,207,122,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px' }}>
                <Icone size={22} color={theme.greenBright} />
              </span>
              <div style={{ color: '#fff', fontWeight: 800, fontSize: '16px', marginBottom: '4px' }}>{t(`jouer.avantages.${cle}.titre`)}</div>
              <div style={{ color: 'rgba(255,255,255,0.62)', fontSize: '14px', lineHeight: 1.45 }}>{t(`jouer.avantages.${cle}.texte`)}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Page ────────────────────────────────────────────────────────────────
const JouerPage = () => {
  const mobile = useEcranMobile();
  const { t } = useTranslation();
  const [mises, setMises] = useState({});
  const [selectionnes, setSelectionnes] = useState({});
  // [{ cle, label, journees: [{ numero, matchs }] }] : les 2 prochaines journées par compétition
  const [programme, setProgramme] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtre, setFiltre] = useState('tout');
  const { user, updateSolde } = useAuth();
  // Mes paris : { [matchId]: pari } ; envoi = matchId en cours d'envoi ; erreurs = { [matchId]: message }
  const [mesParis, setMesParis] = useState({});
  const [envoi, setEnvoi] = useState(null);
  const [erreurs, setErreurs] = useState({});
  // Classement des joueurs : { joueurs: [...], moi: { rang, points, dansLeTop }, total }
  const [classement, setClassement] = useState(null);
  const [lienCopie, setLienCopie] = useState(false);
  const connecte = !!user;

  // Mes paris + mon vrai solde (celui de l'API : le solde gardé dans le navigateur peut être ancien)
  useEffect(() => {
    if (!connecte) return;
    let ignore = false;
    pariService.mesParis()
      .then(liste => { if (!ignore) setMesParis(Object.fromEntries((liste ?? []).map(x => [x.matchId, x]))); })
      .catch(() => {});
    pariService.solde()
      .then(r => { if (!ignore && r?.solde != null) updateSolde(r.solde); })
      .catch(() => {});
    pariService.classement(NB_CLASSEMENT)
      .then(r => { if (!ignore) setClassement(r); })
      .catch(() => {});
    return () => { ignore = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte]);

  // Envoi d'un pari : la cote est relue par le serveur, on n'envoie que le choix et la mise
  const parier = async (matchId, choix, mise) => {
    setEnvoi(matchId);
    setErreurs(prev => ({ ...prev, [matchId]: null }));
    try {
      const reponse = await pariService.placer(matchId, choix, mise);
      const r = reponse?.pari ? reponse : reponse?.data;   // selon que api.js renvoie déjà .data ou non
      setMesParis(prev => ({ ...prev, [matchId]: r.pari }));
      if (r.solde != null) updateSolde(r.solde);
      setSelectionnes(prev => ({ ...prev, [matchId]: null }));
      // Le solde a changé : le classement aussi
      pariService.classement(NB_CLASSEMENT).then(setClassement).catch(() => {});
    } catch (err) {
      const message = err?.response?.data?.message ?? err?.data?.message ?? err?.message;
      setErreurs(prev => ({ ...prev, [matchId]: message || t('jouer.erreurPari') }));
    } finally {
      setEnvoi(null);
    }
  };

  // Vrais matchs à venir d'Elite One ET d'Elite Two (saison en cours)
  useEffect(() => {
    let ignore = false;
    const ids = SAISONS_DB[ANNEE_ACTUELLE] ?? {};
    Promise.all(COMPETITIONS
      .filter(c => ids[c.cle] != null)
      .map(c => matchService.getBySaison(ids[c.cle])
        .then(data => ({ ...c, matchs: data }))
        .catch(() => ({ ...c, matchs: [] }))))
      .then(listes => {
        if (ignore) return;
        const maintenant = Date.now();
        setProgramme(listes.map(c => {
          // Pas encore joués ET date à venir (les matchs reportés sans nouvelle date sont exclus)
          const avenir = c.matchs
            .filter(m => m.statut === 0 && new Date(m.dateMatch).getTime() > maintenant)
            .sort((a, b) => new Date(a.dateMatch) - new Date(b.dateMatch))
            .map(m => ({ ...m, competition: c.label }));
          return { cle: c.cle, label: c.label, journees: deuxProchainesJournees(avenir) };
        }));
        setLoading(false);
      });
    return () => { ignore = true; };
  }, []);

  const selectionnerCote = (matchId, type) => {
    setSelectionnes(prev => ({ ...prev, [matchId]: prev[matchId] === type ? null : type }));
  };

  if (!user) return <Presentation />;

  const solde = user.soldePoints ?? 0;

  // Blocs affichés selon le filtre : Elite One (J+1, J+2) puis Elite Two (J+1, J+2)
  const blocs = programme
    .filter(c => filtre === 'tout' || c.cle === filtre)
    .flatMap(c => c.journees.map((journee, rang) => ({ comp: c, journee, rang })));
  const nbParis = blocs.reduce((n, b) => n + b.journee.matchs.length, 0);

  // Classement des joueurs (vrai, depuis l'API) ; ma ligne ajoutée en bas si je ne suis pas dans le top
  const joueurs = classement?.joueurs ?? [];
  const moi = classement?.moi;
  const monRang = moi?.rang;

  // Invitation : copie le lien d'inscription (ou ouvre le partage du téléphone)
  const inviter = async () => {
    const lien = `${window.location.origin}/register`;
    try {
      if (navigator.share) { await navigator.share({ title: 'F237', text: t('jouer.messageInvitation'), url: lien }); return; }
      await navigator.clipboard.writeText(lien);
      setLienCopie(true);
      setTimeout(() => setLienCopie(false), 2500);
    } catch {
      // partage annulé : rien à faire
    }
  };

  // Taux de réussite : paris gagnés / paris réglés (gagnés + perdus)
  const regles = Object.values(mesParis).filter(x => x.statut === 'Gagné' || x.statut === 'Perdu');
  const tauxReussite = regles.length === 0 ? '—'
    : `${Math.round(100 * regles.filter(x => x.statut === 'Gagné').length / regles.length)} %`;

  const stats = [
    { icone: Coins, label: t('jouer.mesPoints'), valeur: solde.toLocaleString(locale()), couleur: theme.yellow, texteIcone: '#3a2c00' },
    { icone: Users, label: t('jouer.monClassement'), valeur: monRang ? `#${monRang}` : '—', couleur: theme.greenBright, texteIcone: '#0f3d26' },
    { icone: TrendingUp, label: t('jouer.tauxReussite'), valeur: tauxReussite, couleur: '#ff6b6f', texteIcone: '#4a0b0d' },
  ];

  return (
    <div>
      {/* ── ZONE HAUTE ─────────────────────────────────────────────────── */}
      <section style={{ position: 'relative', overflow: 'hidden', background: FOND_BANDE, padding: mobile ? '28px 0 32px' : '48px 0 52px' }}>
        <EclatsBande />
        <div style={CONTENEUR}>
          <p style={{ color: theme.yellow, fontSize: '13px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '8px' }}>
            Fantasy F237
          </p>
          <h1 style={{ color: '#fff', fontSize: mobile ? '34px' : '56px', fontWeight: 400, lineHeight: 1.05, marginBottom: '8px', fontFamily: MARQUEUR }}>
            {t('jouer.salut', { prenom: user.prenom })}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '16px', marginBottom: '30px' }}>
            {t('jouer.sousTitre')}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
      <section style={{ backgroundColor: CLAIR.fond, minHeight: '480px', padding: '36px 0 64px' }}>
        <div style={CONTENEUR}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" style={{ alignItems: 'start' }}>

            {/* Paris disponibles : les 2 prochaines journées de chaque compétition */}
            <div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
                <div>
                  <h2 style={{ fontSize: '22px', fontWeight: 800, color: CLAIR.texte, lineHeight: 1.2 }}>{t('jouer.parisDispo')}</h2>
                  {!loading && (
                    <span style={{ fontSize: '14px', fontWeight: 600, color: CLAIR.doux }}>
                      {t('jouer.deuxJournees')} · {t('matchs.nbMatchs', { count: nbParis })}
                    </span>
                  )}
                </div>
                {/* Filtre compétition */}
                <div style={{ display: 'flex', padding: '4px', borderRadius: '999px', backgroundColor: '#fff', border: `1px solid ${CLAIR.bord}` }}>
                  {[{ cle: 'tout', label: t('jouer.tout') }, ...COMPETITIONS].map(c => {
                    const actif = filtre === c.cle;
                    return (
                      <button key={c.cle} onClick={() => setFiltre(c.cle)}
                        style={{
                          padding: '7px 16px', borderRadius: '999px', border: 'none', cursor: 'pointer',
                          fontSize: '13px', fontWeight: 800,
                          backgroundColor: actif ? CLAIR.vert : 'transparent', color: actif ? '#fff' : CLAIR.doux,
                          transition: 'background-color 0.2s ease, color 0.2s ease',
                        }}>
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {loading ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '56px 0', color: CLAIR.doux }}>
                  <Loader2 size={20} className="animate-spin" /> {t('jouer.chargement')}
                </div>
              ) : nbParis === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 24px', backgroundColor: CLAIR.carte, border: `1px dashed ${CLAIR.bord}`, borderRadius: '16px' }}>
                  <span style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#e8f3ec', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                    <CalendarDays size={26} color={CLAIR.vert} />
                  </span>
                  <p style={{ fontSize: '18px', fontWeight: 800, color: CLAIR.texte, marginBottom: '6px' }}>{t('jouer.aucunAVenir')}</p>
                  <p style={{ fontSize: '14px', color: CLAIR.doux, marginBottom: '16px' }}>{t('jouer.parisOuvriront')}</p>
                  <Link to="/matchs" style={{ color: CLAIR.vert, fontWeight: 800, fontSize: '14px' }}>{t('jouer.voirCalendrier')} →</Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {blocs.map(({ comp, journee, rang }) => (
                    <BlocJournee key={`${comp.cle}-${rang}`} competition={comp.label} journee={journee} rang={rang}
                      enfants={journee.matchs.map(p => (
                        <CartePari key={p.id} p={p} solde={solde}
                          selection={selectionnes[p.id]}
                          onSelection={type => selectionnerCote(p.id, type)}
                          mise={mises[p.id]}
                          onMise={v => setMises(prev => ({ ...prev, [p.id]: v }))}
                          monPari={mesParis[p.id]}
                          onParier={m => parier(p.id, selectionnes[p.id], m)}
                          envoi={envoi === p.id}
                          erreur={erreurs[p.id]}
                        />
                      ))}
                    />
                  ))}
                  <p style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: CLAIR.doux }}>
                    <Info size={14} /> {t('jouer.cotesIndicatives')}
                    <Link to="/matchs" style={{ marginLeft: 'auto', color: CLAIR.vert, fontWeight: 800, textDecoration: 'none' }}>{t('jouer.voirCalendrier')} →</Link>
                  </p>
                </div>
              )}
            </div>

            {/* Colonne de droite */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Classement des joueurs F237 */}
              <div style={{ backgroundColor: CLAIR.carte, border: `1px solid ${CLAIR.bord}`, borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 20px', borderBottom: `1px solid ${CLAIR.bord}`, fontSize: '16px', fontWeight: 800, color: CLAIR.texte }}>
                  <Trophy size={17} color={CLAIR.vert} /> {t('jouer.classementJoueurs')}
                  {classement?.total > 0 && (
                    <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: 700, color: CLAIR.doux }}>
                      {t('jouer.nbJoueurs', { count: classement.total })}
                    </span>
                  )}
                </div>
                {!classement ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '24px', color: CLAIR.doux }}>
                    <Loader2 size={18} className="animate-spin" />
                  </div>
                ) : (
                  <>
                    {joueurs.map((a, i) => <LigneJoueur key={a.id} a={a} premier={i === 0} />)}
                    {/* Moi, hors du top : séparateur puis ma ligne */}
                    {moi && !moi.dansLeTop && (
                      <>
                        <div style={{ textAlign: 'center', fontSize: '13px', color: CLAIR.doux, borderTop: `1px solid ${CLAIR.bord}`, lineHeight: '20px' }}>⋯</div>
                        <LigneJoueur a={{ rang: moi.rang, nom: user.prenom ?? t('jouer.moi'), initiales: (user.prenom?.[0] ?? 'M').toUpperCase(), points: moi.points, estMoi: true, id: 0 }} />
                      </>
                    )}
                  </>
                )}
                <div style={{ padding: '14px 20px', borderTop: `1px solid ${CLAIR.bord}` }}>
                  <button onClick={inviter} className="transition-all hover:brightness-110"
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', borderRadius: '999px', border: 'none', cursor: 'pointer', backgroundColor: theme.green, color: '#fff', fontWeight: 800, fontSize: '15px' }}>
                    {lienCopie ? <><CheckCircle2 size={16} /> {t('jouer.lienCopie')}</> : <><Plus size={16} /> {t('jouer.inviter')}</>}
                  </button>
                </div>
              </div>

              {/* Rappel : points fictifs (aucun argent réel) */}
              <CartePointsFictifs />
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
};

export default JouerPage;