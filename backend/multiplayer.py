from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
import uuid, asyncio, random

# Import features
from features.players import set_player_name, get_player_name, get_all_players
from features.chat import add_chat_message, get_chat
from features.leaderboard import update_leaderboard, get_leaderboard

router = APIRouter()

# Game state storage for multiplayer
games = {}         # {game_id: {board, current_player, scoreboard, move_history, bot: bool}}
connections = {}   # {game_id: [{"ws": WebSocket, "role": str}]}


# -----------------------------
# Helpers
# -----------------------------
def check_winner(board):
    wins = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],  # rows
        [0, 3, 6], [1, 4, 7], [2, 5, 8],  # cols
        [0, 4, 8], [2, 4, 6],             # diagonals
    ]
    for a, b, c in wins:
        if board[a] and board[a] == board[b] == board[c]:
            return board[a], [a, b, c]
    if "" not in board:
        return "Draw", []
    return None, []


def update_scoreboard(game, winner):
    if winner in ["X", "O"]:
        game["scoreboard"][winner] += 1
    elif winner == "Draw":
        game["scoreboard"]["Draw"] += 1


async def bot_move(game_id):
    """Simple bot auto move for 'O'"""
    await asyncio.sleep(1)  # simulate thinking
    game = games[game_id]
    board = game["board"]
    available = [i for i, v in enumerate(board) if v == ""]
    if not available:
        return
    move_index = random.choice(available)
    board[move_index] = "O"
    game["move_history"].append(move_index)

    winner, winning_cells = check_winner(board)
    if winner:
        update_scoreboard(game, winner)
        response = {
            "game_id": game_id,
            "board": list(board),
            "winner": winner,
            "winning_cells": winning_cells,
            "scoreboard": game["scoreboard"],
            "waiting": False,
            "players": get_all_players(game_id)
        }
    else:
        game["current_player"] = "X"
        response = {
            "game_id": game_id,
            "board": list(board),
            "current_player": "X",
            "scoreboard": game["scoreboard"],
            "waiting": False,
            "players": get_all_players(game_id)
        }

    # Broadcast
    for conn in connections.get(game_id, []):
        await conn["ws"].send_json({**response, "your_symbol": conn["role"]})


# -----------------------------
# Routes
# -----------------------------
@router.post("/new-multi-game")
def new_multi_game():
    """Create a new multiplayer game session"""
    game_id = str(uuid.uuid4())
    games[game_id] = {
        "board": [""] * 9,
        "current_player": "X",
        "move_history": [],
        "scoreboard": {"X": 0, "O": 0, "Draw": 0},
        "bot": False
    }
    return {
        "game_id": game_id,
        **games[game_id],
        "player_count": len(connections.get(game_id, [])),
    }


