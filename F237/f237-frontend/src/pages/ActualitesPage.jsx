// f237-frontend/src/pages/ActualitesPage.jsx
// Page Actualités, dans l'esprit de FIBA : bande verte en fond, grande carte blanche par-dessus.
// - « À la une » : les derniers articles en carrousel horizontal (image entière + titre en dessous,
//   pour que les visuels avec du texte, comme les affiches de résultats, restent lisibles) ;
// - « Toutes les actualités » : recherche + catégories, puis la liste (vignette à gauche, texte à droite) ;
// - colonne de droite : catégories avec leur nombre d'articles, liens vers matchs et classements.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Search, Tag as IconeTag, X, CalendarDays, Trophy } from 'lucide-react';
import theme from '../theme';
import { useEcranMobile } from '../hooks/useEcranMobile';
import { formatDateActu, texteActu } from '../data/actualites';
import { useActualites } from '../hooks/useActualites';
import { COULEURS_ARTICLE as C } from '../data/contenuArticle';
import { SqueletteCarteArticle, ZoneChargement } from '../components/Squelette';

const LARGEUR = '1400px';
const NB_A_LA_UNE = 6;
const LARGEUR_TUILE = 300;
const TITRE_SECTION = { fontFamily: 'var(--font-titres)', fontWeight: 400, color: C.texte, lineHeight: 1.1 };
const BORD = '#e3e6e4';

