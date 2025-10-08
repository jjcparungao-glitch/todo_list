import os, re, logging
from bcrypt import hashpw, gensalt, checkpw
from dotenv import load_dotenv
from functools import wraps
from flask_jwt_extended import verify_jwt_in_request, get_jwt
from flask import jsonify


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