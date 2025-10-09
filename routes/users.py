from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, timezone
from utils import logger
from init_db import get_db

users = Blueprint('users', __name__)

#Helper task fetch
def fetch_task(cursor, task_id, user_id):
    cursor.execute("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (task_id, user_id))
    row = cursor.fetchone()
    if not row:
        return None
    columns = [desc[0] for desc in cursor.description]
    return dict(zip(columns, row))




#  Helper to fetch current active task
def get_active_task(cursor, user_id):
    cursor.execute("""
        SELECT * FROM tasks 
        WHERE user_id = ? AND status IN ('in-progress', 'paused')
        ORDER BY id DESC LIMIT 1
    """, (user_id,))
    return cursor.fetchone()

@users.route('/create', methods=['POST'])
@jwt_required()
def create_task():
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        data = request.get_json()
        print(data)

        title = data.get('title')
        description = data.get('description', '')
        allocated_time = data.get('allocated_time')  # in minutes

        if not title or not allocated_time:
            return jsonify({'success': False, 'message': 'Title and duration are required'}), 400

        remaining_time = allocated_time * 60  # convert to seconds
        cursor.execute("""
            INSERT INTO tasks (user_id, title, description, allocated_time, remaining_time, status)
            VALUES (?, ?, ?, ?, ?, 'pending')
        """, (user_id, title, description, allocated_time, remaining_time))
        task_id = cursor.lastrowid
        
        db.commit()

        task = {
            'id': task_id,
            'title': title,
            'description': description,
            'allocated_time': allocated_time,
            'remaining_time': remaining_time,
            'status': 'pending'
        }
        cursor.execute('INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, f'created task {task_id}'))
        db.commit()

        return jsonify({'success': True, 'message': 'Task created', 'task': task}), 201

    except Exception as e:
        logger.error(f"Error creating task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500
#  Start task (from pending state)
@users.route('/start/<int:task_id>', methods=['PUT'])
@jwt_required()
def start_existing_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        now = datetime.now(timezone.utc).isoformat()

        # Verify task ownership
        cursor.execute("SELECT * FROM tasks WHERE id = ? AND user_id = ?", (task_id, user_id))
        row = cursor.fetchone()
        if not row:
            return jsonify({'success': False, 'message': 'Task not found'}), 404

        # Update task status
        cursor.execute("""
            UPDATE tasks
            SET status = 'in-progress', start_time = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
        """, (now, now, task_id, user_id))

        # Create a session record
        cursor.execute("""
            INSERT INTO task_sessions (task_id, user_id, start_time)
            VALUES (?, ?, ?)
        """, (task_id, user_id, now))

        # Log activity
        cursor.execute("INSERT INTO activity_logs (user_id, action) VALUES (?, ?)", (user_id, f'started task {task_id}'))
        db.commit()

        task = fetch_task(cursor, task_id, user_id)
        return jsonify({'success': True, 'message': 'Task started', 'task': task}), 200

    except Exception as e:
        logger.error(f"Error starting task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500


#  Pause task
@users.route('/pause/<int:task_id>', methods=['PUT'])
@jwt_required()
def pause_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        data = request.get_json()
        now = datetime.now(timezone.utc).isoformat()

        remaining_time = data.get('remaining_time')
        if remaining_time is None or not isinstance(remaining_time, (int, float)):
            return jsonify({'success': False, 'message': 'remaining_time is required and must be a number'}), 400

        # Update task
        cursor.execute("""
            UPDATE tasks 
            SET remaining_time = ?, status = 'paused', updated_at = ? 
            WHERE id = ? AND user_id = ?
        """, (remaining_time, now, task_id, user_id))

        # End current session (if exists)
        cursor.execute("""
            SELECT id, start_time FROM task_sessions
            WHERE task_id = ? AND user_id = ? AND end_time IS NULL
            ORDER BY start_time DESC LIMIT 1
        """, (task_id, user_id))
        session = cursor.fetchone()
        if session:
            start_time = datetime.fromisoformat(session['start_time'].replace('Z', '+00:00'))
            duration_minutes = round((datetime.now(timezone.utc) - start_time).total_seconds() / 60, 2)
            cursor.execute("""
                UPDATE task_sessions
                SET end_time = ?, duration_minutes = ?
                WHERE id = ?
            """, (now, duration_minutes, session['id']))

        cursor.execute("INSERT INTO activity_logs (user_id, action) VALUES (?, ?)", (user_id, f'paused task {task_id}'))
        db.commit()

        task = fetch_task(cursor, task_id, user_id)
        return jsonify({'success': True, 'message': 'Task paused successfully', 'task': task}), 200

    except Exception as e:
        logger.error(f"Error pausing task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500


#  Resume task
@users.route('/resume/<int:task_id>', methods=['PUT'])
@jwt_required()
def resume_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        now = datetime.now(timezone.utc).isoformat()

        # Update task
        cursor.execute("""
            UPDATE tasks 
            SET status = 'in-progress', updated_at = ?, start_time = ?
            WHERE id = ? AND user_id = ?
        """, (now, now, task_id, user_id))

        # Start a new session
        cursor.execute("""
            INSERT INTO task_sessions (task_id, user_id, start_time)
            VALUES (?, ?, ?)
        """, (task_id, user_id, now))

        cursor.execute("INSERT INTO activity_logs (user_id, action) VALUES (?, ?)", (user_id, f'resumed task {task_id}'))
        db.commit()

        task = fetch_task(cursor, task_id, user_id)
        return jsonify({'success': True, 'message': 'Task resumed successfully', 'task': task}), 200

    except Exception as e:
        logger.error(f"Error resuming task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

#  Stop/complete task
@users.route('/stop/<int:task_id>', methods=['PUT'])
@jwt_required()
def stop_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        data = request.get_json()
        now = datetime.now(timezone.utc).isoformat()

        remaining_time = data.get('remaining_time', 0)

        # Update task
        cursor.execute("""
            UPDATE tasks 
            SET remaining_time = ?, status = 'completed', end_time = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
        """, (remaining_time, now, now, task_id, user_id))

        # Close the current session (if any)
        cursor.execute("""
            SELECT id, start_time FROM task_sessions
            WHERE task_id = ? AND user_id = ? AND end_time IS NULL
            ORDER BY start_time DESC LIMIT 1
        """, (task_id, user_id))
        session = cursor.fetchone()
        if session:
            start_time = datetime.fromisoformat(session['start_time'].replace('Z', '+00:00'))
            duration_minutes = round((datetime.now(timezone.utc) - start_time).total_seconds() / 60, 2)
            cursor.execute("""
                UPDATE task_sessions
                SET end_time = ?, duration_minutes = ?
                WHERE id = ?
            """, (now, duration_minutes, session['id']))

        cursor.execute("INSERT INTO activity_logs (user_id, action) VALUES (?, ?)", (user_id, f'completed task {task_id}'))
        db.commit()

        task = fetch_task(cursor, task_id, user_id)
        return jsonify({'success': True, 'message': 'Task completed successfully', 'task': task}), 200

    except Exception as e:
        logger.error(f"Error stopping task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500


#  Get user’s active task (for auto-resume)
@users.route('/active', methods=['GET'])
@jwt_required()
def get_user_active_task():
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        
        # Get active task
        cursor.execute("""
            SELECT * FROM tasks 
            WHERE user_id = ? AND status IN ('in-progress', 'paused')
            ORDER BY updated_at DESC LIMIT 1
        """, (user_id,))
        
        task = cursor.fetchone()
        
        if not task:
            return jsonify({
                'success': False, 
                'message': 'No active task found',
                'task': None
            }), 200  # Note: 200 OK, not finding an active task is not an error
            
        # Convert to dictionary
        columns = [desc[0] for desc in cursor.description]
        task_dict = dict(zip(columns, task))
        
        return jsonify({
            'success': True,
            'task': task_dict
        }), 200
        
    except Exception as e:
        logger.error(f"Error getting active task: {str(e)}")
        return jsonify({
            'success': False, 
            'message': 'Error retrieving active task',
            'task': None
        }), 500
        
@users.route('/tasks', methods=['GET'])
@jwt_required()
def get_user_tasks():
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()

        # Fetch all tasks for the user, newest first
        cursor.execute("""
            SELECT * FROM tasks
            WHERE user_id = ?
            ORDER BY id DESC
        """, (user_id,))
        
        rows = cursor.fetchall()
        
        # Convert rows to dicts
        columns = [desc[0] for desc in cursor.description]
        tasks = [dict(zip(columns, row)) for row in rows]

        return jsonify({'success': True, 'tasks': tasks}), 200

    except Exception as e:
        logger.error(f"Error fetching task history: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500
    
#task management endpoints (delete, edit)
@users.route('/delete/<int:task_id>', methods=['DELETE'])
@jwt_required()
def delete_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()

        cursor.execute("DELETE FROM tasks WHERE id = ? AND user_id = ?", (task_id, user_id))
        if cursor.rowcount == 0:
            return jsonify({'success': False, 'message': 'Task not found'}), 404
        cursor.execute(f'INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, f'deleted task {task_id}'))
        db.commit()
        return jsonify({'success': True, 'message': 'Task deleted successfully'}), 200
    except Exception as e:
        logger.error(f"Error deleting task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500
    
@users.route('/edit/<int:task_id>', methods=['PUT'])
@jwt_required()
def edit_task(task_id):
    try:
        db = get_db()
        cursor = db.cursor()
        user_id = get_jwt_identity()
        data = request.get_json()

        title = data.get('title')
        description = data.get('description')
        allocated_time = data.get('allocated_time')  # in minutes

        if not title or not allocated_time:
            return jsonify({'success': False, 'message': 'Title and duration are required'}), 400

        remaining_time = allocated_time * 60  # convert to seconds
        now = datetime.now(timezone.utc).isoformat()
        cursor.execute("""
            UPDATE tasks 
            SET title = ?, description = ?, allocated_time = ?, remaining_time = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
        """, (title, description, allocated_time, remaining_time, now, task_id, user_id))
        if cursor.rowcount == 0:
            return jsonify({'success': False, 'message': 'Task not found'}), 404
        cursor.execute(f'INSERT INTO activity_logs (user_id, action) VALUES (?, ?)', (user_id, f'edited task {task_id}'))
        db.commit()

        # Return updated task
        task = fetch_task(cursor, task_id, user_id)
  
        return jsonify({'success': True, 'message': 'Task updated successfully', 'task': task}), 200
    except Exception as e:
        logger.error(f"Error editing task: {str(e)}")
        return jsonify({'success': False, 'message': 'Internal server error'}), 500