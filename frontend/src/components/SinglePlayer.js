import { useState, useEffect } from "react";
import axios from "axios";
import "../App.css";

function SinglePlayer() {
  const [gameId, setGameId] = useState(null);
  const [board, setBoard] = useState(Array(9).fill(""));
  const [currentPlayer, setCurrentPlayer] = useState("X");
  const [winner, setWinner] = useState(null);
  const [winningCells, setWinningCells] = useState([]);
  const [scoreboard, setScoreboard] = useState({ X: 0, O: 0, Draw: 0 });
  const [mode, setMode] = useState("pvp");
  const [difficulty, setDifficulty] = useState("easy");
  const [aiThinking, setAiThinking] = useState(false);

  useEffect(() => {
    startNewGame("pvp", "easy");
  }, []);

  // --- Backend base URL (auto-switch between local and production) ---
  const isLocal = window.location.hostname === "localhost";
  const API_BASE_URL = isLocal
    ? "http://127.0.0.1:8000"
    : "https://tic-tac-game-s0n5.onrender.com";

  // ✅ Start new game (fetch game_id)
  const startNewGame = async (selectedMode = "pvp", aiLevel = "easy") => {
    const res = await axios.post(`${API_BASE_URL}/sp/new-game`, {
      mode: selectedMode,
      ai_level: aiLevel,
    });
    setGameId(res.data.game_id);
    setBoard(res.data.board);
    setCurrentPlayer(res.data.current_player);
    setScoreboard(res.data.scoreboard || { X: 0, O: 0, Draw: 0 });
    setWinner(null);
    setWinningCells([]);
    setMode(res.data.mode);
    setDifficulty(aiLevel);
  };

  // ✅ Fetch board for current game
  // const fetchBoard = async () => {
  //   if (!gameId) return;
  //   const res = await axios.get(`${API_BASE_URL}/sp/board/${gameId}`);
  //   setBoard(res.data.board);
  //   setCurrentPlayer(res.data.current_player);
  //   setScoreboard(res.data.scoreboard || { X: 0, O: 0, Draw: 0 });
  //   setMode(res.data.mode || "pvp");
  // };

  // ✅ Make a move
  const makeMove = async (index) => {
    if (!gameId || board[index] !== "" || winner || aiThinking) return;

    // --- Step 1: Show player move instantly ---
    const newBoard = [...board];
    newBoard[index] = currentPlayer;
    setBoard(newBoard);

    // --- Step 2: Send move to backend ---
    const res = await axios.post(`${API_BASE_URL}/sp/move`, {
      position: index,
      game_id: gameId,
    });

    setScoreboard(res.data.scoreboard || { X: 0, O: 0, Draw: 0 });

    if (res.data.winner) {
      setWinner(res.data.winner);
      setWinningCells(res.data.winning_cells || []);
      return;
    } else {
      setCurrentPlayer(res.data.current_player);
    }

    // --- Step 3: If AI's turn, simulate delay then play ---
    if (mode !== "pvp" && res.data.current_player === "O") {
      setAiThinking(true);

      setTimeout(async () => {
        const aiRes = await axios.post(`${API_BASE_URL}/sp/move`, {
          position: -1, // treat -1 as "AI auto move"
          game_id: gameId,
        });

        setBoard(aiRes.data.board);
        setScoreboard(aiRes.data.scoreboard || { X: 0, O: 0, Draw: 0 });

        if (aiRes.data.winner) {
          setWinner(aiRes.data.winner);
          setWinningCells(aiRes.data.winning_cells || []);
        } else {
          setCurrentPlayer(aiRes.data.current_player);
        }

        setAiThinking(false);
      }, 1000); // simulate AI "thinking"
    }
  };

  // ✅ Reset game but keep same scoreboard
  const resetGame = async (selectedMode = "pvp", aiLevel = "easy") => {
    if (!gameId) return;
    const res = await axios.post(`${API_BASE_URL}/sp/reset/${gameId}`, {
      mode: selectedMode,
      ai_level: aiLevel,
    });
    setBoard(res.data.board);
    setCurrentPlayer(res.data.current_player);
    setScoreboard(res.data.scoreboard || { X: 0, O: 0, Draw: 0 });
    setWinner(null);
    setWinningCells([]);
    setMode(res.data.mode);
    setDifficulty(aiLevel);
  };

  // ✅ Undo move
  const undoMove = async () => {
    if (!gameId) return;
    const res = await axios.post(`${API_BASE_URL}/sp/undo/${gameId}`);
    setBoard(res.data.board);
    setCurrentPlayer(res.data.current_player);
    setScoreboard(res.data.scoreboard || { X: 0, O: 0, Draw: 0 });
    setWinner(null);
    setWinningCells([]);
  };


  return (
    <div className="game">
      <h1 className="title">🎮 Tic Tac Toe (Single Player)</h1>

      {/* Scoreboard */}
      <div className="scoreboard">
        <div className="score">Player X: <span>{scoreboard.X}</span></div>
        <div className="score">Player O: <span>{scoreboard.O}</span></div>
        <div className="score">Draws: <span>{scoreboard.Draw}</span></div>
      </div>

      {/* Mode Selection */}
      <div className="mode-buttons">
        <button
          className={mode === "pvp" ? "active" : ""}
          onClick={() => startNewGame("pvp")}
        >
          👫 Play vs Friend
        </button>

        <button
          className={mode !== "pvp" ? "active" : ""}
          onClick={() => startNewGame("ai", difficulty)}
        >
          🤖 Play vs AI ({difficulty})
        </button>
      </div>

      {/* Difficulty Selection */}
      {mode !== "pvp" && (
        <div className="difficulty">
          <label>Difficulty: </label>
          <select
            value={difficulty}
            onChange={(e) => startNewGame("ai", e.target.value)}
          >
            <option value="easy">Easy 🟢</option>
            <option value="medium">Medium 🟡</option>
            <option value="hard">Hard 🔴</option>
          </select>
        </div>
      )}

      {/* Status */}
      {winner ? (
        <h2 className="status">
          {winner === "Draw" ? "🤝 It's a Draw!" : `🏆 Winner: ${winner}`}
        </h2>
      ) : (
        <h2 className="status">👉 Current Player: {currentPlayer}</h2>
      )}

      {/* AI Thinking */}
      {aiThinking && mode !== "pvp" && !winner && (
        <p className="thinking">🤖 AI is thinking<span className="dots"></span></p>
      )}

      {/* Board */}
      <div className="board">
        {board.map((cell, i) => (
          <div
            key={i}
            className={`cell ${winningCells.includes(i) ? "highlight" : ""}`}
            onClick={() => makeMove(i)}
          >
            {cell}
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="controls">
        <button className="reset-btn" onClick={() => resetGame(mode, difficulty)}>
          🔄 New Game
        </button>
        <button className="undo-btn" onClick={undoMove} disabled={aiThinking}>
          ↩ Undo
        </button>
      </div>
    </div>
  );
}

export default SinglePlayer;
