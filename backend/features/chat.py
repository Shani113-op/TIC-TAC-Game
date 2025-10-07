# features/chat.py

# Store chat logs per game
# { game_id: [ {"role": "X", "message": "hi"}, {"role": "O", "message": "hello"} ] }
chat_logs = {}


def add_chat_message(game_id: str, role: str, message: str):
    """Add a chat message to the log."""
    if game_id not in chat_logs:
        chat_logs[game_id] = []
    chat_logs[game_id].append({"role": role, "message": message})
    return chat_logs[game_id]


def get_chat(game_id: str):
    """Return full chat log for the game."""
    return chat_logs.get(game_id, [])
