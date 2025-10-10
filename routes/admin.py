from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from flask_limiter import Limiter
from utils import (sanitize_full_name, validate_email, validate_password, validate_status, hash_password, logger, admin_required, db_transaction)
import sqlite3
from init_db import get_db

admin = Blueprint('admin', __name__)

def current_user():
    try:
        # Will verify if a token is present; will not require one
        verify_jwt_in_request(optional=True)
        return str(get_jwt_identity()), get_jwt()
    except Exception:
        # Expired/invalid/missing token -> treat as anonymous
        return None, {}
# GET all users
@admin.route('/users', methods=['GET'])
@admin_required
def get_users():
    try:
        db = get_db()
        cursor = db.cursor()
        cursor.execute('''
            SELECT id, email, role, full_name, status, created_at, updated_at 
            FROM users 
            ORDER BY created_at ASC
        ''')
        users = []
        for row in cursor.fetchall():
            users.append({
                'id': row['id'],
                'email': row['email'],
                'role': row['role'],
                'full_name': row['full_name'],
                'status': row['status'],
                'created_at': row['created_at'],
                'updated_at': row['updated_at']
            })
        
        logger.info(f"Fetched {len(users)} users from database")
        return jsonify({
            'success': True,
            'data': users,
            'count': len(users),
            'message': 'Users retrieved successfully'
        }), 200
    except Exception as e:
        logger.error(f"Error fetching users: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Error fetching users'
        }), 500


# CREATE new user
@admin.route('/users/create', methods=['POST'])
@Limiter.limit("10 per minute")
@admin_required
def create_user():
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'No input data provided'}), 400

        email = data.get('email', '').strip()
        password = data.get('password', '')
        role = data.get('role', '').strip().lower()
        full_name = sanitize_full_name(data.get('full_name', '').strip())
        status = data.get('status', 'active').strip().lower()

        # validations
        is_valid_email, error_msg = validate_email(email)
        if not is_valid_email:
            return jsonify({'success': False, 'message': error_msg}), 400

        is_valid_password, error_msg = validate_password(password)
        if not is_valid_password:
            return jsonify({'success': False, 'message': error_msg}), 400
        if role not in ['admin', 'user']:
            return jsonify({'success': False, 'message': 'Invalid role'}), 400
        is_valid_status, error_msg = validate_status(status)
        if not is_valid_status:
            return jsonify({'success': False, 'message': error_msg}), 400

        hashed_password = hash_password(password)
        with db_transaction() as db:
            cursor = db.cursor()
        admin_id = get_jwt_identity()
        # check if email exists
        cursor.execute('SELECT id FROM users WHERE email = ?', (email,))
        if cursor.fetchone():
            return jsonify({'success': False, 'message': 'Email already exists'}), 400

        # insert new user
        cursor.execute('''
            INSERT INTO users (email, password, role, full_name, status) 
            VALUES (?, ?, ?, ?, ?)
        ''', (email, hashed_password, role, full_name, status))
        user_id = cursor.lastrowid
        # Log user creation
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (admin_id, f'admin created user {user_id}'))
        db.commit()

        # fetch created user
        cursor.execute('''
            SELECT id, email, role, full_name, status, created_at, updated_at 
            FROM users WHERE id = ?
        ''', (user_id,))
        row = cursor.fetchone()
        user = dict(row) if row else {}

        logger.info(f"Created new user with ID {user_id}")
        return jsonify({
            'success': True,
            'data': user,
            'message': 'User created successfully'
        }), 201

    except sqlite3.IntegrityError as e:
        logger.error(f"Integrity error creating user: {str(e)}")
        return jsonify({'success': False, 'message': 'Database integrity error'}), 400
    except Exception as e:
        logger.error(f"Error creating user: {str(e)}")
        return jsonify({'success': False, 'message': 'Error creating user'}), 500


