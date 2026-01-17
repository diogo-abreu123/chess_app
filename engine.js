// engine.js - Minimal chess engine and rules
// Board representation: 8x8 array, rows 0..7 = rank 8..1
// Pieces: 'P','N','B','R','Q','K' for white, lowercase for black

(function(global){
  const START_FEN = "rn1qkbnr/ppp1pppp/8/3p4/8/4P3/PPPP1PPP/RNBQKBNR w KQkq - 0 1"; // we'll override with standard
  // Use standard starting position
  const STANDARD_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  function cloneBoard(board){
    return board.map(r=>r.slice());
  }

  function parseFEN(fen){
    const parts = fen.split(' ');
    const rows = parts[0].split('/');
    const board = [];
    for(let r=0;r<8;r++){
      const row = [];
      const fenRow = rows[r];
      for(let i=0;i<fenRow.length;i++){
        const ch = fenRow[i];
        if(/[0-9]/.test(ch)){
          const n = parseInt(ch,10);
          for(let k=0;k<n;k++) row.push(null);
        } else row.push(ch);
      }
      board.push(row);
    }
    const side = parts[1] === 'w' ? 'w' : 'b';
    const castling = parts[2];
    const enpassant = parts[3] === '-' ? null : parts[3];
    return {board,side,castling,enpassant,halfmove:parseInt(parts[4]||'0',10),fullmove:parseInt(parts[5]||'1',10)};
  }

  function initialState(){
    const p = parseFEN(STANDARD_FEN + ' w KQkq - 0 1');
    return {
      board: p.board,
      turn: p.side,
      castling: p.castling,
      enpassant: null,
      halfmove: 0,
      fullmove: 1,
      history: []
    };
  }

  function inBounds(r,c){ return r>=0 && r<8 && c>=0 && c<8; }
  function pieceColor(p){ if(!p) return null; return p === p.toUpperCase() ? 'w' : 'b'; }

  function findKing(board,color){
    const king = color==='w' ? 'K' : 'k';
    for(let r=0;r<8;r++) for(let c=0;c<8;c++) if(board[r][c]===king) return [r,c];
    return null;
  }

  function isSquareAttacked(board, r, c, byColor){
    // by pawns
    // For a target square (r,c), a white pawn that attacks it must be on (r+1, c+-1).
    // Conversely a black pawn that attacks it must be on (r-1, c+-1).
    const dir = byColor==='w' ? 1 : -1;
    const pawn = byColor==='w' ? 'P' : 'p';
    if(inBounds(r+dir,c-1) && board[r+dir][c-1]===pawn) return true;
    if(inBounds(r+dir,c+1) && board[r+dir][c+1]===pawn) return true;
    // knights
    const knights = byColor==='w' ? 'N' : 'n';
    const nMoves = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for(const [dr,dc] of nMoves){
      const rr=r+dr, cc=c+dc; if(inBounds(rr,cc) && board[rr][cc]===knights) return true;
    }
    // sliders: bishops/rooks/queen
    const directions = [ [-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1] ];
    for(const [dr,dc] of directions){
      let rr=r+dr, cc=c+dc, dist=1;
      while(inBounds(rr,cc)){
        const p = board[rr][cc];
        if(p){
          const col = pieceColor(p);
          if(col===byColor){
            const up = p.toLowerCase();
            if(dist===1 && up==='k') return true; // king adjacent
            if(dr===0||dc===0){ // rook or queen
              if(up==='r' || up==='q') return true;
            }
            if(dr!==0 && dc!==0){ // bishop or queen
              if(up==='b' || up==='q') return true;
            }
          }
          break;
        }
        rr+=dr; cc+=dc; dist++;
      }
    }
    return false;
  }

  function generateMoves(state){
    const board = state.board;
    const side = state.turn;
    const moves = [];
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const p = board[r][c]; if(!p) continue;
      const color = pieceColor(p); if(color!==side) continue;
      const lower = p.toLowerCase();
      if(lower==='p'){
        const dir = color==='w' ? -1 : 1;
        const startRank = color==='w' ? 6 : 1;
        // single
        if(inBounds(r+dir,c) && !board[r+dir][c]) moves.push({from:[r,c],to:[r+dir,c]});
        // double
        if(r===startRank && !board[r+dir][c] && !board[r+2*dir][c]) moves.push({from:[r,c],to:[r+2*dir,c],double:true});
        // captures
        for(const dc of [-1,1]){
          const rr=r+dir, cc=c+dc; if(inBounds(rr,cc) && board[rr][cc] && pieceColor(board[rr][cc])!==color) moves.push({from:[r,c],to:[rr,cc]});
        }
        // en passant
        if(state.enpassant){
          const epc = algebraicToCoords(state.enpassant);
          if(Math.abs(epc[1]-c)===1 && epc[0]===r+dir) moves.push({from:[r,c],to:[epc[0],epc[1]],enpassant:true});
        }
        // promotions will be handled when making move (if reaching last rank)
      } else if(lower==='n'){
        const nMoves = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for(const [dr,dc] of nMoves){const rr=r+dr,cc=c+dc; if(inBounds(rr,cc) && (!board[rr][cc]||pieceColor(board[rr][cc])!==color)) moves.push({from:[r,c],to:[rr,cc]});}
      } else if(lower==='b' || lower==='r' || lower==='q'){
        const dirs = lower==='b'? [[-1,-1],[-1,1],[1,-1],[1,1]] : lower==='r'? [[-1,0],[1,0],[0,-1],[0,1]] : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
        for(const [dr,dc] of dirs){ let rr=r+dr,cc=c+dc; while(inBounds(rr,cc)){ if(!board[rr][cc]){ moves.push({from:[r,c],to:[rr,cc]}); } else { if(pieceColor(board[rr][cc])!==color) moves.push({from:[r,c],to:[rr,cc]}); break;} rr+=dr; cc+=dc; } }
      } else if(lower==='k'){
        for(const dr of [-1,0,1]) for(const dc of [-1,0,1]){ if(dr===0 && dc===0) continue; const rr=r+dr,cc=c+dc; if(inBounds(rr,cc) && (!board[rr][cc]||pieceColor(board[rr][cc])!==color)) moves.push({from:[r,c],to:[rr,cc]}); }
        // castling
        if(color==='w'){
          if(state.castling && state.castling.indexOf('K')!==-1){ // king side
            if(!board[7][5] && !board[7][6] && !isSquareAttacked(board,7,4,'b') && !isSquareAttacked(board,7,5,'b') && !isSquareAttacked(board,7,6,'b')) moves.push({from:[7,4],to:[7,6],castle:'K'});
          }
          if(state.castling && state.castling.indexOf('Q')!==-1){ // queen side
            if(!board[7][1] && !board[7][2] && !board[7][3] && !isSquareAttacked(board,7,4,'b') && !isSquareAttacked(board,7,3,'b') && !isSquareAttacked(board,7,2,'b')) moves.push({from:[7,4],to:[7,2],castle:'Q'});
          }
        } else {
          if(state.castling && state.castling.indexOf('k')!==-1){ if(!board[0][5] && !board[0][6] && !isSquareAttacked(board,0,4,'w') && !isSquareAttacked(board,0,5,'w') && !isSquareAttacked(board,0,6,'w')) moves.push({from:[0,4],to:[0,6],castle:'k'}); }
          if(state.castling && state.castling.indexOf('q')!==-1){ if(!board[0][1] && !board[0][2] && !board[0][3] && !isSquareAttacked(board,0,4,'w') && !isSquareAttacked(board,0,3,'w') && !isSquareAttacked(board,0,2,'w')) moves.push({from:[0,4],to:[0,2],castle:'q'}); }
        }
      }
    }
    // filter out illegal moves that leave king in check
    const legal = [];
    for(const m of moves){
      const copyState = {
        board: cloneBoard(state.board),
        turn: state.turn,
        castling: state.castling,
        enpassant: state.enpassant,
        halfmove: state.halfmove,
        fullmove: state.fullmove
      };
      makeMove(copyState, m, true);
      const kingPos = findKing(copyState.board, state.turn);
      if(!kingPos) continue; // shouldn't happen
      const inCheck = isSquareAttacked(copyState.board, kingPos[0], kingPos[1], oppositeColor(state.turn));
      if(!inCheck) legal.push(m);
    }
    return legal;
  }

  function oppositeColor(c){ return c==='w'?'b':'w'; }

  function algebraicToCoords(s){ // e.g., 'e4' -> [4,4]
    if(!s) return null; const file = s[0], rank = parseInt(s[1],10); const c = file.charCodeAt(0)-'a'.charCodeAt(0); const r = 8-rank; return [r,c];
  }
  function coordsToAlgebraic([r,c]){ return String.fromCharCode('a'.charCodeAt(0)+c) + (8-r); }

  function makeMove(state, move, nosave){
    // move: {from:[r,c],to:[r,c],promotion:'q' optional, castle:..., enpassant, double}
    const [fr,fc] = move.from; const [tr,tc] = move.to;
    const piece = state.board[fr][fc];
    const captured = state.board[tr][tc];
    if(!nosave){
      state.history.push({from:move.from,to:move.to,piece,captured,castling:state.castling,enpassant:state.enpassant,halfmove:state.halfmove,fullmove:state.fullmove});
    }
    // handle enpassant capture
    if(move.enpassant){
      const capR = state.turn==='w' ? tr+1 : tr-1; state.board[capR][tc] = null;
    }
    // move piece
    state.board[tr][tc] = piece;
    state.board[fr][fc] = null;
    // promotion
    if(piece && piece.toLowerCase()==='p'){
      if(tr===0 || tr===7){
        const promo = move.promotion || (state.turn==='w'?'q':'q');
        state.board[tr][tc] = state.turn==='w' ? promo.toUpperCase() : promo.toLowerCase();
      }
    }
    // castling rook move
    if(move.castle){
      if(move.castle==='K' || move.castle==='k'){
        // white: rook from h1->f1 (7,7->7,5), black: h8->f8 (0,7->0,5)
        const rr = (state.turn==='w')?7:0; state.board[rr][5] = state.board[rr][7]; state.board[rr][7]=null;
      } else if(move.castle==='Q' || move.castle==='q'){
        const rr = (state.turn==='w')?7:0; state.board[rr][3] = state.board[rr][0]; state.board[rr][0]=null;
      }
    }
    // update castling rights if king or rook moved/captured
    let newCastling = state.castling || '';
    if(piece && piece.toLowerCase()==='k'){
      if(state.turn==='w') newCastling = newCastling.replace(/K|Q/g,''); else newCastling = newCastling.replace(/k|q/g,'');
    }
    if(piece && piece.toLowerCase()==='r'){
      if(fr===7 && fc===7) newCastling = newCastling.replace('K','');
      if(fr===7 && fc===0) newCastling = newCastling.replace('Q','');
      if(fr===0 && fc===7) newCastling = newCastling.replace('k','');
      if(fr===0 && fc===0) newCastling = newCastling.replace('q','');
    }
    if(captured && captured.toLowerCase()==='r'){
      if(tr===7 && tc===7) newCastling = newCastling.replace('K','');
      if(tr===7 && tc===0) newCastling = newCastling.replace('Q','');
      if(tr===0 && tc===7) newCastling = newCastling.replace('k','');
      if(tr===0 && tc===0) newCastling = newCastling.replace('q','');
    }
    state.castling = newCastling;
    // set en passant target
    if(piece && piece.toLowerCase()==='p' && Math.abs(tr-fr)===2){ state.enpassant = coordsToAlgebraic([(fr+tr)/2, fc]); } else state.enpassant = null;
    // halfmove/fullmove
    if(piece && piece.toLowerCase()==='p' || captured) state.halfmove = 0; else state.halfmove++;
    if(state.turn==='b') state.fullmove++;
    state.turn = oppositeColor(state.turn);
  }

  function undoMove(state){
    const last = state.history.pop(); if(!last) return;
    const {from,to,piece,captured,castling,enpassant,halfmove,fullmove} = last;
    const [fr,fc]=from, [tr,tc]=to;
    state.board[fr][fc] = piece;
    state.board[tr][tc] = captured;
    state.castling = castling; state.enpassant = enpassant; state.halfmove = halfmove; state.fullmove = fullmove; state.turn = oppositeColor(state.turn);
  }

  function isInCheck(state, color){
    const kp = findKing(state.board,color); if(!kp) return false; return isSquareAttacked(state.board,kp[0],kp[1],oppositeColor(color));
  }

  function gameStatus(state){
    const moves = generateMoves(state);
    if(moves.length===0){
      if(isInCheck(state, state.turn)) return {over:true, winner: oppositeColor(state.turn), reason:'checkmate'};
      return {over:true, winner:null, reason:'stalemate'};
    }
    // fifty-move rule, insufficient material etc. omitted
    return {over:false};
  }

  // simple evaluation
  const pieceValues = {p:100, n:320, b:330, r:500, q:900, k:20000};
  function evaluate(state){
    let s=0; for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const p=state.board[r][c]; if(!p) continue; const val = pieceValues[p.toLowerCase()]||0; s += (p===p.toUpperCase()? val : -val); }
    return s * (state.turn==='w'?1:-1); // perspective: higher is better for side to move
  }

  // AI: minimax with alpha-beta and time limit iterative deepening
  function pickBestMove(state, opts){
    const start = performance.now(); const timeLimit = opts && opts.timeLimitMs ? opts.timeLimitMs : 1000; const maxDepth = opts && opts.maxDepth ? opts.maxDepth : 3;
    let best=null;
    let depth=1;
    while(depth<=maxDepth){
      let bestAtDepth = null; let bestScore = -Infinity;
      const moves = generateMoves(state);
      for(const m of moves){
        const copy = {board: cloneBoard(state.board), turn: state.turn, castling:state.castling, enpassant:state.enpassant, halfmove:state.halfmove, fullmove:state.fullmove, history:[]};
        makeMove(copy,m,true);
        const score = -negamax(copy, depth-1, -Infinity, Infinity, start, timeLimit);
        if(score>bestScore){ bestScore=score; bestAtDepth = m; }
        if(performance.now()-start > timeLimit) break;
      }
      if(performance.now()-start > timeLimit) break;
      if(bestAtDepth) { best = bestAtDepth; }
      depth++;
    }
    return best;
  }

  function negamax(state, depth, alpha, beta, start, timeLimit){
    if(performance.now()-start > timeLimit) return 0;
    const status = gameStatus(state); if(status.over) return status.winner ? (status.winner===state.turn ? 999999 : -999999) : 0;
    if(depth===0) return evaluate(state);
    let max = -Infinity;
    const moves = generateMoves(state);
    for(const m of moves){
      const copy = {board: cloneBoard(state.board), turn: state.turn, castling:state.castling, enpassant:state.enpassant, halfmove:state.halfmove, fullmove:state.fullmove, history:[]};
      makeMove(copy,m,true);
      const val = -negamax(copy, depth-1, -beta, -alpha, start, timeLimit);
      if(val>max) max=val;
      if(val>alpha) alpha=val;
      if(alpha>=beta) break;
      if(performance.now()-start > timeLimit) break;
    }
    return max;
  }

  // expose API
  global.ChessEngine = {
    initialState,
    parseFEN,
    generateMoves,
    makeMove,
    undoMove,
    isInCheck,
    gameStatus,
    pickBestMove,
    algebraicToCoords,
    coordsToAlgebraic,
    cloneBoard
  };
})(window);
