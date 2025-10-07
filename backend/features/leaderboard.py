# features/leaderboard.py

# Store wins per player globally
# { "Alice": 5, "Bob": 2 }
leaderboard = {}


def update_leaderboard(player_name: str):
    """Increase win count for a player."""
    if not player_name:
        return
    leaderboard[player_name] = leaderboard.get(player_name, 0) + 1


def get_leaderboard(top_n: int = 10) -> list:
    """Return top N players sorted by wins."""
    return sorted(
        leaderboard.items(),
        key=lambda x: x[1],
        reverse=True
    )[:top_n]