# UPDATE user
@admin.route('/users/update/<int:user_id>', methods=['PUT'])
@Limiter.limit("10 per minute")
@admin_required
def update_user(user_id):
    try:
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'message': 'No input data provided'}), 400
        with db_transaction() as db:    
            cursor = db.cursor()
            cursor.execute('SELECT id FROM users WHERE id = ?', (user_id,))
            if not cursor.fetchone():
                return jsonify({'success': False, 'message': 'User not found'}), 404

        update_fields, params = [], []

        # email
        if 'email' in data:
            email = data['email'].strip()
            is_valid_email, error_msg = validate_email(email)
            if not is_valid_email:
                return jsonify({'success': False, 'message': error_msg}), 400
            cursor.execute('SELECT id FROM users WHERE email = ? AND id != ?', (email, user_id))
            if cursor.fetchone():
                return jsonify({'success': False, 'message': 'Email already exists for another user'}), 400
            update_fields.append('email = ?')
            params.append(email)

        # password
        if 'password' in data:
            password = data['password']
            is_valid_password, error_msg = validate_password(password)
            if not is_valid_password:
                return jsonify({'success': False, 'message': error_msg}), 400
            hashed_password = hash_password(password)
            update_fields.append('password = ?')
            params.append(hashed_password)

        # role
        if 'role' in data:
            role = data['role'].strip().lower()
            if role not in ['admin', 'user']:
                return jsonify({'success': False, 'message': 'Invalid role'}), 400
            update_fields.append('role = ?')
            params.append(role)

        # full_name
        if 'full_name' in data:
            full_name = data['full_name'].strip()
            update_fields.append('full_name = ?')
            params.append(full_name)

        # status
        if 'status' in data:
            status = data['status'].strip().lower()
            is_valid_status, error_msg = validate_status(status)
            if not is_valid_status:
                return jsonify({'success': False, 'message': error_msg}), 400
            update_fields.append('status = ?')
            params.append(status)

        if not update_fields:
            return jsonify({'success': False, 'message': 'No valid fields provided for update'}), 400

        update_fields.append('updated_at = CURRENT_TIMESTAMP')
        query = f"UPDATE users SET {', '.join(update_fields)} WHERE id = ?"
        params.append(user_id)
        cursor.execute(query, params)
        # Log user update
        admin_id = get_jwt_identity()
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (admin_id, f'admin updated user {user_id}'))
        db.commit()

        # fetch updated user
        cursor.execute('''
            SELECT id, email, role, full_name, status, created_at, updated_at 
            FROM users WHERE id = ?
        ''', (user_id,))
        row = cursor.fetchone()
        user = dict(row) if row else {}

        logger.info(f"Updated user with ID {user_id}")
        return jsonify({'success': True, 'data': user, 'message': 'User updated successfully'}), 200

    except sqlite3.IntegrityError as e:
        logger.error(f"Integrity error updating user: {str(e)}")
        return jsonify({'success': False, 'message': 'Database integrity error'}), 400
    except Exception as e:
        logger.error(f"Error updating user: {str(e)}")
        return jsonify({'success': False, 'message': 'Error updating user'}), 500


# DELETE user
@admin.route('/users/delete/<int:user_id>', methods=['DELETE'])

@admin_required
def delete_user(user_id):
    try:
        with db_transaction() as db:
            cursor = db.cursor()

        # check if user exists
        cursor.execute('SELECT id, email FROM users WHERE id = ?', (user_id,))
        row = cursor.fetchone()
        if not row:
            return jsonify({'success': False, 'message': 'User not found'}), 404

        email = row['email']

        # delete user
        cursor.execute('DELETE FROM users WHERE id = ?', (user_id,))
        # Log user deletion
        admin_id = get_jwt_identity()
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (admin_id, f'admin deleted user {user_id}'))
        db.commit()

        logger.info(f"Deleted user with ID {user_id} and email {email}")
        return jsonify({
            'success': True,
            'data': {'id': user_id, 'email': email},
            'message': f'User with email {email} deleted successfully'
        }), 200

    except Exception as e:
        logger.error(f"Error deleting user: {str(e)}")
        return jsonify({'success': False, 'message': 'Error deleting user'}), 500

#update status only
@admin.route('/users/status/<int:user_id>', methods=['PATCH'])
@Limiter.limit("10 per minute")
@admin_required
def update_user_status(user_id):
    try:
        with db_transaction() as db:
            cursor = db.cursor()

        # check if user exists
        cursor.execute('SELECT id FROM users WHERE id = ?', (user_id,))
        if not cursor.fetchone():
            return jsonify({'success': False, 'message': 'User not found'}), 404

        data = request.get_json()
        status = data.get('status')
        if status not in ['active', 'inactive']:
            return jsonify({'success': False, 'message': 'Invalid status'}), 400

        # update user status
        cursor.execute('UPDATE users SET status = ? WHERE id = ?', (status, user_id))
        # Log status update
        admin_id = get_jwt_identity()
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (admin_id, f'admin updated status for user {user_id} to {status}'))
        db.commit()

        logger.info(f"Updated status for user with ID {user_id} to {status}")
        #fetch updated user
        cursor.execute('''
            SELECT id, email, role, full_name, status, created_at, updated_at 
            FROM users WHERE id = ?
        ''', (user_id,))
        row = cursor.fetchone()
        user = dict(row) if row else {}

        logger.info(f"Updated status for user with ID {user_id} to {status}")
        return jsonify({'success': True, 
                        'data': user, 
                        'message': 'User status updated successfully'
                        }), 200

    except Exception as e:
        logger.error(f"Error updating user status: {str(e)}")
        return jsonify({'success': False, 'message': 'Error updating user status'}), 500
    

