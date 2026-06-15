/* ===========================================================================
 * engine.js — Moteur d'échecs complet (règles officielles)
 * Pure logic, no DOM. Exposed as window.Engine.
 *
 * Board: 8x8 array board[row][col].
 *   row 0 = top (rank 8, black side), row 7 = bottom (rank 1, white side)
 *   col 0 = file a (left), col 7 = file h (right)
 * Pieces: single letters. UPPERCASE = white, lowercase = black, null = empty.
 *   K Q R B N P  /  k q r b n p
 * =========================================================================== */
(function () {
  'use strict';

  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING_D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function isInside(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function pieceColor(p) { return p == null ? null : (p === p.toUpperCase() ? 'w' : 'b'); }
  function other(color) { return color === 'w' ? 'b' : 'w'; }
  function sq(r, c) { return FILES[c] + (8 - r); }

  function initialState() {
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    const board = [];
    for (let r = 0; r < 8; r++) board.push(new Array(8).fill(null));
    for (let c = 0; c < 8; c++) {
      board[0][c] = back[c];          // black back rank
      board[1][c] = 'p';              // black pawns
      board[6][c] = 'P';              // white pawns
      board[7][c] = back[c].toUpperCase(); // white back rank
    }
    return {
      board,
      turn: 'w',
      castling: { K: true, Q: true, k: true, q: true },
      ep: null,           // en-passant target square [r,c] or null
      halfmove: 0,        // half-moves since last capture or pawn move (50-move rule)
      fullmove: 1
    };
  }

  function cloneState(s) {
    return {
      board: s.board.map(row => row.slice()),
      turn: s.turn,
      castling: { K: s.castling.K, Q: s.castling.Q, k: s.castling.k, q: s.castling.q },
      ep: s.ep ? [s.ep[0], s.ep[1]] : null,
      halfmove: s.halfmove,
      fullmove: s.fullmove
    };
  }

  function mv(fr, fc, tr, tc, flags) {
    return { from: [fr, fc], to: [tr, tc], flags: flags || {} };
  }

  /* ---- Pseudo-legal move generation (ignores own-king safety) ---- */

  function pawnMoves(s, r, c, color) {
    const moves = [];
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;
    const r1 = r + dir;

    if (isInside(r1, c) && s.board[r1][c] === null) {
      pushPawn(moves, r, c, r1, c, r1 === promoRow);
      if (r === startRow) {
        const r2 = r + 2 * dir;
        if (s.board[r2][c] === null) moves.push(mv(r, c, r2, c, { doublePush: true }));
      }
    }
    for (const dc of [-1, 1]) {
      const cc = c + dc;
      if (!isInside(r1, cc)) continue;
      const tgt = s.board[r1][cc];
      if (tgt !== null && pieceColor(tgt) !== color) {
        pushPawn(moves, r, c, r1, cc, r1 === promoRow);
      }
      if (s.ep && s.ep[0] === r1 && s.ep[1] === cc) {
        moves.push(mv(r, c, r1, cc, { enPassant: true }));
      }
    }
    return moves;
  }

  function pushPawn(moves, fr, fc, tr, tc, isPromo) {
    if (isPromo) {
      for (const piece of ['Q', 'R', 'B', 'N']) {
        moves.push(mv(fr, fc, tr, tc, { promotion: piece }));
      }
    } else {
      moves.push(mv(fr, fc, tr, tc, {}));
    }
  }

  function stepMoves(s, r, c, color, deltas) {
    const moves = [];
    for (const [dr, dc] of deltas) {
      const nr = r + dr, nc = c + dc;
      if (!isInside(nr, nc)) continue;
      const p = s.board[nr][nc];
      if (p === null || pieceColor(p) !== color) moves.push(mv(r, c, nr, nc, {}));
    }
    return moves;
  }

  function slideMoves(s, r, c, color, dirs) {
    const moves = [];
    for (const [dr, dc] of dirs) {
      let nr = r + dr, nc = c + dc;
      while (isInside(nr, nc)) {
        const p = s.board[nr][nc];
        if (p === null) {
          moves.push(mv(r, c, nr, nc, {}));
        } else {
          if (pieceColor(p) !== color) moves.push(mv(r, c, nr, nc, {}));
          break;
        }
        nr += dr; nc += dc;
      }
    }
    return moves;
  }

  function kingMoves(s, r, c, color) {
    const moves = stepMoves(s, r, c, color, KING_D);
    const opp = other(color);
    const homeRow = color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4) {
      const rights = color === 'w' ? s.castling : s.castling; // same object, keyed below
      const kSide = color === 'w' ? s.castling.K : s.castling.k;
      const qSide = color === 'w' ? s.castling.Q : s.castling.q;
      const rook = color === 'w' ? 'R' : 'r';
      // King side
      if (kSide && s.board[homeRow][5] === null && s.board[homeRow][6] === null &&
        s.board[homeRow][7] === rook &&
        !isSquareAttacked(s, homeRow, 4, opp) &&
        !isSquareAttacked(s, homeRow, 5, opp) &&
        !isSquareAttacked(s, homeRow, 6, opp)) {
        moves.push(mv(r, c, homeRow, 6, { castle: color === 'w' ? 'K' : 'k' }));
      }
      // Queen side
      if (qSide && s.board[homeRow][3] === null && s.board[homeRow][2] === null &&
        s.board[homeRow][1] === null && s.board[homeRow][0] === rook &&
        !isSquareAttacked(s, homeRow, 4, opp) &&
        !isSquareAttacked(s, homeRow, 3, opp) &&
        !isSquareAttacked(s, homeRow, 2, opp)) {
        moves.push(mv(r, c, homeRow, 2, { castle: color === 'w' ? 'Q' : 'q' }));
      }
    }
    return moves;
  }

  function pieceMoves(s, r, c) {
    const p = s.board[r][c];
    if (!p) return [];
    const color = pieceColor(p);
    switch (p.toLowerCase()) {
      case 'p': return pawnMoves(s, r, c, color);
      case 'n': return stepMoves(s, r, c, color, KNIGHT);
      case 'b': return slideMoves(s, r, c, color, DIAG);
      case 'r': return slideMoves(s, r, c, color, ORTH);
      case 'q': return slideMoves(s, r, c, color, DIAG.concat(ORTH));
      case 'k': return kingMoves(s, r, c, color);
      default: return [];
    }
  }

  function generateAllPseudoLegal(s, color) {
    const moves = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = s.board[r][c];
        if (p && pieceColor(p) === color) moves.push(...pieceMoves(s, r, c));
      }
    }
    return moves;
  }

  /* ---- Attacks & check ---- */

  function isSquareAttacked(s, r, c, byColor) {
    // Pawns
    const pawn = byColor === 'w' ? 'P' : 'p';
    const pdir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pdir, pc = c + dc;
      if (isInside(pr, pc) && s.board[pr][pc] === pawn) return true;
    }
    // Knights
    const kn = byColor === 'w' ? 'N' : 'n';
    for (const [dr, dc] of KNIGHT) {
      const nr = r + dr, nc = c + dc;
      if (isInside(nr, nc) && s.board[nr][nc] === kn) return true;
    }
    // King
    const kg = byColor === 'w' ? 'K' : 'k';
    for (const [dr, dc] of KING_D) {
      const nr = r + dr, nc = c + dc;
      if (isInside(nr, nc) && s.board[nr][nc] === kg) return true;
    }
    // Bishop / Queen (diagonals)
    const bSet = byColor === 'w' ? ['B', 'Q'] : ['b', 'q'];
    for (const [dr, dc] of DIAG) {
      let nr = r + dr, nc = c + dc;
      while (isInside(nr, nc)) {
        const p = s.board[nr][nc];
        if (p !== null) { if (bSet.indexOf(p) !== -1) return true; break; }
        nr += dr; nc += dc;
      }
    }
    // Rook / Queen (orthogonals)
    const rSet = byColor === 'w' ? ['R', 'Q'] : ['r', 'q'];
    for (const [dr, dc] of ORTH) {
      let nr = r + dr, nc = c + dc;
      while (isInside(nr, nc)) {
        const p = s.board[nr][nc];
        if (p !== null) { if (rSet.indexOf(p) !== -1) return true; break; }
        nr += dr; nc += dc;
      }
    }
    return false;
  }

  function findKing(s, color) {
    const king = color === 'w' ? 'K' : 'k';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (s.board[r][c] === king) return [r, c];
    return null;
  }

  function inCheck(s, color) {
    const k = findKing(s, color);
    if (!k) return false;
    return isSquareAttacked(s, k[0], k[1], other(color));
  }

  /* ---- Apply a move, returning a NEW state ---- */

  function makeMove(state, move) {
    const s = cloneState(state);
    const [fr, fc] = move.from;
    const [tr, tc] = move.to;
    const piece = s.board[fr][fc];
    const color = pieceColor(piece);
    const isPawn = piece.toLowerCase() === 'p';
    const prevEp = s.ep;

    s.ep = null;
    if (isPawn || s.board[tr][tc] !== null) s.halfmove = 0; else s.halfmove++;

    // Move the piece
    s.board[tr][tc] = piece;
    s.board[fr][fc] = null;

    // En-passant capture
    if (isPawn && move.flags.enPassant) {
      s.board[fr][tc] = null;
      s.halfmove = 0;
    } else if (isPawn && prevEp && tr === prevEp[0] && tc === prevEp[1] && fc !== tc) {
      s.board[fr][tc] = null;
      s.halfmove = 0;
    }

    // Double push sets en-passant target
    if (isPawn && Math.abs(tr - fr) === 2) s.ep = [(tr + fr) / 2, fc];

    // Promotion
    if (isPawn && (tr === 0 || tr === 7)) {
      const promo = (move.flags.promotion || move.promotion || 'Q').toUpperCase();
      s.board[tr][tc] = color === 'w' ? promo : promo.toLowerCase();
    }

    // Castling: move the rook too
    if (piece.toLowerCase() === 'k' && Math.abs(tc - fc) === 2) {
      if (tc === 6) { s.board[tr][5] = s.board[tr][7]; s.board[tr][7] = null; }
      else if (tc === 2) { s.board[tr][3] = s.board[tr][0]; s.board[tr][0] = null; }
    }

    // Update castling rights
    if (piece === 'K') { s.castling.K = false; s.castling.Q = false; }
    if (piece === 'k') { s.castling.k = false; s.castling.q = false; }
    if (fr === 7 && fc === 0) s.castling.Q = false;
    if (fr === 7 && fc === 7) s.castling.K = false;
    if (fr === 0 && fc === 0) s.castling.q = false;
    if (fr === 0 && fc === 7) s.castling.k = false;
    if (tr === 7 && tc === 0) s.castling.Q = false;
    if (tr === 7 && tc === 7) s.castling.K = false;
    if (tr === 0 && tc === 0) s.castling.q = false;
    if (tr === 0 && tc === 7) s.castling.k = false;

    if (color === 'b') s.fullmove++;
    s.turn = other(color);
    return s;
  }

  /* ---- Fully-legal moves ---- */

  function legalMoves(s) {
    const color = s.turn;
    const pseudo = generateAllPseudoLegal(s, color);
    const legal = [];
    for (const m of pseudo) {
      const ns = makeMove(s, m);
      if (!inCheck(ns, color)) legal.push(m);
    }
    return legal;
  }

  function legalMovesFrom(s, r, c) {
    const p = s.board[r][c];
    if (!p || pieceColor(p) !== s.turn) return [];
    const color = s.turn;
    return pieceMoves(s, r, c).filter(m => !inCheck(makeMove(s, m), color));
  }

  /* ---- Draw conditions ---- */

  function insufficientMaterial(s) {
    const minor = [];
    let others = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = s.board[r][c];
        if (!p) continue;
        const t = p.toLowerCase();
        if (t === 'k') continue;
        if (t === 'b' || t === 'n') minor.push({ p, sqColor: (r + c) % 2 });
        else others++;
      }
    }
    if (others > 0) return false;
    if (minor.length === 0) return true;                 // K vs K
    if (minor.length === 1) return true;                 // K+minor vs K
    if (minor.length === 2) {                            // K+B vs K+B, bishops same color
      const [a, b] = minor;
      if (a.p.toLowerCase() === 'b' && b.p.toLowerCase() === 'b' &&
        pieceColor(a.p) !== pieceColor(b.p) && a.sqColor === b.sqColor) return true;
    }
    return false;
  }

  function positionKey(s) {
    let str = '';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) str += s.board[r][c] || '.';
    str += '|' + s.turn;
    str += '|' + (s.castling.K ? 'K' : '') + (s.castling.Q ? 'Q' : '') +
      (s.castling.k ? 'k' : '') + (s.castling.q ? 'q' : '');
    str += '|' + (s.ep ? sq(s.ep[0], s.ep[1]) : '-');
    return str;
  }

  /* ---- Game status ----
   * Returns { over, result, reason }
   *   result: 'white' | 'black' | 'draw' | null
   *   reason: 'checkmate' | 'stalemate' | 'fiftymove' | 'material' | 'check' | null
   */
  function status(s) {
    const moves = legalMoves(s);
    const check = inCheck(s, s.turn);
    if (moves.length === 0) {
      if (check) return { over: true, result: s.turn === 'w' ? 'black' : 'white', reason: 'checkmate' };
      return { over: true, result: 'draw', reason: 'stalemate' };
    }
    if (s.halfmove >= 100) return { over: true, result: 'draw', reason: 'fiftymove' };
    if (insufficientMaterial(s)) return { over: true, result: 'draw', reason: 'material' };
    return { over: false, result: null, reason: check ? 'check' : null };
  }

  /* ---- Standard Algebraic Notation (SAN) ---- */

  function moveToSAN(s, move) {
    if (move.flags.castle) {
      const side = move.flags.castle.toLowerCase();
      return checkSuffix(s, move, side === 'k' ? 'O-O' : 'O-O-O');
    }
    const [fr, fc] = move.from;
    const [tr, tc] = move.to;
    const piece = s.board[fr][fc];
    const type = piece.toUpperCase();
    const isPawn = type === 'P';
    const capture = s.board[tr][tc] !== null || move.flags.enPassant;
    let san = '';

    if (isPawn) {
      if (capture) san += FILES[fc] + 'x';
      san += sq(tr, tc);
      if (tr === 0 || tr === 7) san += '=' + (move.flags.promotion || 'Q').toUpperCase();
    } else {
      san += type;
      san += disambiguation(s, move, type, pieceColor(piece));
      if (capture) san += 'x';
      san += sq(tr, tc);
    }
    return checkSuffix(s, move, san);
  }

  function disambiguation(s, move, type, color) {
    const [tr, tc] = move.to;
    const rivals = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (r === move.from[0] && c === move.from[1]) continue;
        const p = s.board[r][c];
        if (!p || p.toUpperCase() !== type || pieceColor(p) !== color) continue;
        const can = pieceMoves(s, r, c).some(m =>
          m.to[0] === tr && m.to[1] === tc && !inCheck(makeMove(s, m), color));
        if (can) rivals.push([r, c]);
      }
    }
    if (rivals.length === 0) return '';
    const [fr, fc] = move.from;
    const sameFile = rivals.some(([, c]) => c === fc);
    const sameRank = rivals.some(([r]) => r === fr);
    if (!sameFile) return FILES[fc];
    if (!sameRank) return String(8 - fr);
    return FILES[fc] + String(8 - fr);
  }

  function checkSuffix(s, move, san) {
    const ns = makeMove(s, move);
    if (inCheck(ns, ns.turn)) {
      san += legalMoves(ns).length === 0 ? '#' : '+';
    }
    return san;
  }

  /* ---- Public API ---- */
  window.Engine = {
    FILES, initialState, cloneState, makeMove, legalMoves, legalMovesFrom,
    inCheck, status, moveToSAN, positionKey, pieceColor, sq, isSquareAttacked,
    findKing, insufficientMaterial
  };
})();
