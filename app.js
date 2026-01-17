// app.js - UI glue code for offline chess
(function(){
  const boardEl = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const sideSelect = document.getElementById('sideSelect');
  const difficultySelect = document.getElementById('difficultySelect');
  const timeSelect = document.getElementById('timeSelect');
  const newGameBtn = document.getElementById('newGameBtn');
  const undoBtn = document.getElementById('undoBtn');
  const resignBtn = document.getElementById('resignBtn');
  const whiteClockVal = document.getElementById('whiteClockVal');
  const blackClockVal = document.getElementById('blackClockVal');

  let state = ChessEngine.initialState();
  let selected = null; // [r,c]
  let legalMovesCache = [];
  let playerColor = 'w';
  let aiDifficulty = 3;
  let gameClock = 0; // seconds per side, 0 = no clock
  let clocks = {w:0,b:0};
  let clockInterval = null;
  let aiThinking = false;

  function reset(){ state = ChessEngine.initialState(); state.history = []; selected = null; legalMovesCache=[]; updateStatus('Ready'); }

  function startNewGame(){ reset(); playerColor = sideSelect.value==='white'?'w':'b'; aiDifficulty = parseInt(difficultySelect.value,10); gameClock = parseInt(timeSelect.value,10)*60; clocks = {w:gameClock,b:gameClock}; renderBoard(); updateClocks(); if(playerColor!=='w') { // AI to move first
    window.setTimeout(aiMove,50);
  }
  startClock(); }

  // Render grid squares once and place/update pieces in an overlay for animation
  let squaresCreated = false;
  const piecesLayer = document.createElement('div'); piecesLayer.className = 'pieces-layer'; boardEl.appendChild(piecesLayer);
  function renderBoard(){
    // create squares only once
    if(!squaresCreated){ boardEl.innerHTML = ''; for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const sq = document.createElement('div'); sq.className = 'square '+(((r+c)%2===0)?'light':'dark'); sq.dataset.r = r; sq.dataset.c = c; sq.addEventListener('click', onSquareClick); boardEl.appendChild(sq); } boardEl.appendChild(piecesLayer); squaresCreated = true; }
    // update pieces layer
    piecesLayer.innerHTML = '';
    const box = boardEl.getBoundingClientRect(); const size = box.width/8;
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const p = state.board[r][c]; if(!p) continue; const el = document.createElement('div'); el.className = 'piece'; el.textContent = pieceToChar(p); el.dataset.r = r; el.dataset.c = c; // position
        el.style.width = size+'px'; el.style.height = size+'px'; el.style.lineHeight = size+'px'; el.style.fontSize = Math.floor(size*0.6)+'px'; const left = c*size; const top = r*size; el.style.transform = `translate(${left}px, ${top}px)`; piecesLayer.appendChild(el);
    }
    highlightSelected();
  }

  function pieceToChar(p){ // simple Unicode pieces
    const map = {K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}; return map[p]||p; }

  function onSquareClick(e){ if(aiThinking) return; const rr=parseInt(e.currentTarget.dataset.r,10), cc=parseInt(e.currentTarget.dataset.c,10);
    const clicked = [rr,cc]; const p = state.board[rr][cc]; if(selected){ // attempt move
      const move = legalMovesCache.find(m=>m.from[0]===selected[0] && m.from[1]===selected[1] && m.to[0]===rr && m.to[1]===cc);
      if(move){ // if promotion square
        if((state.turn==='w' && rr===0 && state.board[selected[0]][selected[1]] && state.board[selected[0]][selected[1]].toLowerCase()==='p') || (state.turn==='b' && rr===7 && state.board[selected[0]][selected[1]] && state.board[selected[0]][selected[1]].toLowerCase()==='p')){
          const q = prompt('Promote to (q/r/b/n)?', 'q'); if(q) move.promotion = q;
        }
        // perform animated move then apply it to the engine
        performMoveWithAnimation(move);
        selected = null; legalMovesCache=[]; return;
      }
    }
    // otherwise select if piece of current turn
    if(p && (pieceColor(p)===state.turn)){
      selected = clicked; legalMovesCache = ChessEngine.generateMoves(state).filter(m=>m.from[0]===rr && m.from[1]===cc); renderBoard(); }
  }

  // Animate a move by cloning the piece DOM and translating it, then apply the engine move and re-render
  function performMoveWithAnimation(move, cb){
    aiThinking = true; // block input during animation
    const fr = move.from[0], fc = move.from[1], tr = move.to[0], tc = move.to[1];
    const fromEl = piecesLayer.querySelector(`.piece[data-r="${fr}"][data-c="${fc}"]`);
    if(!fromEl){ // no visual piece (shouldn't happen) -> just apply
      ChessEngine.makeMove(state, move, false); renderBoard(); aiThinking = false; postMove(); if(cb) cb(); return;
    }
    const box = boardEl.getBoundingClientRect(); const size = box.width/8;
    const clone = fromEl.cloneNode(true); clone.classList.add('anim-clone'); clone.style.width = size+'px'; clone.style.height = size+'px'; clone.style.lineHeight = size+'px'; clone.style.fontSize = Math.floor(size*0.6)+'px';
    // compute pixel coordinates relative to board
    const fromLeft = fc*size; const fromTop = fr*size; const toLeft = tc*size; const toTop = tr*size;
    clone.style.transform = `translate(${fromLeft}px, ${fromTop}px)`;
    boardEl.appendChild(clone);
    // force layout then animate
    requestAnimationFrame(()=>{ requestAnimationFrame(()=>{ clone.style.transition = 'transform 300ms ease'; clone.style.transform = `translate(${toLeft}px, ${toTop}px)`; }); });
    const cleanup = ()=>{ clone.remove(); ChessEngine.makeMove(state, move, false); renderBoard(); aiThinking = false; if(cb) cb(); postMove(); };
    clone.addEventListener('transitionend', cleanup, {once:true});
    // fallback timeout
    setTimeout(()=>{ if(document.body.contains(clone)) cleanup(); }, 700);
  }

  function pieceColor(p){ return p===p.toUpperCase()?'w':'b'; }

  function highlightSelected(){ // highlight selection + legal
    const sqs = boardEl.querySelectorAll('.square'); sqs.forEach(el => el.classList.remove('highlight'));
    if(selected){ const idx = selected[0]*8+selected[1]; const el = sqs[idx]; if(el) el.classList.add('highlight'); for(const m of legalMovesCache){ const id = m.to[0]*8+m.to[1]; const el2 = sqs[id]; if(el2) el2.classList.add('highlight'); } }
  }

  function postMove(){ updateStatus('Move made'); updateClocks(); const st = ChessEngine.gameStatus(state); if(st.over){ if(st.winner) { updateStatus('Game over: '+(st.winner===playerColor?'You won':'You lost')+' ('+st.reason+')'); } else updateStatus('Game over: Draw ('+st.reason+')'); stopClock(); return; }
    // if now it's AI's turn and AI color != playerColor, call AI
    if(state.turn !== playerColor){ // schedule AI start so UI updates (and animations finish)
      setTimeout(()=>aiMove(), 220);
    }
  }

  async function aiMove(){ aiThinking = true; updateStatus('AI thinking...'); // small human-like pre-think delay to avoid instant moves
    const preDelay = 200 + aiDifficulty*150; await new Promise(r=>setTimeout(r, preDelay));
    // Map difficulty to distinct search parameters so levels differ
    function getAIParams(difficulty){
      // difficulty expected to be numeric: 1 (easy), 3 (medium), 5 (hard)
      if(difficulty<=1) return {timeLimitMs: 300, maxDepth: 1, preDelay: 150};
      if(difficulty<=3) return {timeLimitMs: 1200, maxDepth: 3, preDelay: 300};
      return {timeLimitMs: 3000, maxDepth: 5, preDelay: 450};
    }
    const params = getAIParams(aiDifficulty);
    const timeLimitMs = params.timeLimitMs; const maxDepth = params.maxDepth;
    const best = ChessEngine.pickBestMove(state, {timeLimitMs, maxDepth});
    if(best){ // animate then apply move
      performMoveWithAnimation(best);
      updateStatus('AI moved');
    } else { updateStatus('AI resigns'); aiThinking = false; }
  }

  function updateStatus(text){ statusEl.textContent = 'Status: '+text; }

  function startClock(){ if(clockInterval) clearInterval(clockInterval); if(gameClock>0){ clockInterval = setInterval(()=>{ if(aiThinking) { /* AI thinking time doesn't decrement player's clocks here */ }
        // decrement current player's clock
        clocks[state.turn] = Math.max(0, clocks[state.turn]-1);
        updateClocks(); if(clocks[state.turn]===0){ // current player flag falls -> they lose
          updateStatus('Time out: '+(state.turn==='w'?'White':'Black')+' ran out of time'); stopClock(); }
      },1000); } }

  function stopClock(){ if(clockInterval) clearInterval(clockInterval); clockInterval=null; }

  function updateClocks(){ whiteClockVal.textContent = formatTime(clocks.w); blackClockVal.textContent = formatTime(clocks.b); }
  function formatTime(s){ if(gameClock===0) return '--:--'; const mm = Math.floor(s/60); const ss = s%60; return String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0'); }

  undoBtn.addEventListener('click', ()=>{ if(state.history.length){ ChessEngine.undoMove(state); renderBoard(); updateStatus('Undone'); } });
  newGameBtn.addEventListener('click', ()=>{ startNewGame(); });
  resignBtn.addEventListener('click', ()=>{ updateStatus('You resigned'); stopClock(); });

  // initial render (do not auto-start a game)
  reset(); renderBoard(); updateClocks();
  // expose for debugging
  window._chess_state = state;
})();