from flask import Blueprint, jsonify,request
from flask_jwt_extended import jwt_required, get_jwt_identity
from utils import admin_required, calculate_completion_time_hours, calculate_completion_time_minutes, logger
from init_db import get_db

reports = Blueprint('reports', __name__)

@reports.route('/totals', methods=['GET'])
@jwt_required()
@admin_required
def get_totals():
    try:
        db = get_db()
        cursor = db.cursor()
        
        cursor.execute("""
            SELECT 
                (SELECT COUNT(*) FROM users) AS total_users,
                (SELECT COUNT(*) FROM users WHERE status='active') AS active_users,
                (SELECT COUNT(*) FROM users WHERE role ='admin') AS admin_users,
                (SELECT COUNT(*) FROM users WHERE role ='user') AS regular_users,
                (SELECT COUNT(*) FROM tasks) AS total_tasks,
                (SELECT COUNT(*) FROM tasks WHERE status='completed') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks WHERE status='pending') AS pending_tasks,
                (SELECT COUNT(*) FROM tasks WHERE status='in-progress') AS ongoing_tasks,
                (SELECT COUNT(*) FROM activity_logs) AS total_logs
        """)
        
        result = cursor.fetchone()
        
        return jsonify({
            'success': True,
            'total_users': result['total_users'],
            'active_users': result['active_users'],
            'admin_users': result['admin_users'],
            'regular_users': result['regular_users'],
            'total_tasks': result['total_tasks'],
            'completed_tasks': result['completed_tasks'],
            'pending_tasks': result['pending_tasks'],
            'ongoing_tasks': result['ongoing_tasks'],
            'total_logs': result['total_logs']
        }), 200
    except Exception as e:
        logger.error(f"Error fetching totals: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch totals'}), 500

@reports.route('/task-summary', methods=['GET'])
@jwt_required()
@admin_required
def get_task_summary():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = '''SELECT t.status, COUNT(*) AS total 
                   FROM tasks t
                   JOIN users u ON t.user_id = u.id
                   WHERE u.role = 'user' '''
        
        params = []
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " GROUP BY t.status"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        labels = []
        data = []
        
        for row in results:
            labels.append(row['status'])
            data.append(row['total'])
            
        return jsonify({
            'success': True,
            'labels': labels,
            'data': data
        }), 200
    except Exception as e:
        logger.error(f"Error fetching task summary: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch task summary'}), 500

@reports.route('/daily-tasks', methods=['GET'])
@jwt_required()
@admin_required
def get_daily_tasks():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT DATE(created_at) AS date, COUNT(*) AS total 
            FROM tasks 
            WHERE 1=1
        """
        
        params = []
        
        if start_date:
            query += " AND created_at >= ?"
            params.append(start_date)
            
        if end_date:
            query += " AND created_at <= ?"
            params.append(end_date)
            
        query += " GROUP BY DATE(created_at) ORDER BY date ASC LIMIT 7"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        labels = []
        data = []
        
        for row in results:
            labels.append(row['date'])
            data.append(row['total'])
            
        return jsonify({
            'success': True,
            'labels': labels,
            'data': data
        }), 200
    except Exception as e:
        logger.error(f"Error fetching daily tasks: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch daily tasks'}), 500

@reports.route('/most-active-users', methods=['GET'])
@jwt_required()
@admin_required
def get_most_active_users():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT 
                u.full_name, COUNT(al.id) AS total_actions
            FROM activity_logs al
            JOIN users u ON u.id = al.user_id
            WHERE 1=1 AND u.role = 'user'
        """
        
        params = []
        
        if start_date:
            query += " AND al.timestamp >= ?"
            params.append(start_date)
            
        if end_date:
            query += " AND al.timestamp <= ?"
            params.append(end_date)
            
        query += " GROUP BY u.id ORDER BY total_actions DESC LIMIT 5"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        labels = []
        data = []
        
        for row in results:
            labels.append(row['full_name'])
            data.append(row['total_actions'])
            
        return jsonify({
            'success': True,
            'labels': labels,
            'data': data
        }), 200
    except Exception as e:
        logger.error(f"Error fetching most active users: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch most active users'}), 500

@reports.route('/recent-activity', methods=['GET'])
@jwt_required()
@admin_required
def get_recent_activity():
    try:
       
        db = get_db()
        cursor = db.cursor()
        
        cursor.execute("""
            SELECT 
                u.full_name AS user,
                al.action,
                al.timestamp
            FROM activity_logs al
            LEFT JOIN users u ON al.user_id = u.id
            ORDER BY al.timestamp DESC
            LIMIT 5
        """)
        results = cursor.fetchall()
        
        activity_logs = []
        for row in results:
            activity_logs.append({
                'user': row['user'] or 'System',
                'action': row['action'],
                'timestamp': row['timestamp']
            })
            
        return jsonify({
            'success': True,
            'logs': activity_logs
        }), 200
    except Exception as e:
        logger.error(f"Error fetching recent activity: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch recent activity'}), 500

@reports.route('/user-growth', methods=['GET'])
@jwt_required()
@admin_required
def get_user_growth():
    try:
        period = request.args.get('period', 'monthly')
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        if period == 'weekly':
            query = """
                SELECT 
                    strftime('%Y-%W', created_at) AS time_period,
                    COUNT(*) AS new_users
                FROM users
                WHERE 1=1
            """
        else:  # Default to monthly
            query = """
                SELECT 
                    strftime('%Y-%m', created_at) AS time_period,
                    COUNT(*) AS new_users
                FROM users
                WHERE 1=1
            """
        
        params = []
        
        if start_date:
            query += " AND created_at >= ?"
            params.append(start_date)
            
        if end_date:
            query += " AND created_at <= ?"
            params.append(end_date)
            
        if period == 'weekly':
            query += " GROUP BY time_period ORDER BY time_period ASC LIMIT 12"
        else:
            query += " GROUP BY time_period ORDER BY time_period ASC LIMIT 12"
            
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        labels = []
        data = []
        
        for row in results:
            if period == 'weekly':
                year, week = row['time_period'].split('-')
                labels.append(f"Week {week}, {year}")
            else:
                year, month = row['time_period'].split('-')
                month_name = {
                    '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
                    '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug',
                    '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec'
                }.get(month, month)
                labels.append(f"{month_name} {year}")
            
            data.append(row['new_users'])
            
        return jsonify({
            'success': True,
            'labels': labels,
            'data': data
        }), 200
    except Exception as e:
        logger.error(f"Error fetching user growth: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch user growth'}), 500

@reports.route('/activity-heatmap', methods=['GET'])
@jwt_required()
@admin_required
def get_activity_heatmap():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT 
                strftime('%w', timestamp) AS day_of_week,
                strftime('%H', timestamp) AS hour_of_day,
                COUNT(*) AS activity_count
            FROM activity_logs
            WHERE 1=1
        """
        
        params = []
        
        if start_date:
            query += " AND timestamp >= ?"
            params.append(start_date)
            
        if end_date:
            query += " AND timestamp <= ?"
            params.append(end_date)
            
        query += " GROUP BY day_of_week, hour_of_day ORDER BY day_of_week, hour_of_day"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        # Create a 7x24 matrix (days x hours)
        heatmap_data = []
        for day in range(7):  # 0-6 (Sun-Sat)
            day_data = []
            for hour in range(24):  # 0-23
                activity = next(
                    (r['activity_count'] for r in results 
                     if int(r['day_of_week']) == day and int(r['hour_of_day']) == hour), 
                    0
                )
                day_data.append(activity)
            heatmap_data.append(day_data)
        
        day_labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        hour_labels = [f"{h}:00" for h in range(24)]
        
        return jsonify({
            'success': True,
            'data': heatmap_data,
            'xLabels': hour_labels,
            'yLabels': day_labels
        }), 200
    except Exception as e:
        logger.error(f"Error fetching activity heatmap: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch activity heatmap'}), 500

@reports.route('/productivity-score', methods=['GET'])
@jwt_required()
@admin_required
def get_productivity_score():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT
                u.id,
                u.full_name,
                COUNT(t.id) AS total_tasks,
                SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE 1=1
        """
        
        params = []
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " GROUP BY u.id HAVING total_tasks > 0 ORDER BY (CAST(completed_tasks AS REAL) / total_tasks) DESC"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        user_data = []
        labels = []
        scores = []
        
        for row in results:
            completion_rate = round((row['completed_tasks'] / row['total_tasks']) * 100, 1) if row['total_tasks'] > 0 else 0
            labels.append(row['full_name'])
            scores.append(completion_rate)
            user_data.append({
                'name': row['full_name'],
                'total': row['total_tasks'],
                'completed': row['completed_tasks'],
                'score': completion_rate
            })
        
        # Calculate overall productivity score
        overall_total = sum(row['total_tasks'] for row in results)
        overall_completed = sum(row['completed_tasks'] for row in results)
        overall_score = round((overall_completed / overall_total) * 100, 1) if overall_total > 0 else 0
            
        return jsonify({
            'success': True,
            'overall_score': overall_score,
            'labels': labels,
            'data': scores,
            'users': user_data
        }), 200
    except Exception as e:
        logger.error(f"Error calculating productivity scores: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to calculate productivity scores'}), 500

@reports.route('/productive-hours', methods=['GET'])
@jwt_required()
@admin_required
def get_productive_hours():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT
                u.full_name,
                SUM((julianday(t.end_time) - julianday(t.start_time)) * 24) AS total_hours
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE t.status = 'completed' AND t.start_time IS NOT NULL AND t.end_time IS NOT NULL
        """
        
        params = []
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " GROUP BY u.id ORDER BY total_hours DESC"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        labels = []
        data = []
        total_hours = 0
        
        for row in results:
            labels.append(row['full_name'])
            hours = round(row['total_hours'] or 0, 2)
            data.append(hours)
            total_hours += hours
            
        return jsonify({
            'success': True,
            'labels': labels,
            'data': data,
            'total_hours': round(total_hours, 2)
        }), 200
    except Exception as e:
        logger.error(f"Error calculating productive hours: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to calculate productive hours'}), 500

@reports.route('/peak-hours', methods=['GET'])
@jwt_required()
@admin_required
def get_peak_hours():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        query = """
            SELECT 
                strftime('%H:00', created_at) AS hour_of_day,
                COUNT(*) AS task_count
            FROM tasks
            WHERE 1=1
        """
        
        params = []
        
        if start_date:
            query += " AND created_at >= ?"
            params.append(start_date)
            
        if end_date:
            query += " AND created_at <= ?"
            params.append(end_date)
            
        query += " GROUP BY hour_of_day ORDER BY task_count DESC LIMIT 5"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        peak_hours = []
        for row in results:
            peak_hours.append({
                'hour': row['hour_of_day'],
                'count': row['task_count']
            })
        
        return jsonify({
            'success': True,
            'peak_hours': peak_hours
        }), 200
    except Exception as e:
        logger.error(f"Error fetching peak hours: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch peak hours'}), 500
    
#per user reports - ADMIN PAGE

@reports.route('/avg-tasks', methods=['GET'])
@jwt_required()
@admin_required
def get_avg_tasks_all_users():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        # Query for all users
        query = """
            SELECT 
                u.id as user_id,
                u.full_name, 
                COUNT(t.id) AS task_count,
                ROUND(SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) * 100.0 / 
                    NULLIF(COUNT(t.id), 0), 1) AS completion_rate,
                ROUND(SUM(
                    CASE 
                        WHEN t.status = 'completed' AND t.start_time IS NOT NULL AND t.end_time IS NOT NULL
                        THEN (julianday(t.end_time) - julianday(t.start_time)) * 24
                        ELSE 0
                    END
                ), 2) AS hours_worked
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE u.role = 'user'
        """
        
        params = []
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " GROUP BY u.id ORDER BY task_count DESC"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        # Calculate overall average
        total_users = len(results)
        total_tasks = sum(r['task_count'] for r in results)
        avg_tasks = round(total_tasks / total_users if total_users > 0 else 0, 2)
        
        user_data = []
        for row in results:
            # Skip users with no tasks if we're applying filters
            if (start_date or end_date) and not row['task_count']:
                continue
                
            user_data.append({
                'user_id': row['user_id'],
                'user': row['full_name'],
                'tasks': row['task_count'],
                'completion': row['completion_rate'] or 0,
                'hours': row['hours_worked'] or 0
            })
        
        return jsonify({
            'success': True,
            'avg_tasks': avg_tasks,
            'total_users': total_users,
            'total_tasks': total_tasks,
            'data': user_data
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_avg_tasks_all_users: {str(e)}")
        return jsonify({
            'success': False,
            'message': 'Error fetching task statistics for all users'
        }), 500
    
@reports.route('/avg-tasks/<int:user_id>', methods=['GET'])
@jwt_required()
@admin_required
def get_avg_tasks_single_user(user_id):
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        # First, verify the user exists and is a regular user (not admin)
        cursor.execute(
            "SELECT id, full_name FROM users WHERE id = ? AND role = 'user'",
            (user_id,)
        )
        user = cursor.fetchone()
        
        if not user:
            return jsonify({
                'success': False,
                'message': f'User not found or is not a regular user'
            }), 404
        
        # Query for specific user
        query = """
            SELECT 
                u.id as user_id,
                u.full_name, 
                COUNT(t.id) AS task_count,
                ROUND(SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) * 100.0 / 
                    NULLIF(COUNT(t.id), 0), 1) AS completion_rate,
                ROUND(SUM(
                    CASE 
                        WHEN t.status = 'completed' AND t.start_time IS NOT NULL AND t.end_time IS NOT NULL
                        THEN (julianday(t.end_time) - julianday(t.start_time)) * 24
                        ELSE 0
                    END
                ), 2) AS hours_worked
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE u.id = ?
        """
        
        params = [user_id]
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " GROUP BY u.id"
        
        cursor.execute(query, params)
        result = cursor.fetchone()
        
        if not result:
            user_data = {
                'user_id': user_id,
                'user': user['full_name'],
                'tasks': 0,
                'completion': 0,
                'hours': 0
            }
        else:
            user_data = {
                'user_id': result['user_id'],
                'user': result['full_name'],
                'tasks': result['task_count'],
                'completion': result['completion_rate'] or 0,
                'hours': result['hours_worked'] or 0
            }
        
        return jsonify({
            'success': True,
            'data': user_data,
            'message': f'Task statistics for user {user["full_name"]}'
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_avg_tasks_single_user for user {user_id}: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'Error fetching task statistics for user {user_id}'
        }), 500
        
@reports.route('/avg-completion-time', methods=['GET'])
@jwt_required()
@admin_required
def get_avg_completion_time_all_users():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        # Query for tasks data
        query = """
            SELECT 
                u.id as user_id,
                u.full_name,
                t.id as task_id,
                t.title,
                t.start_time,
                t.end_time,
                t.status,
                t.created_at
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE u.role = 'user'
        """
        
        params = []
        
        if start_date:
            query += " AND (t.created_at >= ? OR t.created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (t.created_at <= ? OR t.created_at IS NULL)"
            params.append(end_date)
            
        query += " ORDER BY u.id, t.created_at"
        
        cursor.execute(query, params)
        results = cursor.fetchall()
        
        # Process data in Python
        user_stats = {}
        
        for row in results:  
            user_id = row['user_id']
            if user_id not in user_stats:  
                user_stats[user_id] = {
                    'user_id': user_id,
                    'user_name': row['full_name'],
                    'completed_tasks': 0,
                    'completion_times': [],
                    'total_tasks': 0,
                    'completed_tasks_list': []
                }
            
            user_stats[user_id]['total_tasks'] += 1
            
            # Calculate completion time for completed tasks
            if row['status'] == 'completed' and row['start_time'] and row['end_time']:
                
                
                completion_minutes = calculate_completion_time_minutes(
                    row['start_time'], 
                    row['end_time']
                )
                
                
                
                if completion_minutes is not None:
                    user_stats[user_id]['completed_tasks'] += 1
                    user_stats[user_id]['completion_times'].append(completion_minutes)
                    user_stats[user_id]['completed_tasks_list'].append({
                        'task_id': row['task_id'],
                        'title': row['title'],
                        'completion_minutes': completion_minutes,
                        'created_at': row['created_at']
                    })
        
        # Calculate statistics for each user  # FIXED: This should be AFTER the loop
        user_data = []
        all_completion_times = []
        total_completed_tasks = 0
        total_minutes_worked = 0
        
        for user_id, stats in user_stats.items():
            completion_times = stats['completion_times']
            
            if completion_times:
                avg_completion = round(sum(completion_times) / len(completion_times), 2)
                min_completion = round(min(completion_times), 2)
                max_completion = round(max(completion_times), 2)
                total_user_minutes = round(sum(completion_times), 2)
                
                all_completion_times.extend(completion_times)
                total_completed_tasks += len(completion_times)
                total_minutes_worked += total_user_minutes
            else:
                avg_completion = 0
                min_completion = 0
                max_completion = 0
                total_user_minutes = 0
            
            completion_rate = round(
                (stats['completed_tasks'] / stats['total_tasks']) * 100, 1
            ) if stats['total_tasks'] > 0 else 0
            
            user_data.append({
                'user_id': user_id,
                'user': stats['user_name'],
                'completed_tasks': stats['completed_tasks'],
                'total_tasks': stats['total_tasks'],
                'completion_rate': completion_rate,
                'avg_completion_minutes': avg_completion,
                'min_completion_minutes': min_completion,
                'max_completion_minutes': max_completion,
                'total_minutes_worked': total_user_minutes
            })
        
        # Calculate overall averages
        overall_avg_completion = round(
            sum(all_completion_times) / len(all_completion_times), 2
        ) if all_completion_times else 0
        
        return jsonify({
            'success': True,
            'overall_avg_completion_minutes': overall_avg_completion,
            'total_completed_tasks': total_completed_tasks,
            'total_users_with_tasks': len([u for u in user_data if u['completed_tasks'] > 0]),
            'total_minutes_worked': round(total_minutes_worked, 2),
            'data': user_data
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_avg_completion_time_all_users: {str(e)}")  # FIXED: Indentation
        return jsonify({
            'success': False,
            'message': 'Error fetching completion time statistics'
        }), 500
        
@reports.route('/avg-completion-time/<int:user_id>', methods=['GET'])
@jwt_required()
@admin_required
def get_avg_completion_time_single_user(user_id):
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        # First, verify the user exists and is a regular user
        cursor.execute(
            "SELECT id, full_name FROM users WHERE id = ? AND role = 'user'",
            (user_id,)
        )
        user = cursor.fetchone()
        
        if not user:
            return jsonify({
                'success': False,
                'message': f'User not found or is not a regular user'
            }), 404
        
        # Query for user's tasks
        query = """
            SELECT 
                id,
                title,
                start_time,
                end_time,
                status,
                created_at
            FROM tasks 
            WHERE user_id = ?
        """
        
        params = [user_id]
        
        if start_date:
            query += " AND (created_at >= ? OR created_at IS NULL)"
            params.append(start_date)
            
        if end_date:
            query += " AND (created_at <= ? OR created_at IS NULL)"
            params.append(end_date)
            
        query += " ORDER BY created_at"
        
        cursor.execute(query, params)
        tasks = cursor.fetchall()
        
        # Calculate completion times in Python
        completed_tasks = []
        completion_times = []
        total_tasks = len(tasks)
        
        for task in tasks:
            if task['status'] == 'completed' and task['start_time'] and task['end_time']:
                completion_hours = calculate_completion_time_hours(
                    task['start_time'], 
                    task['end_time']
                )
                
                if completion_hours is not None:
                    completed_tasks.append({
                        'task_id': task['id'],
                        'title': task['title'],
                        'completion_hours': completion_hours,
                        'created_at': task['created_at']
                    })
                    completion_times.append(completion_hours)
        
        # Calculate statistics
        if completion_times:
            avg_completion = round(sum(completion_times) / len(completion_times), 2)
            min_completion = round(min(completion_times), 2)
            max_completion = round(max(completion_times), 2)
            total_hours = round(sum(completion_times), 2)
        else:
            avg_completion = 0
            min_completion = 0
            max_completion = 0
            total_hours = 0
        
        completion_rate = round(
            (len(completed_tasks) / total_tasks) * 100, 1
        ) if total_tasks > 0 else 0
        
        user_data = {
            'user_id': user_id,
            'user': user['full_name'],
            'completed_tasks': len(completed_tasks),
            'total_tasks': total_tasks,
            'completion_rate': completion_rate,
            'avg_completion_hours': avg_completion,
            'min_completion_hours': min_completion,
            'max_completion_hours': max_completion,
            'total_hours_worked': total_hours,
            'completed_tasks_detail': completed_tasks
        }
        
        return jsonify({
            'success': True,
            'data': user_data,
            'message': f'Completion time statistics for user {user["full_name"]}'
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_avg_completion_time_single_user for user {user_id}: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'Error fetching completion time statistics for user {user_id}'
        }), 500