// f237-frontend/src/pages/LoginPage.jsx
// Connexion, dans l'esprit de FIBA : photo plein écran (ballon sur la pelouse) et
// formulaire dans une carte sombre translucide à gauche, le ballon restant visible à droite.
// Photos : public/connexion/ballon.jpg (ordinateur : placée à droite de la carte pour que le ballon
// soit toujours entièrement visible) et ballon-large.jpg (téléphone : bandeau en haut).
// Photo de Peter Glaser sur Unsplash (licence Unsplash : usage libre, crédit apprécié).

import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../contexts/AuthContext";
import { Loader2, AlertCircle, Eye, EyeOff, Mail, Lock, Trophy, Target, Coins, ArrowRight } from "lucide-react";
import theme from "../theme";
import { useEcranMobile } from '../hooks/useEcranMobile';
import BoutonGoogle, { SeparateurOu } from "../components/BoutonGoogle";

const S = {
  texte: "#ffffff",
  doux: "rgba(255,255,255,0.66)",
  bord: "rgba(255,255,255,0.14)",
  champ: "rgba(255,255,255,0.07)",
  jaune: theme.yellow ?? "#fcd116",
  vert: "#3ccf7a",
};

// Dégradé du bouton principal : jaune → vert, les couleurs du drapeau sans le rouge
const DEGRADE = `linear-gradient(90deg, ${S.jaune} 0%, #9be15d 50%, ${S.vert} 100%)`;

// Champ de formulaire sombre avec icône (et bouton œil pour le mot de passe)
function Champ({ label, icone: Icone, type, value, onChange, placeholder, autoComplete, droite }) {
  const [focus, setFocus] = useState(false);
  return (
    <label style={{ display: "block" }}>
      <span style={{ display: "block", fontSize: "12px", fontWeight: 700, color: S.doux, letterSpacing: "0.6px", textTransform: "uppercase", marginBottom: "7px" }}>
        {label}
      </span>
      <span style={{
        display: "flex", alignItems: "center", gap: "10px", padding: "0 14px",
        backgroundColor: focus ? "rgba(255,255,255,0.11)" : S.champ, borderRadius: "12px",
        border: `1.5px solid ${focus ? S.vert : S.bord}`,
        boxShadow: focus ? "0 0 0 4px rgba(60,207,122,0.15)" : "none",
        transition: "all 0.15s ease",
      }}>
        <Icone size={17} color={focus ? S.vert : S.doux} style={{ flexShrink: 0 }} />
        <input
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          className="champ-sombre"
          style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", padding: "13px 0", fontSize: "15px", color: S.texte }}
        />
        {droite}
      </span>
    </label>
  );
}

// Textes : auth.login.avantages.<cle>.titre
const AVANTAGES = [
  { icone: Coins, cle: "points" },
  { icone: Target, cle: "pronostics" },
  { icone: Trophy, cle: "classement" },
];

// Placeholder lisible et autofill du navigateur qui garde le fond sombre
// (le fond de l'autofill reste transparent grâce à la transition très longue : pas de bloc clair dans le champ)
const STYLE_CHAMPS = `
.champ-sombre::placeholder { color: rgba(255,255,255,0.38); }
.champ-sombre:-webkit-autofill, .champ-sombre:-webkit-autofill:hover, .champ-sombre:-webkit-autofill:focus {
  -webkit-text-fill-color: #fff;
  caret-color: #fff;
  font-size: 15px;
  transition: background-color 99999s ease 0s, color 99999s ease 0s;
}`;

const LARGEUR_CARTE = 500;
// Bord droit de la carte : marge du conteneur centré (1300px) + marge de page + carte + espace
const BORD_CARTE = `calc(max(0px, (100% - 1300px) / 2) + var(--marge-page) + ${LARGEUR_CARTE}px + 24px)`;

