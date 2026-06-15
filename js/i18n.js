(function () {
  'use strict';

  const DICT = {
    fr: {
      app_title: 'Échecs',
      tagline: 'Deux joueurs, hors-ligne',
      new_game: 'Nouvelle partie',
      undo: 'Annuler',
      flip: 'Retourner',
      resign: 'Abandonner',
      offer_draw: 'Proposer nulle',
      settings: 'Réglages',
      language: 'Langue',
      sound: 'Sons',
      coordinates: 'Coordonnées',
      highlights: 'Aide aux coups',
      autoflip: 'Rotation auto',
      timer: 'Pendule',
      clock_duration: 'Durée',
      close: 'Fermer',

      white: 'Blancs',
      black: 'Noirs',
      turn_white: 'Aux Blancs de jouer',
      turn_black: 'Aux Noirs de jouer',
      check: 'Échec !',
      in_check: '{side} en échec',

      result_checkmate: 'Échec et mat',
      result_white_wins: 'Les Blancs gagnent',
      result_black_wins: 'Les Noirs gagnent',
      result_draw: 'Partie nulle',
      reason_checkmate: 'par échec et mat',
      reason_stalemate: 'par pat',
      reason_fiftymove: 'par la règle des 50 coups',
      reason_material: 'matériel insuffisant',
      reason_repetition: 'par triple répétition',
      reason_resign: '{side} abandonne(nt)',
      reason_agreement: 'par accord mutuel',
      reason_timeout: 'au temps',

      promote_title: 'Choisir la promotion',
      queen: 'Dame', rook: 'Tour', bishop: 'Fou', knight: 'Cavalier',

      moves: 'Coups',
      captured: 'Pièces prises',
      no_moves: 'Aucun coup joué',

      confirm_new: 'Démarrer une nouvelle partie ? La partie en cours sera perdue.',
      confirm_resign: '{side}, confirmez-vous l’abandon ?',
      draw_offer: '{side} proposent la nulle. Accepter ?',
      yes: 'Oui', no: 'Non',

      install: 'Installer l’app',
      install_hint: 'Ajoute Échecs à ton écran d’accueil',

      help_title: 'Comment jouer',
      help_body: 'Touchez une pièce pour voir ses coups possibles, puis touchez la case d’arrivée. Les deux joueurs jouent sur le même appareil, à tour de rôle.'
    },
    en: {
      app_title: 'Chess',
      tagline: 'Two players, offline',
      new_game: 'New game',
      undo: 'Undo',
      flip: 'Flip',
      resign: 'Resign',
      offer_draw: 'Offer draw',
      settings: 'Settings',
      language: 'Language',
      sound: 'Sound',
      coordinates: 'Coordinates',
      highlights: 'Move hints',
      autoflip: 'Auto-rotate',
      timer: 'Clock',
      clock_duration: 'Duration',
      close: 'Close',

      white: 'White',
      black: 'Black',
      turn_white: 'White to move',
      turn_black: 'Black to move',
      check: 'Check!',
      in_check: '{side} in check',

      result_checkmate: 'Checkmate',
      result_white_wins: 'White wins',
      result_black_wins: 'Black wins',
      result_draw: 'Draw',
      reason_checkmate: 'by checkmate',
      reason_stalemate: 'by stalemate',
      reason_fiftymove: 'by the 50-move rule',
      reason_material: 'insufficient material',
      reason_repetition: 'by threefold repetition',
      reason_resign: '{side} resigned',
      reason_agreement: 'by agreement',
      reason_timeout: 'on time',

      promote_title: 'Choose promotion',
      queen: 'Queen', rook: 'Rook', bishop: 'Bishop', knight: 'Knight',

      moves: 'Moves',
      captured: 'Captured',
      no_moves: 'No moves yet',

      confirm_new: 'Start a new game? The current game will be lost.',
      confirm_resign: '{side}, confirm resignation?',
      draw_offer: '{side} offers a draw. Accept?',
      yes: 'Yes', no: 'No',

      install: 'Install app',
      install_hint: 'Add Chess to your home screen',

      help_title: 'How to play',
      help_body: 'Tap a piece to see its legal moves, then tap the destination square. Both players share the same device and move in turn.'
    }
  };

  let current = 'fr';

  function detectDefault() {
    try {
      const saved = localStorage.getItem('chess_lang');
      if (saved && DICT[saved]) return saved;
    } catch (e) { /* ignore */ }
    const nav = (navigator.language || 'fr').slice(0, 2).toLowerCase();
    return DICT[nav] ? nav : 'fr';
  }

  function t(key, vars) {
    let str = (DICT[current] && DICT[current][key]) || (DICT.fr[key]) || key;
    if (vars) {
      for (const k in vars) str = str.replace('{' + k + '}', vars[k]);
    }
    return str;
  }

  function setLang(lang) {
    if (!DICT[lang]) return;
    current = lang;
    try { localStorage.setItem('chess_lang', lang); } catch (e) { /* ignore */ }
    document.documentElement.setAttribute('lang', lang);
  }

  function getLang() { return current; }

  window.I18N = { t, setLang, getLang, detectDefault, langs: Object.keys(DICT) };
})();
