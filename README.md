# Offline Chess

This is a simple offline chess app (static HTML + JS) that runs entirely in the browser — no external APIs or services required.

Features
- Play vs built-in AI (no internet required)
- Choose which side to play (White/Black)
- Difficulty levels (Easy / Medium / Hard mapped to AI search depth)
- Optional play clock per side
- Basic rules: legal moves, castling, promotion, en passant support

How to run
- Open `index.html` in a browser (double-click or use a local server).

If you'd like to serve it from a simple local static server (recommended for best compatibility):

PowerShell command (Windows):

```powershell
# Serve current folder on port 8000 (needs Python installed)
python -m http.server 8000; Start-Process "http://localhost:8000/index.html"
```

Notes
- The AI is a minimax/negamax implementation with alpha-beta and a simple evaluation function. Difficulty controls search depth/time heuristics.
- This is intended as a self-contained offline app; the implementation is simple and can be expanded with more features (PGN export, undo stack UI, move animations).

Want improvements?
- I can add move history, PGN export, better evaluation, GUI improvements, or installable Electron packaging. Tell me which next.