function LoginPage() {
  const mobile = useEcranMobile();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [voirMdp, setVoirMdp] = useState(false);
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, loginGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErreur("");
    setLoading(true);

    try {
      await login(email, motDePasse);
      navigate("/jouer");
    } catch (err) {
      setErreur(err.message);
    } finally {
      setLoading(false);
    }
  };

  const connexionGoogle = async (credential) => {
    setErreur("");
    setLoading(true);
    try {
      await loginGoogle(credential);
      navigate("/jouer");
    } catch (err) {
      setErreur(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section style={{
      position: "relative", overflow: "hidden", minHeight: "calc(100vh - 100px)", display: "flex", alignItems: mobile ? "flex-start" : "center",
      padding: mobile ? "250px 0 32px" : "48px 0",
      backgroundColor: "#0a1a11",
      backgroundImage: mobile
        ? "linear-gradient(180deg, rgba(4,14,9,0.1) 0px, rgba(4,14,9,0.35) 200px, #0a1a11 360px), url(/connexion/ballon-large.jpg)"
        : `radial-gradient(ellipse at 20% 30%, rgba(31,157,85,0.18), transparent 60%), linear-gradient(160deg, #0d2218 0%, #08150e 100%)`,
      backgroundSize: mobile ? "100% 100%, auto 360px" : "100% 100%",
      backgroundPosition: mobile ? "0 0, 70% top" : "center",
      backgroundRepeat: "no-repeat",
    }}>
      {/* Ordinateur : la photo nette occupe tout l'espace à droite de la carte, ballon centré dedans,
          avec un fondu à gauche pour se fondre dans le fond sombre */}
      {!mobile && (
        <div aria-hidden style={{
          position: "absolute", top: 0, bottom: 0, right: 0, left: BORD_CARTE,
          backgroundImage: "url(/connexion/ballon.jpg)", backgroundSize: "cover", backgroundPosition: "40% 58%",
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.6) 14%, #000 30%)", maskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.6) 14%, #000 30%)",
        }} />
      )}
      <style>{STYLE_CHAMPS}</style>

      <div style={{ position: "relative", width: "100%", maxWidth: "1300px", margin: "0 auto", padding: "0 var(--marge-page)", boxSizing: "border-box" }}>
        <div style={{
          width: "100%", maxWidth: mobile ? "none" : `${LARGEUR_CARTE}px`,
          backgroundColor: "rgba(10,22,16,0.72)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)",
          border: `1px solid ${S.bord}`, borderRadius: "22px",
          padding: mobile ? "28px 22px 24px" : "40px 38px 32px",
          boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
        }}>
          {/* Titre */}
          <p style={{ color: S.jaune, fontSize: "12px", fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", margin: "0 0 8px" }}>
            {t('auth.login.surtitre')}
          </p>
          <h1 style={{ color: S.texte, fontSize: mobile ? "32px" : "40px", fontWeight: 400, lineHeight: 1.05, margin: "0 0 10px", fontFamily: 'var(--font-titres)' }}>
            {t('auth.login.titre')}
          </h1>
          <p style={{ color: S.doux, fontSize: "15px", lineHeight: 1.5, margin: "0 0 18px" }}>
            {t('auth.login.intro')}
          </p>

          {/* Avantages en petites pastilles */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "24px" }}>
            {AVANTAGES.map(({ icone: Icone, cle }) => (
              <span key={cle} style={{
                display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 11px", borderRadius: "999px",
                backgroundColor: "rgba(255,255,255,0.07)", border: `1px solid ${S.bord}`, color: "#fff", fontSize: "12px", fontWeight: 700,
              }}>
                <Icone size={14} color={S.vert} /> {t(`auth.login.avantages.${cle}.titre`)}
              </span>
            ))}
          </div>

          {erreur && (
            <div role="alert" style={{
              display: "flex", alignItems: "center", gap: "8px", padding: "11px 14px", marginBottom: "18px",
              borderRadius: "12px", backgroundColor: "rgba(225,37,43,0.16)", border: "1px solid rgba(225,37,43,0.45)", color: "#ffb4b6", fontSize: "14px", fontWeight: 600,
            }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} /> {erreur}
            </div>
          )}

          <BoutonGoogle onJeton={connexionGoogle} sombre />
          <SeparateurOu sombre />

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <Champ
              label={t('auth.email')} icone={Mail} type="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="junior@example.com" autoComplete="email"
            />
            <Champ
              label={t('auth.motDePasse')} icone={Lock} type={voirMdp ? "text" : "password"} value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder="••••••••" autoComplete="current-password"
              droite={
                <button type="button" onClick={() => setVoirMdp(v => !v)}
                  aria-label={voirMdp ? t('auth.masquerMdp') : t('auth.afficherMdp')}
                  style={{ border: "none", background: "none", cursor: "pointer", padding: "4px", display: "flex", color: S.doux }}>
                  {voirMdp ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              }
            />

            <button
              type="submit"
              disabled={loading}
              className="transition-all hover:brightness-110"
              style={{
                marginTop: "6px", width: "100%", padding: "14px", borderRadius: "999px", border: "none",
                background: DEGRADE, color: "#0b2416", fontSize: "16px", fontWeight: 800,
                cursor: loading ? "wait" : "pointer", opacity: loading ? 0.8 : 1,
                display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
                boxShadow: "0 10px 26px rgba(60,207,122,0.28)",
              }}
            >
              {loading
                ? <><Loader2 size={18} className="animate-spin" /> {t('auth.login.enCours')}</>
                : <>{t('jouer.connecter')} <ArrowRight size={18} /></>}
            </button>
          </form>

          {/* Lien d'inscription */}
          <p style={{ textAlign: "center", margin: "22px 0 0", fontSize: "14px", color: S.doux }}>
            {t('auth.login.nouveau')}{" "}
            <Link to="/register" style={{ color: S.jaune, fontWeight: 800, textDecoration: "underline", textUnderlineOffset: "3px" }}>
              {t('auth.login.creerCompte')}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

export default LoginPage;