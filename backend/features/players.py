# features/players.py

# Store player names per game
# { game_id: { "X": "Alice", "O": "Bob" } }
player_names = {}


def set_player_name(game_id: str, role: str, name: str):
    """Assign a name to a player in a specific game."""
    if game_id not in player_names:
        player_names[game_id] = {}
    player_names[game_id][role] = name


def get_player_name(game_id: str, role: str) -> str:
    """Get player name or default to their role (X / O)."""
    return player_names.get(game_id, {}).get(role, role)


def get_all_players(game_id: str) -> dict:
    """Return dictionary of all player names for the game."""
    return player_names.get(game_id, {})
