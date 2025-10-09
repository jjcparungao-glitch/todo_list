from flask import Blueprint, jsonify,request
from flask_jwt_extended import jwt_required, get_jwt_identity
from utils import admin_required, logger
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
                (SELECT COUNT(*) FROM tasks) AS total_tasks,
                (SELECT COUNT(*) FROM tasks WHERE status='completed') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks WHERE status='in_progress') AS ongoing_tasks,
                (SELECT COUNT(*) FROM activity_logs) AS total_logs
        """)
        
        result = cursor.fetchone()
        
        return jsonify({
            'success': True,
            'total_users': result['total_users'],
            'active_users': result['active_users'],
            'total_tasks': result['total_tasks'],
            'completed_tasks': result['completed_tasks'],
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
        db = get_db()
        cursor = db.cursor()
        
        cursor.execute('''SELECT t.status, COUNT(*) AS total 
                        FROM tasks t
                        JOIN users u ON t.user_id = u.id
                        WHERE u.role = 'user'
                        GROUP BY t.status''')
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
        db = get_db()
        cursor = db.cursor()
        
        cursor.execute("""
            SELECT DATE(created_at) AS date, COUNT(*) AS total 
            FROM tasks 
            GROUP BY DATE(created_at)
            ORDER BY date ASC
            LIMIT 7
        """)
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
        db = get_db()
        cursor = db.cursor()
        
        cursor.execute("""
            SELECT 
                u.full_name, COUNT(al.id) AS total_actions
            FROM activity_logs al
            JOIN users u ON u.id = al.user_id
            GROUP BY u.id
            ORDER BY total_actions DESC
            LIMIT 5
        """)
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
            LIMIT 10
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

@reports.route('/average-completion-time', methods=['GET'])
@jwt_required()
def average_completion_time():
    try:
        db = get_db()
        cursor = db.cursor()
        cursor.execute("""
            SELECT ROUND(AVG((julianday(end_time) - julianday(start_time)) * 24 * 60), 2) AS avg_minutes
            FROM tasks
            WHERE status = 'completed' AND start_time IS NOT NULL AND end_time IS NOT NULL
        """)
        result = cursor.fetchone()
        avg_minutes = result['avg_minutes'] or 0
        return jsonify({
            'success': True,
            'average_completion_time_minutes': avg_minutes,
            'average_completion_time_hours': round(avg_minutes / 60, 2)
        }), 200
    except Exception as e:
        logger.error(f"Error fetching average completion time: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to fetch average completion time'}), 500
@reports.route('/user-growth', methods=['GET'])
@jwt_required()
@admin_required
def get_user_growth():
    try:
        period = request.args.get('period', 'monthly')  # Options: weekly, monthly
        db = get_db()
        cursor = db.cursor()
        
        if period == 'weekly':
            query = """
                SELECT 
                    strftime('%Y-%W', created_at) AS time_period,
                    COUNT(*) AS new_users
                FROM users
                GROUP BY time_period
                ORDER BY time_period ASC
                LIMIT 12
            """
        else:  # Default to monthly
            query = """
                SELECT 
                    strftime('%Y-%m', created_at) AS time_period,
                    COUNT(*) AS new_users
                FROM users
                GROUP BY time_period
                ORDER BY time_period ASC
                LIMIT 12
            """
            
        cursor.execute(query)
        results = cursor.fetchall()
        
        labels = []
        data = []
        
        for row in results:
            # Format period for display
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
        db = get_db()
        cursor = db.cursor()
        
        # Get activity by hour and day of week
        cursor.execute("""
            SELECT 
                strftime('%w', timestamp) AS day_of_week,
                strftime('%H', timestamp) AS hour_of_day,
                COUNT(*) AS activity_count
            FROM activity_logs
            GROUP BY day_of_week, hour_of_day
            ORDER BY day_of_week, hour_of_day
        """)
        
        results = cursor.fetchall()
        
        # Create a 7x24 matrix (days x hours)
        heatmap_data = []
        for day in range(7):  # 0-6 (Sun-Sat)
            day_data = []
            for hour in range(24):  # 0-23
                # Find matching record or use 0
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

@reports.route('/avg-tasks', methods=['GET'])
@jwt_required()
@admin_required
def get_avg_tasks_per_user():
    try:
        # Get date range filters from query parameters
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        
        db = get_db()
        cursor = db.cursor()
        
        # Updated query: calculate hours worked using start_time and end_time
        query = """
            SELECT 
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
                'user': row['full_name'],
                'tasks': row['task_count'],
                'completion': row['completion_rate'] or 0,
                'hours': row['hours_worked'] or 0
            })
        
        return jsonify({
            'success': True,
            'avg_tasks': avg_tasks,
            'data': user_data
        }), 200
        
    except Exception as e:
        logger.error(f"Error calculating average tasks per user: {str(e)}")
        return jsonify({'success': False, 'message': 'Failed to calculate average tasks per user'}), 500
    
@reports.route('/productivity-score', methods=['GET'])
@jwt_required()
@admin_required
def get_productivity_score():
    try:
        db = get_db()
        cursor = db.cursor()
        
        # Get tasks created vs completed ratio per user
        cursor.execute("""
            SELECT
                u.id,
                u.full_name,
                COUNT(t.id) AS total_tasks,
                SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            GROUP BY u.id
            HAVING total_tasks > 0
            ORDER BY (CAST(completed_tasks AS REAL) / total_tasks) DESC
        """)
        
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
        db = get_db()
        cursor = db.cursor()
        cursor.execute("""
            SELECT
                u.full_name,
                SUM((julianday(t.end_time) - julianday(t.start_time)) * 24) AS total_hours
            FROM users u
            LEFT JOIN tasks t ON u.id = t.user_id
            WHERE t.status = 'completed' AND t.start_time IS NOT NULL AND t.end_time IS NOT NULL
            GROUP BY u.id
            ORDER BY total_hours DESC
        """)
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
        db = get_db()
        cursor = db.cursor()
        
        # Get task creation activity grouped by hour
        cursor.execute("""
            SELECT 
                strftime('%H:00', created_at) AS hour_of_day,
                COUNT(*) AS task_count
            FROM tasks
            GROUP BY hour_of_day
            ORDER BY task_count DESC
            LIMIT 5
        """)
        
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