// Normalise pour la recherche : sans accents ni majuscules
const net = (t) => (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function Etiquette({ tag }) {
  const { t } = useTranslation();
  return (
    <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', color: theme.red }}>
      {t(`actualites.tags.${tag}`, { defaultValue: tag })}
    </span>
  );
}

// ── Tuile du carrousel « À la une » : image entière en haut, titre en dessous ──
function TuileUne({ a, large }) {
  return (
    <Link to={`/actualites/${a.slug}`} className="group"
      style={{ flex: `0 0 ${large}px`, scrollSnapAlign: 'start', textDecoration: 'none', color: C.texte, display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ aspectRatio: '16 / 10', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#e9ecea' }}>
        {a.img && <img src={a.img} alt="" loading="lazy" className="transition-transform duration-500 group-hover:scale-105"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Etiquette tag={a.tag} />
        <span style={{ fontSize: '12px', color: C.doux }}>{formatDateActu(a.date)}</span>
      </div>
      <h3 className="group-hover:underline" style={{
        margin: 0, fontSize: '17px', fontWeight: 800, lineHeight: 1.3, textUnderlineOffset: '3px',
        display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {texteActu(a, 'titre')}
      </h3>
    </Link>
  );
}

function CarrouselUne({ articles }) {
  const { t } = useTranslation();
  const mobile = useEcranMobile();
  const rangee = useRef(null);
  const [gauche, setGauche] = useState(false);
  const [droite, setDroite] = useState(false);
  const large = mobile ? 260 : LARGEUR_TUILE;

  const maj = useCallback(() => {
    const el = rangee.current;
    if (!el) return;
    setGauche(el.scrollLeft > 8);
    setDroite(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);
  useEffect(() => {
    maj();
    window.addEventListener('resize', maj);
    return () => window.removeEventListener('resize', maj);
  }, [maj, articles.length]);

  const defiler = (dir) => rangee.current?.scrollBy({ left: dir * (large + 18) * 2, behavior: 'smooth' });
  // Flèches à hauteur du milieu des images
  const fleche = (cote) => ({
    position: 'absolute', top: `${Math.round(large * 0.31)}px`, [cote]: '-14px', transform: 'translateY(-50%)',
    width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#fff', border: `1px solid ${BORD}`,
    boxShadow: '0 4px 14px rgba(0,0,0,0.15)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2,
  });

  return (
    <div style={{ position: 'relative' }}>
      <div ref={rangee} onScroll={maj}
        style={{ display: 'flex', gap: '18px', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', paddingBottom: '4px' }}>
        {articles.map(a => <TuileUne key={a.slug} a={a} large={large} />)}
      </div>
      {gauche && <button className="fleche-carrousel" onClick={() => defiler(-1)} aria-label={t('commun.precedent')} style={fleche('left')}><ChevronLeft size={20} color="#222" /></button>}
      {droite && <button className="fleche-carrousel" onClick={() => defiler(1)} aria-label={t('commun.suivant')} style={fleche('right')}><ChevronRight size={20} color="#222" /></button>}
    </div>
  );
}

// ── Ligne de la liste : vignette à gauche, catégorie + date, titre, résumé ──
function LigneActu({ a }) {
  const mobile = useEcranMobile();
  return (
    <Link to={`/actualites/${a.slug}`} className="group"
      style={{
        display: 'grid', gridTemplateColumns: mobile ? '112px minmax(0, 1fr)' : '220px minmax(0, 1fr)', gap: mobile ? '12px' : '22px',
        alignItems: 'start', padding: mobile ? '14px 0' : '18px 0', borderTop: `1px solid ${BORD}`, textDecoration: 'none', color: C.texte,
      }}>
      <div style={{ aspectRatio: '16 / 10', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#e9ecea' }}>
        {a.img && <img src={a.img} alt="" loading="lazy" className="transition-transform duration-500 group-hover:scale-105"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
      </div>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: mobile ? '4px' : '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Etiquette tag={a.tag} />
          <span style={{ fontSize: '12px', color: C.doux }}>{formatDateActu(a.date)}</span>
        </div>
        <h3 className="group-hover:underline" style={{
          margin: 0, fontSize: mobile ? '15px' : '20px', fontWeight: 800, lineHeight: 1.3, textUnderlineOffset: '3px',
          display: '-webkit-box', WebkitLineClamp: mobile ? 3 : 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>
          {texteActu(a, 'titre')}
        </h3>
        {!mobile && (
          <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.5, color: C.corps, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {texteActu(a, 'resume')}
          </p>
        )}
      </div>
    </Link>
  );
}

function ActualitesPage() {
  const { t } = useTranslation();
  const mobile = useEcranMobile();
  const { articles, chargement, erreur } = useActualites();
  const [onglet, setOnglet] = useState('recherche'); // 'recherche' | 'categorie'
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState(null);        // null = toutes les catégories

  useEffect(() => { document.title = `${t('actualites.titre')} · F237`; }, [t]);

  // Catégories présentes, avec leur nombre d'articles
  const categories = useMemo(() => {
    const n = new Map();
    for (const a of articles) n.set(a.tag, (n.get(a.tag) ?? 0) + 1);
    return [...n.entries()];
  }, [articles]);

  const aLaUne = articles.slice(0, NB_A_LA_UNE);
  const q = net(recherche.trim());
  const liste = articles.filter(a =>
    (filtre === null || a.tag === filtre)
    && (!q || net(texteActu(a, 'titre')).includes(q) || net(texteActu(a, 'resume')).includes(q)));
  const filtrage = filtre !== null || q !== '';

  const ongletStyle = (actif) => ({
    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '14px 2px', marginRight: '22px', background: 'none', border: 'none',
    borderBottom: `2px solid ${actif ? theme.green : 'transparent'}`, color: actif ? C.texte : C.doux,
    fontSize: '15px', fontWeight: actif ? 700 : 500, cursor: 'pointer',
  });

  return (
    <div style={{ position: 'relative', backgroundColor: '#eef1ef' }}>
      {/* Bande verte derrière la carte */}
      <div aria-hidden style={{
        position: 'absolute', left: 0, right: 0, top: 0, height: mobile ? '200px' : '460px',
        background: `repeating-linear-gradient(135deg, rgba(255,255,255,.03) 0 70px, transparent 70px 160px), linear-gradient(120deg, ${theme.greenDeep} 0%, #12462c 55%, #1a5a37 100%)`,
      }} />

      <div style={{
        position: 'relative', maxWidth: LARGEUR, width: mobile ? '100%' : 'calc(100% - 2 * var(--marge-page))',
        margin: mobile ? '0 auto' : '56px auto 0', backgroundColor: '#fff', borderRadius: mobile ? 0 : '18px',
        padding: mobile ? '24px 18px 40px' : '52px 64px 64px', boxShadow: mobile ? 'none' : '0 20px 60px rgba(0,0,0,.22)',
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr' : 'minmax(0, 1fr) 320px', gap: mobile ? '36px' : '56px', alignItems: 'start' }}>
          {/* ── Colonne principale ── */}
          <div style={{ minWidth: 0 }}>
            <h1 style={{ ...TITRE_SECTION, fontSize: mobile ? '32px' : '44px', marginBottom: mobile ? '18px' : '26px' }}>{t('actualites.titre')}</h1>

            {chargement && articles.length === 0 ? (
              <ZoneChargement label={t('commun.chargement')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '18px' }}>
                {Array.from({ length: 3 }, (_, i) => <SqueletteCarteArticle key={i} index={i} />)}
              </ZoneChargement>
            ) : erreur && articles.length === 0 ? (
              <p style={{ color: C.doux, padding: '30px 0' }}>{t('actualites.erreur')}</p>
            ) : articles.length === 0 ? (
              <p style={{ color: C.doux, padding: '30px 0' }}>{t('actualites.bientot')}</p>
            ) : (
              <>
                {/* À la une */}
                <h2 style={{ ...TITRE_SECTION, fontSize: mobile ? '22px' : '26px', marginBottom: '16px' }}>{t('actualites.aLaUne')}</h2>
                <CarrouselUne articles={aLaUne} />

                <hr style={{ border: 'none', borderTop: `1px solid ${BORD}`, margin: mobile ? '30px 0' : '44px 0 40px' }} />

                {/* Toutes les actualités */}
                <h2 style={{ ...TITRE_SECTION, fontSize: mobile ? '22px' : '26px', marginBottom: '16px' }}>{t('actualites.toutesLesActus')}</h2>

                <div style={{ border: `1px solid ${BORD}`, borderRadius: '10px', marginBottom: '8px' }}>
                  <div role="tablist" style={{ display: 'flex', padding: '0 18px', borderBottom: `1px solid ${BORD}` }}>
                    <button role="tab" aria-selected={onglet === 'recherche'} onClick={() => setOnglet('recherche')} style={ongletStyle(onglet === 'recherche')}>
                      <Search size={15} /> {t('actualites.rechercher')}
                    </button>
                    <button role="tab" aria-selected={onglet === 'categorie'} onClick={() => setOnglet('categorie')} style={ongletStyle(onglet === 'categorie')}>
                      <IconeTag size={15} /> {t('actualites.categorie')}
                    </button>
                  </div>
                  <div style={{ padding: '16px 18px' }}>
                    {onglet === 'recherche' ? (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#eef0ef', borderRadius: '8px', padding: '0 14px' }}>
                        <input value={recherche} onChange={e => setRecherche(e.target.value)} placeholder={t('actualites.rechercherPlaceholder')}
                          aria-label={t('actualites.rechercher')}
                          style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none', padding: '12px 0', fontSize: '16px', color: C.texte }} />
                        {recherche
                          ? <button onClick={() => setRecherche('')} aria-label={t('actualites.effacer')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.doux, display: 'flex' }}><X size={17} /></button>
                          : <Search size={17} color={C.doux} />}
                      </label>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {[[null, articles.length], ...categories].map(([c, n]) => {
                          const actif = c === filtre;
                          return (
                            <button key={c ?? 'toutes'} onClick={() => setFiltre(c)} aria-pressed={actif}
                              style={{
                                padding: '7px 14px', borderRadius: '999px', cursor: 'pointer', fontSize: '14px', fontWeight: 700,
                                backgroundColor: actif ? theme.green : '#fff', color: actif ? '#fff' : C.texte,
                                border: `1px solid ${actif ? theme.green : BORD}`,
                              }}>
                              {c === null ? t('actualites.toutes') : t(`actualites.tags.${c}`, { defaultValue: c })}
                              <span style={{ marginLeft: '6px', opacity: 0.6, fontWeight: 600 }}>{n}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {filtrage && (
                  <p style={{ fontSize: '13px', color: C.doux, margin: '14px 0 4px' }}>
                    {t('actualites.resultats', { count: liste.length })}
                    {' · '}
                    <button onClick={() => { setFiltre(null); setRecherche(''); }} style={{ background: 'none', border: 'none', padding: 0, color: theme.green, fontWeight: 700, cursor: 'pointer', fontSize: '13px' }}>
                      {t('actualites.toutAfficher')}
                    </button>
                  </p>
                )}

                <div>
                  {liste.map(a => <LigneActu key={a.slug} a={a} />)}
                </div>
                {liste.length === 0 && <p style={{ color: C.doux, padding: '30px 0', borderTop: `1px solid ${BORD}` }}>{t('actualites.aucune')}</p>}
              </>
            )}
          </div>

          {/* ── Colonne de droite ── */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: '20px', position: mobile ? 'static' : 'sticky', top: '96px' }}>
            {categories.length > 0 && (
              <div style={{ border: `1px solid ${BORD}`, borderRadius: '12px', overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', fontSize: '16px', fontWeight: 800, color: C.texte }}>{t('actualites.categories')}</div>
                {categories.map(([c, n]) => (
                  <button key={c} onClick={() => { setFiltre(c); setOnglet('categorie'); }}
                    style={{
                      width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px',
                      background: filtre === c ? '#f1f6f3' : 'none', border: 'none', borderTop: `1px solid ${BORD}`, cursor: 'pointer',
                      fontSize: '15px', fontWeight: filtre === c ? 700 : 500, color: C.texte, textAlign: 'left',
                    }}>
                    {t(`actualites.tags.${c}`, { defaultValue: c })}
                    <span style={{ fontSize: '13px', color: C.doux }}>{n}</span>
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[[CalendarDays, t('nav.matchs'), '/matchs'], [Trophy, t('nav.classements'), '/classement']].map(([Icone, label, to]) => (
                <Link key={to} to={to} className="group"
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', borderRadius: '12px', backgroundColor: '#eef1ef', textDecoration: 'none', color: C.texte, fontWeight: 700, fontSize: '15px' }}>
                  <Icone size={18} color={theme.green} /> <span style={{ flex: 1 }}>{label}</span>
                  <ChevronRight size={17} color={C.doux} className="transition-transform group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </div>
      <div style={{ height: mobile ? '32px' : '72px' }} />
    </div>
  );
}

export default ActualitesPage;