# import sqlite3
# import os
# from dotenv import load_dotenv

# load_dotenv()
# DB_PATH = os.getenv("DATABASE", "scheduler.db")

# def get_db():
#     conn = sqlite3.connect(DB_PATH)
#     conn.row_factory = sqlite3.Row
#     return conn

# def init_db():
#     db = get_db()
#     with open("db_init.sql", "r") as f:
#         db.executescript(f.read())
#     db.commit()

import sqlite3
import os
from flask import g
from dotenv import load_dotenv

load_dotenv()
DB_PATH = os.getenv("DATABASE", "todo_list.db")


def get_db():
    """Get a database connection, store it in Flask's g object (one per request)."""
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH, timeout=10)
        g.db.execute("PRAGMA journal_mode=WAL;")
        g.db.row_factory = sqlite3.Row
        
    return g.db


def close_db(e=None):
    """Close the database connection at the end of request if it exists."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Initialize the database using schema from db_init.sql."""
    db = get_db()
    # db.execute("PRAGMA journal_mode=WAL;")
    with open("db_init.sql", "r") as f:
        db.executescript(f.read())
    db.commit()