@router.websocket("/ws/{game_id}")
async def websocket_endpoint(websocket: WebSocket, game_id: str):
    """Real-time multiplayer communication"""
    await websocket.accept()

    if game_id not in connections:
        connections[game_id] = []

    # Assign role
    if len(connections[game_id]) == 0:
        player_symbol = "X"
    elif len(connections[game_id]) == 1:
        player_symbol = "O"
    else:
        player_symbol = "spectator"

    # Add connection
    connections[game_id].append({"ws": websocket, "role": player_symbol})

    try:
        game = games.get(game_id)

        # Send initial state
        await websocket.send_json({
            "event": "role_assigned",
            "game_id": game_id,
            "board": list(game["board"]) if game else [""] * 9,
            "current_player": game["current_player"] if game else "X",
            "scoreboard": game["scoreboard"] if game else {"X": 0, "O": 0, "Draw": 0},
            "waiting": len(connections[game_id]) < 2,
            "your_symbol": player_symbol,
            "players": get_all_players(game_id),
            "chat": get_chat(game_id)
        })

        # Notify when both players joined
        if len(connections[game_id]) == 2 and game:
            for conn in connections[game_id]:
                await conn["ws"].send_json({
                    "event": "join",
                    "message": "🎮 Opponent joined! Match starting...",
                    "your_symbol": conn["role"],
                    "game_id": game_id,
                    "board": list(game["board"]),
                    "current_player": game["current_player"],
                    "scoreboard": game["scoreboard"],
                    "waiting": False,
                    "players": get_all_players(game_id),
                    "chat": get_chat(game_id)
                })

        # Main loop
        while True:
            data = await websocket.receive_json()

            # Set player name
            if data.get("action") == "set_name":
                set_player_name(game_id, player_symbol, data["name"])
                for conn in connections[game_id]:
                    await conn["ws"].send_json({
                        "event": "player_name",
                        "players": get_all_players(game_id)
                    })
                continue

            # Chat
            if data.get("action") == "chat":
                logs = add_chat_message(game_id, player_symbol, data["message"])
                for conn in connections[game_id]:
                    await conn["ws"].send_json({"event": "chat", "chat": logs})
                continue

            # Quit
            if data.get("action") == "quit":
                quitter = player_symbol
                msg = f"{get_player_name(game_id, quitter)} quit the game"
                for conn in connections[game_id]:
                    if conn["ws"] != websocket:
                        await conn["ws"].send_json({"event": "quit", "message": msg})
                break

            # Rematch
            if data.get("action") == "rematch":
                game["board"] = [""] * 9
                game["current_player"] = "X"
                game["move_history"] = []
                for conn in connections[game_id]:
                    await conn["ws"].send_json({
                        "game_id": game_id,
                        "board": list(game["board"]),
                        "current_player": "X",
                        "scoreboard": game["scoreboard"],
                        "waiting": len(connections[game_id]) < 2,
                        "your_symbol": conn["role"],
                        "winner": None,  # ✅ clears winner
                        "winning_cells": [],  # ✅ clears highlights
                        "players": get_all_players(game_id),
                        "chat": get_chat(game_id)
                    })
                continue

            # Move
            move_index = data.get("position")
            if not game:
                await websocket.send_json({"error": "Game not found"})
                continue
            if game["current_player"] != player_symbol:
                continue
            board = game["board"]
            if move_index < 0 or move_index > 8 or board[move_index] != "":
                continue

            # Apply move
            board[move_index] = player_symbol
            game["move_history"].append(move_index)

            # Check winner
            winner, winning_cells = check_winner(board)
            if winner:
                update_scoreboard(game, winner)

                # ✅ Safe leaderboard update
                if winner in ["X", "O"]:
                    player_name = get_player_name(game_id, winner)
                    if player_name:
                        update_leaderboard(player_name)

                response = {
                    "game_id": game_id,
                    "board": list(board),
                    "winner": winner,
                    "winning_cells": winning_cells,
                    "scoreboard": game["scoreboard"],
                    "waiting": False,
                    "players": get_all_players(game_id),
                    "chat": get_chat(game_id)
                }
            else:
                game["current_player"] = "O" if player_symbol == "X" else "X"
                response = {
                    "game_id": game_id,
                    "board": list(board),
                    "current_player": game["current_player"],
                    "scoreboard": game["scoreboard"],
                    "waiting": False,
                    "players": get_all_players(game_id),
                    "chat": get_chat(game_id)
                }

            # Broadcast update
            for conn in connections[game_id]:
                await conn["ws"].send_json({**response, "your_symbol": conn["role"]})

            # Bot move if enabled
            if game.get("bot") and game["current_player"] == "O":
                asyncio.create_task(bot_move(game_id))

    except WebSocketDisconnect:
        if game_id in connections:
            connections[game_id] = [c for c in connections[game_id] if c["ws"] != websocket]
            if len(connections[game_id]) == 1:
                remaining = connections[game_id][0]
                try:
                    await remaining["ws"].send_json({
                        "event": "quit",
                        "message": "Opponent disconnected. Waiting for opponent...",
                        "waiting": True
                    })
                except:
                    pass


@router.get("/join-multi-game/{game_id}")
def join_multi_game(game_id: str):
    """Check if a multiplayer game exists and return its state"""
    game = games.get(game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return {
        "game_id": game_id,
        **game,
        "board": list(game["board"]),
        "players": get_all_players(game_id),
        "chat": get_chat(game_id),
        "player_count": len(connections.get(game_id, []))
    }


@router.get("/leaderboard")
def leaderboard():
    """Return the global leaderboard"""
    return get_leaderboard()
