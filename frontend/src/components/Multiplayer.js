import { useEffect, useRef, useState } from "react";
import axios from "axios";
import "../Multiplayer.css"; // custom styles

export default function Multiplayer() {
  const [gameId, setGameId] = useState(null);
  const [joinId, setJoinId] = useState("");
  const [board, setBoard] = useState(Array(9).fill(""));
  const [currentPlayer, setCurrentPlayer] = useState("X");
  const [winner, setWinner] = useState(null);
  const [winningCells, setWinningCells] = useState([]);
  const [scoreboard, setScoreboard] = useState({ X: 0, O: 0, Draw: 0 });
  const [waiting, setWaiting] = useState(true);
  const [yourSymbol, setYourSymbol] = useState(null);
  const [copied, setCopied] = useState(false);
  const [popupMessage, setPopupMessage] = useState(null);
  const [quitConfirm, setQuitConfirm] = useState(false);

  // ✅ New state
  const [players, setPlayers] = useState({});
  const [playerName, setPlayerName] = useState("");
  const [chat, setChat] = useState([]);
  const [chatMsg, setChatMsg] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const socketRef = useRef(null);

  // --- Auto-join if URL has ?game=xxx ---
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gameFromUrl = params.get("game");
    if (gameFromUrl) {
      joinGameFromLink(gameFromUrl);
    }
  }, []);

  // Define base API and WebSocket URLs
  const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || "http://127.0.0.1:8000";
  const WS_BASE_URL = API_BASE_URL.replace("https://", "wss://").replace("http://", "ws://");

  // --- Create new game ---
  const createGame = async () => {
    const res = await axios.post(`${API_BASE_URL}/mp/new-multi-game`);
    connectToGame(res.data.game_id);
  };

  // --- Join from input ---
  const joinGame = async () => {
    if (!joinId) return;
    joinGameFromLink(joinId);
  };

  // --- Join using ID ---
  const joinGameFromLink = async (id) => {
    try {
      await axios.get(`${API_BASE_URL}/mp/join-multi-game/${id}`);
      connectToGame(id);
    } catch {
      setPopupMessage("⚠️ Game not found!");
      setTimeout(() => setPopupMessage(null), 2000);
    }
  };

  // --- Connect WebSocket ---
  const connectToGame = (id) => {
    setGameId(id);
    const socket = new WebSocket(`${WS_BASE_URL}/mp/ws/${id}`);
    socketRef.current = socket;

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.event === "quit" || data.event === "join" || data.event === "bot") {
        setPopupMessage(data.message);
        setTimeout(() => setPopupMessage(null), 3000);
      }

      // ✅ Always sync game state
      if (data.waiting !== undefined) setWaiting(data.waiting);
      if (Array.isArray(data.board)) setBoard(data.board);
      if (data.scoreboard) setScoreboard(data.scoreboard);
      if (data.winner !== undefined) setWinner(data.winner);
      if (Array.isArray(data.winning_cells)) setWinningCells(data.winning_cells);
      if (data.current_player) setCurrentPlayer(data.current_player);
      if (data.your_symbol && !yourSymbol) setYourSymbol(data.your_symbol);

      // ✅ Reset after rematch
      if (data.winner === null) {
        setWinner(null);
        setWinningCells([]);
      }

      // ✅ Players + chat
      if (data.players) setPlayers(data.players);
      if (data.chat) setChat(data.chat);

      if (data.event === "player_name" && data.players) {
        setPlayers(data.players);
      }
      if (data.event === "chat" && data.chat) {
        setChat(data.chat);
      }
    };

    socket.onclose = () => {
      console.log("Disconnected from server");
      setWaiting(true);
    };
  };

  // --- Set player name ---
  const submitName = () => {
    if (socketRef.current && playerName.trim()) {
      socketRef.current.send(JSON.stringify({ action: "set_name", name: playerName }));
    }
  };

  // --- Send chat message ---
  const sendChat = () => {
    if (socketRef.current && chatMsg.trim()) {
      socketRef.current.send(JSON.stringify({ action: "chat", message: chatMsg }));
      setChatMsg("");
    }
  };

  // --- Fetch leaderboard ---
  const fetchLeaderboard = async () => {
    const res = await axios.get(`${API_BASE_URL}/mp/leaderboard`);
    setLeaderboard(res.data);
    setShowLeaderboard(true);
  };


  // --- Make a move ---
  const makeMove = (i) => {
    if (
      !socketRef.current ||
      !Array.isArray(board) ||
      board[i] !== "" ||
      winner || // disable if winner exists
      waiting ||
      yourSymbol === "spectator" ||
      yourSymbol !== currentPlayer
    )
      return;

    socketRef.current.send(JSON.stringify({ position: i }));
  };

  // --- Rematch ---
  const rematch = () => {
    if (socketRef.current) {
      // ✅ Reset frontend instantly too
      setWinner(null);
      setWinningCells([]);
      setBoard(Array(9).fill(""));
      setCurrentPlayer("X");
      socketRef.current.send(JSON.stringify({ action: "rematch" }));
    }
  };

  // --- Quit Game ---
  const quitGame = () => {
    if (socketRef.current) {
      socketRef.current.send(JSON.stringify({ action: "quit" }));
      socketRef.current.close();
    }
    setGameId(null);
    setBoard(Array(9).fill(""));
    setWinner(null);
    setYourSymbol(null);
    setQuitConfirm(false);
  };

  // --- Copy Game ID ---
  const copyGameId = () => {
    if (!gameId) return;
    navigator.clipboard.writeText(gameId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="multiplayer-container">
      <h1 className="title">🌍 Multiplayer Tic Tac Toe</h1>

      {!gameId ? (
        <div className="setup">
          <button className="btn create" onClick={createGame}>
            ➕ Create New Game
          </button>
          <div className="join-box">
            <input
              type="text"
              className="input"
              placeholder="Enter Game ID"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value)}
            />
            <button className="btn join" onClick={joinGame}>
              🔗 Join Game
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Player name input */}
          {!players[yourSymbol] && (
            <div className="name-setup">
              <input
                type="text"
                placeholder="Enter your name"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
              <button onClick={submitName}>✅ Set Name</button>
            </div>
          )}

          {/* Show players */}
          {players.X && players.O && (
            <p className="players">
              ❌ {players.X || "Player X"} vs ⭕ {players.O || "Player O"}
            </p>
          )}

          <p className="game-id">
            Game ID: <span>{gameId}</span>
          </p>

          {/* Copy ID (only host) */}
          {yourSymbol === "X" && (
            <div className="invite-wrapper">
              <button className="btn invite" onClick={copyGameId}>
                📋 Copy Game ID
              </button>
              {copied && <span className="copied-popup">✅ Copied!</span>}
            </div>
          )}

          {/* Board */}
          <div className="board">
            {Array.isArray(board) &&
              board.map((cell, i) => (
                <div
                  key={i}
                  className={`cell ${winningCells.includes(i) ? "highlight" : ""}`}
                  onClick={() => makeMove(i)}
                >
                  {cell}
                </div>
              ))}
          </div>

          {/* Status */}
          <h2 className="status">
            {waiting
              ? "⏳ Waiting for opponent..."
              : winner
                ? winner === "Draw"
                  ? "🤝 It's a Draw!"
                  : `🏆 Winner: ${winner}`
                : `👉 Turn: ${currentPlayer}`}
          </h2>

          {/* Controls */}
          <div className="controls">
            {winner && (
              <button className="btn rematch" onClick={rematch}>
                🔄 Rematch
              </button>
            )}
            <button className="btn quit" onClick={() => setQuitConfirm(true)}>
              ❌ Quit Game
            </button>
            <button className="btn leaderboard" onClick={fetchLeaderboard}>
              🏆 Leaderboard
            </button>
          </div>

          {/* Scoreboard */}
          <div className="scoreboard">
            <div className="score">❌: <span>{scoreboard.X}</span></div>
            <div className="score">⭕: <span>{scoreboard.O}</span></div>
            <div className="score">🤝 Draws: <span>{scoreboard.Draw}</span></div>
          </div>

          {/* Chat box */}
          <div className="chat-box">
            <div className="chat-messages" ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight; // Auto-scroll to bottom
            }}>
              {chat.map((c, idx) => (
                <p
                  key={idx}
                  className={c.role === yourSymbol ? "self" : "opponent"}
                >
                  <b>{c.name || c.role}</b>
                  {c.message}
                </p>
              ))}
            </div>

            {/* Input */}
            <div className="chat-input">
              <input
                type="text"
                placeholder="Type a message..."
                value={chatMsg}
                onChange={(e) => setChatMsg(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendChat()} // send on Enter
              />
              <button onClick={sendChat}>📨</button>
            </div>
          </div>

        </>
      )}

      {/* Leaderboard Modal */}
      {showLeaderboard && (
        <div className="leaderboard-modal">
          <h2>🏆 Leaderboard</h2>
          <ul>
            {leaderboard.map(([name, wins], i) => (
              <li key={i}>
                {i + 1}. {name} - {wins} wins
              </li>
            ))}
          </ul>
          <button onClick={() => setShowLeaderboard(false)}>Close</button>
        </div>
      )}

      {/* Popup */}
      {popupMessage && <div className="popup">{popupMessage}</div>}

      {/* Quit Confirmation */}
      {quitConfirm && (
        <div className="quit-confirm">
          <div className="quit-box">
            <p>⚠️ Are you sure you want to quit the game?</p>
            <button className="btn confirm" onClick={quitGame}>Yes, Quit</button>
            <button className="btn cancel" onClick={() => setQuitConfirm(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
