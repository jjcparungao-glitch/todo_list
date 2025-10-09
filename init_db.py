import sqlite3
import os
from flask import g, current_app
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Detect if running on PythonAnywhere
IS_PYTHONANYWHERE = 'PYTHONANYWHERE_DOMAIN' in os.environ

# Default database path with PythonAnywhere detection
if IS_PYTHONANYWHERE:
    # Use an absolute path for PythonAnywhere
    default_path = '/home/jjcparungao/todo_list/instance/todo_list.db'
else:
    default_path = "todo_list.db"

DB_PATH = os.getenv("DATABASE", default_path)

# Make sure the directory exists
def ensure_db_directory():
    db_dir = os.path.dirname(DB_PATH)
    if db_dir and not os.path.exists(db_dir):
        os.makedirs(db_dir, exist_ok=True)

def get_db():
    """Get a database connection, store it in Flask's g object (one per request)."""
    if "db" not in g:
        ensure_db_directory()
        g.db = sqlite3.connect(DB_PATH, timeout=10)
        
        # Don't use WAL mode on PythonAnywhere
        if not IS_PYTHONANYWHERE:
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
    
    # Find the SQL file - handle both development and production paths
    script_dir = os.path.dirname(os.path.abspath(__file__))
    sql_path = os.path.join(script_dir, "db_init.sql")
    
    with open(sql_path, "r") as f:
        db.executescript(f.read())
    db.commit()

def init_app(app):
    """Register database functions with the Flask app."""
    app.teardown_appcontext(close_db)
    
    # Optional: Add CLI command for database initialization
    @app.cli.command('init-db')
    def init_db_command():
        """Clear existing data and create new tables."""
        init_db()
        print("Database initialized successfully!")