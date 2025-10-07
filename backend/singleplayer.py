# backend/singleplayer.py
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import random, uuid, asyncio

router = APIRouter()

# =============================
# MODELS
# =============================
class Move(BaseModel):
    position: int
    game_id: str

class ResetRequest(BaseModel):
    mode: str = "pvp"       # "pvp" or "ai"
    ai_level: str = "easy"  # "easy", "medium", "hard"

# =============================
# STORAGE
# =============================
games = {}  # {game_id: {board, current_player, scoreboard, move_history, mode}}

# =============================
# ROUTES
# =============================
@router.post("/new-game")
def new_game(req: ResetRequest):
    game_id = str(uuid.uuid4())
    games[game_id] = {
        "board": [""] * 9,
        "current_player": "X",
        "scoreboard": {"X": 0, "O": 0, "Draw": 0},
        "move_history": [],
        "mode": req.ai_level if req.mode == "ai" else "pvp",
    }
    return {"game_id": game_id, **games[game_id]}


@router.get("/board/{game_id}")
def get_board(game_id: str):
    game = games.get(game_id)
    if not game:
        raise HTTPException(404, "Game not found")
    return {"game_id": game_id, **game}


@router.post("/move")
async def make_move(move: Move):
    game = games.get(move.game_id)
    if not game:
        raise HTTPException(404, "Game not found")

    board, current_player, mode = game["board"], game["current_player"], game["mode"]

    # --- AI auto-move (frontend sends position = -1) ---
    if move.position == -1:
        if current_player == "O" and mode in ["easy", "medium", "hard"]:
            return await ai_turn(game)
        else:
            raise HTTPException(400, "Invalid AI move request")

    # --- Player move ---
    if move.position < 0 or move.position > 8 or board[move.position] != "":
        raise HTTPException(400, "Invalid move")

    board[move.position] = current_player
    game["move_history"].append(move.position)

    # Check winner
    winner, winning_cells = check_winner(board)
    if winner:
        update_scoreboard(game, winner)
        return {
            "board": board,
            "winner": winner,
            "winning_cells": winning_cells,
            "scoreboard": game["scoreboard"],
        }

    # Switch turn
    game["current_player"] = "O" if current_player == "X" else "X"

    return {
        "board": board,
        "current_player": game["current_player"],
        "scoreboard": game["scoreboard"],
    }


@router.post("/undo/{game_id}")
def undo_move(game_id: str):
    game = games.get(game_id)
    if not game:
        raise HTTPException(404, "Game not found")

    if not game["move_history"]:
        return {"message": "No moves to undo", **game}

    # Undo one move
    last_move = game["move_history"].pop()
    game["board"][last_move] = ""
    game["current_player"] = "O" if game["current_player"] == "X" else "X"

    # If AI mode, undo AI + player move
    if game["mode"] != "pvp" and game["move_history"]:
        last_move = game["move_history"].pop()
        game["board"][last_move] = ""
        game["current_player"] = "O" if game["current_player"] == "X" else "X"

    return {"message": "Move(s) undone", **game}


@router.post("/reset/{game_id}")
def reset_game(game_id: str, req: ResetRequest):
    game = games.get(game_id)
    if not game:
        raise HTTPException(404, "Game not found")

    game["board"] = [""] * 9
    game["current_player"] = "X"
    game["move_history"] = []
    game["mode"] = req.ai_level if req.mode == "ai" else "pvp"

    return {"message": "New game started", **game}


@router.post("/reset-scoreboard/{game_id}")
def reset_scoreboard(game_id: str):
    game = games.get(game_id)
    if not game:
        raise HTTPException(404, "Game not found")

    game["scoreboard"] = {"X": 0, "O": 0, "Draw": 0}
    return {"message": "Scoreboard reset", **game}

# =============================
# HELPERS
# =============================
def check_winner(board_state):
    wins = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],  # rows
        [0, 3, 6], [1, 4, 7], [2, 5, 8],  # cols
        [0, 4, 8], [2, 4, 6],             # diagonals
    ]
    for a, b, c in wins:
        if board_state[a] != "" and board_state[a] == board_state[b] == board_state[c]:
            return board_state[a], [a, b, c]
    if "" not in board_state:
        return "Draw", []
    return None, []


def update_scoreboard(game, winner):
    if winner in ["X", "O"]:
        game["scoreboard"][winner] += 1
    elif winner == "Draw":
        game["scoreboard"]["Draw"] += 1


async def ai_turn(game):
    if game["current_player"] != "O":
        return {"error": "Not AI's turn"}

    await asyncio.sleep(1)  # Simulate thinking

    board = game["board"]
    available = [i for i, v in enumerate(board) if v == ""]

    if game["mode"] == "easy":
        position = random.choice(available)
    elif game["mode"] == "medium":
        position = ai_medium(board)
    else:
        position = ai_hard(board)

    if position is not None:
        board[position] = "O"
        game["move_history"].append(position)
        winner, winning_cells = check_winner(board)
        if winner:
            update_scoreboard(game, winner)
            return {"board": board, "winner": winner, "winning_cells": winning_cells, "scoreboard": game["scoreboard"]}
        game["current_player"] = "X"

    return {"board": board, "current_player": game["current_player"], "scoreboard": game["scoreboard"]}


def ai_medium(board):
    available = [i for i, v in enumerate(board) if v == ""]

    # 1. Try to win
    for i in available:
        board[i] = "O"
        winner, _ = check_winner(board)
        board[i] = ""
        if winner == "O":
            return i

    # 2. Block opponent
    for i in available:
        board[i] = "X"
        winner, _ = check_winner(board)
        board[i] = ""
        if winner == "X":
            return i

    return random.choice(available) if available else None


def ai_hard(board):
    best_score = -float("inf")
    best_move = None

    for i in range(9):
        if board[i] == "":
            board[i] = "O"
            score = minimax(board, 0, False)
            board[i] = ""
            if score > best_score:
                best_score = score
                best_move = i
    return best_move


def minimax(board_state, depth, is_maximizing):
    winner, _ = check_winner(board_state)
    if winner == "O":
        return 10 - depth
    elif winner == "X":
        return depth - 10
    elif winner == "Draw":
        return 0

    if is_maximizing:
        best_score = -float("inf")
        for i in range(9):
            if board_state[i] == "":
                board_state[i] = "O"
                score = minimax(board_state, depth + 1, False)
                board_state[i] = ""
                best_score = max(score, best_score)
        return best_score
    else:
        best_score = float("inf")
        for i in range(9):
            if board_state[i] == "":
                board_state[i] = "X"
                score = minimax(board_state, depth + 1, True)
                board_state[i] = ""
                best_score = min(score, best_score)
        return best_score
