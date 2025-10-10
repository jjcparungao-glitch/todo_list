from contextlib import contextmanager
import os, re, logging
import sqlite3
from time import sleep, sleep, time
from bcrypt import hashpw, gensalt, checkpw
from dotenv import load_dotenv
from functools import wraps
from flask_jwt_extended import verify_jwt_in_request, get_jwt
from flask import jsonify

from init_db import close_db, get_db


load_dotenv()
SECRET = os.getenv("JWT_SECRET", "devsecret")
EXP_MINUTES = int(os.getenv("JWT_EXP_MINUTES", 15))
REFRESH_DAYS = int(os.getenv("REFRESH_EXP_DAYS", 1))

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def validate_email(email: str):
    if not email or not isinstance(email, str):
        return False, "Email is required"
    email = email.strip().lower()
    email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    if re.match(email_regex, email):
        return True, None
    return False, "Invalid email"

def validate_password(password: str):
    if not isinstance(password, str) or len(password) < 8:
        return False, "Password must be at least 8 characters"
    if not re.search(r'[A-Z]', password): return False, "Password needs an uppercase letter"
    if not re.search(r'[a-z]', password): return False, "Password needs a lowercase letter"
    if not re.search(r'[0-9]', password): return False, "Password needs a digit"
    if not re.search(r'[!@#$%^&*(),.?":{}|<>]', password): return False, "Password needs a special character"
    return True, None

def validate_status(status: str):
    if not status or not isinstance(status, str):
        return False, "Status is required"
    status = status.lower().strip()
    if status not in ['active', 'inactive']:
        return False, "Invalid status"
    return True, None

def hash_password(password: str) -> str:
    return hashpw(password.encode('utf-8'), gensalt()).decode('utf-8')

def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return checkpw(password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception as e:
        logger.error(f"Error verifying password: {e}")
        return False
    
def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            verify_jwt_in_request()
            claims = get_jwt()
            if claims.get("role") != "admin":
                return jsonify({
                    "success": False,
                    "message": "Admins only. Access denied."
                }), 403
        except Exception as e:
            return jsonify({
                "success": False,
                "message": f"Unauthorized: {str(e)}"
            }), 401

        return fn(*args, **kwargs)
    return wrapper    


@contextmanager
def db_transaction(max_retries: int = 5):
    """
    Context manager for safe database transactions with retries.
    
    Args:
        max_retries: Maximum number of retry attempts for locked database
        
    Yields:
        sqlite3.Connection: Database connection
        
    Raises:
        sqlite3.OperationalError: After all retries exhausted
        Exception: Other database errors
    """
    last_exception = None
    db = None
    
    for attempt in range(max_retries + 1):
        try:
            db = get_db()
            yield db
            db.commit()
            return  # Success - exit the function
            
        except sqlite3.OperationalError as e:
            last_exception = e
            if "database is locked" in str(e).lower() and attempt < max_retries:
                logger.warning(
                    f"Database locked, retry {attempt + 1}/{max_retries}"
                )
                sleep(0.5 * (2 ** attempt))  # Exponential backoff
                # Close the failed connection
                if db:
                    try:
                        db.rollback()
                        close_db()
                    except Exception as rollback_error:
                        logger.debug(f"Rollback error: {rollback_error}")
                continue
            else:
                # Re-raise for non-locking errors or after max retries
                if db:
                    db.rollback()
                raise
                
        except Exception as e:
            # For other exceptions, rollback and re-raise
            if db:
                db.rollback()
            logger.error(f"Database transaction error: {e}")
            raise
    
    # If we exhaust all retries, raise the last exception
    if db:
        db.rollback()
    raise last_exception or sqlite3.OperationalError("Database transaction failed after retries")