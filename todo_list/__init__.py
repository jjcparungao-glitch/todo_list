from flask import Flask, jsonify
from dotenv import load_dotenv
import os
from init_db import close_db, get_db
from flask_jwt_extended import JWTManager
from datetime import timedelta

load_dotenv()

def create_app():
    app = Flask(__name__)

    # --- Config ---
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY')
    app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET', 'devsecret')
    app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(minutes=int(os.getenv('JWT_EXP_MINUTES', 15)))
    app.config['JWT_REFRESH_TOKEN_EXPIRES'] = timedelta(days=int(os.getenv('REFRESH_EXP_DAYS', 1)))
    app.config['JWT_TOKEN_LOCATION'] = ['cookies']
    app.config['JWT_COOKIE_SECURE'] = False
    app.config['JWT_COOKIE_SAMESITE'] = 'Lax'
    app.config['JWT_COOKIE_CSRF_PROTECT'] = True
    app.config['JWT_ACCESS_COOKIE_PATH'] = '/'
    app.config['JWT_REFRESH_COOKIE_PATH'] = '/'
    app.config["JWT_ACCESS_COOKIE_NAME"] = "access_token_cookie"
    app.config["JWT_REFRESH_COOKIE_NAME"] = "refresh_token_cookie"
    app.config["JWT_ACCESS_CSRF_COOKIE_NAME"] = "csrf_access_token"
    app.config["JWT_REFRESH_CSRF_COOKIE_NAME"] = "csrf_refresh_token"

    # --- JWT Setup ---
    jwt = JWTManager(app)

    @jwt.token_in_blocklist_loader
    def token_in_blocklist(jwt_header, jwt_payload):
        jti = jwt_payload.get("jti")
        try:
            db = get_db()
            with db:  # Ensures transactions are committed if needed
                cur = db.execute("SELECT 1 FROM token_blocklist WHERE jti = ?", (jti,))
                result = cur.fetchone()
                return result is not None
        except Exception as e:
            # Optional: log error
            print(f"Error checking token blocklist: {e}")
            return True  # Fail-safe: treat token as blocked if DB fails

    # --- Blueprints ---
    from routes.auth import auth
    from routes.admin import admin
    from routes.views import views
    from routes.users import users

    app.register_blueprint(views, url_prefix='/')
    app.register_blueprint(auth, url_prefix='/api/auth')
    app.register_blueprint(users, url_prefix='/api/users')
    app.register_blueprint(admin, url_prefix='/api/admin')

    # --- Error Handlers ---
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'success': False, 'message': 'Resource not found'}), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({'success': False, 'message': 'Method not allowed'}), 405

    @app.errorhandler(500)
    def internal_error(e):
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

    # --- Teardown ---
    @app.teardown_appcontext
    def teardown_db(exception):
        close_db()

    return app
