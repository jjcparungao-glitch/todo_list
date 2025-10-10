from flask import Blueprint, jsonify, request
from flask_limiter import Limiter
from utils import validate_email, validate_password, validate_status, hash_password, logger, verify_password,db_transaction
from init_db import get_db
from flask_jwt_extended import (
    create_access_token, create_refresh_token, jwt_required, get_jwt_identity,
    set_access_cookies, set_refresh_cookies, unset_jwt_cookies, get_jwt
)

auth = Blueprint('auth', __name__)

@auth.route('/login', methods=['POST'])
@Limiter.limit("10 per minute")
def login():
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'No input data provided'}), 400
        with db_transaction() as db:
            cursor = db.cursor()

        email = (data.get('email') or '').strip().lower()
        password = data.get('password') or ''
        if not email or not password:
            return jsonify({'success': False, 'message': 'Email and password are required'}), 400

        cursor.execute('SELECT id, password, role, status FROM users WHERE email = ?', (email,))
        user = cursor.fetchone()
        if not user:
            return jsonify({'success': False, 'message': 'Invalid email or password'}), 401

        user_id, hashed_pw, role, status = user
        if status != 'active':
            return jsonify({'success': False, 'message': 'Account is inactive'}), 403

        if not verify_password(password, hashed_pw):
            return jsonify({'success': False, 'message': 'Invalid email or password'}), 401

        # issue tokens: id as string, role in claims
        access_token = create_access_token(identity=str(user_id), additional_claims={'role': role})
        refresh_token = create_refresh_token(identity=str(user_id), additional_claims={'role': role})

        resp = jsonify({'success': True, 'message': 'Login successful'})
        set_access_cookies(resp, access_token)
        set_refresh_cookies(resp, refresh_token)
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, 'login'))
        db.commit()
        return resp, 200
    except Exception as e:
        logger.error(f"Error during login: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

@auth.route('/signup', methods=['POST'])
@Limiter.limit("5 per minute")
def signup():
    try:
        data = request.get_json() or {}

        email = (data.get('email') or '').strip().lower()
        password = data.get('password') or ''
        role = (data.get('role') or 'user').strip().lower()
        full_name = (data.get('full_name') or '').strip()
        status = (data.get('status') or 'active').strip().lower()

        is_valid, error_msg = validate_email(email)
        if not is_valid: return jsonify({'success': False, 'message': error_msg}), 400
        is_valid, error_msg = validate_password(password)
        if not is_valid: return jsonify({'success': False, 'message': error_msg}), 400
        is_valid, error_msg = validate_status(status)
        if not is_valid: return jsonify({'success': False, 'message': error_msg}), 400

        if role not in ('admin', 'user'):
            return jsonify({'success': False, 'message': 'Invalid role'}), 400

        with db_transaction() as db:
            cursor = db.cursor()
            cursor.execute('SELECT id FROM users WHERE email = ?', (email,))
            if cursor.fetchone():
                return jsonify({'success': False, 'message': 'Email already exists'}), 400

        hashed_password = hash_password(password)
        cursor.execute('''
            INSERT INTO users (email, password, role, full_name, status) 
            VALUES (?, ?, ?, ?, ?)
        ''', (email, hashed_password, role, full_name, status))
        user_id = cursor.lastrowid
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, 'signup'))
        db.commit()
        return jsonify({'success': True, 'message': 'User created successfully', 'user_id': user_id}), 201
    except Exception as e:
        logger.error(f"Error during signup: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

@auth.route('/refresh', methods=['POST'])
@jwt_required(refresh=True)
def refresh():
    try:
        ident = str(get_jwt_identity())
        claims = get_jwt()
        role = claims.get('role')
        logger.info(f"Refreshing token for user {ident} with role {role}")
        new_access = create_access_token(identity=ident, additional_claims={'role': role})
        resp = jsonify({'success': True, 'message': 'Token refreshed'})
        set_access_cookies(resp, new_access)

        return resp, 200
    except Exception as e:
        logger.error(f"Token refresh failed: {str(e)}")
        return jsonify({'success': False, 'message': 'Token refresh failed'}), 500

@auth.route('/logout', methods=['POST'])
@jwt_required(verify_type=False)  # accept access or refresh
def logout():
    try:
        j = get_jwt()  # contains jti, type, exp
        with db_transaction() as db:
            cursor = db.cursor()
            cursor.execute(
                "INSERT OR IGNORE INTO token_blocklist (jti, type, expires_at) VALUES (?, ?, ?)",
                (j["jti"], j.get("type", "access"), int(j["exp"]))
        )
        user_id = get_jwt_identity()
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, 'logout'))
        db.commit()
        resp = jsonify({'success': True, 'message': 'Logout successful'})
        unset_jwt_cookies(resp)
        
        return resp, 200
    except Exception as e:
        logger.error(f"Error during logout: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

@auth.route('/me', methods=['GET'])
@jwt_required()
def me():
    j = get_jwt()
    return jsonify({'success': True, 'user': {'id': str(get_jwt_identity()), 'role': j.get('role')}}), 200