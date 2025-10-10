from flask import Flask, jsonify, render_template
from dotenv import load_dotenv
import os
from init_db import close_db, get_db
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from datetime import timedelta

load_dotenv()

redis_uri = os.getenv("REDIS_URL") #for deployment
limiter = Limiter(
        key_func=get_remote_address,
        # storage_uri=redis_uri,  #for deployment
        storage_uri="memory://",  #for local testing only
        default_limits=["200 per day", "50 per hour"],
    )
def create_app():
    app = Flask(__name__)

    limiter.init_app(app)
    # --- Config ---
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'devsecret')
    app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET', 'devsecret')
    app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(minutes=int(os.getenv('JWT_EXP_MINUTES', 15)))
    app.config['JWT_REFRESH_TOKEN_EXPIRES'] = timedelta(days=int(os.getenv('REFRESH_EXP_DAYS', 7)))
    app.config['JWT_TOKEN_LOCATION'] = ['cookies']
    app.config['JWT_COOKIE_SECURE'] = False
    app.config['JWT_COOKIE_SAMESITE'] = 'Lax'
    app.config['JWT_COOKIE_CSRF_PROTECT'] = True
    app.config["JWT_ACCESS_COOKIE_NAME"] = "access_token_cookie"
    app.config["JWT_REFRESH_COOKIE_NAME"] = "refresh_token_cookie"
    app.config["JWT_ACCESS_CSRF_COOKIE_NAME"] = "csrf_access_token"
    app.config["JWT_REFRESH_CSRF_COOKIE_NAME"] = "csrf_refresh_token"

    # --- JWT Setup ---
    jwt = JWTManager(app)

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):
        jti = jwt_payload.get("jti")
        try:
            db = get_db()
            cur = db.execute("SELECT 1 FROM token_blocklist WHERE jti = ?", (jti,))
            return cur.fetchone() is not None
        except:
            return True  # fail-safe: block token if DB fails

    # --- Blueprints ---
    from routes.auth import auth
    from routes.admin import admin
    from routes.views import views
    from routes.users import users
    from routes.reports import reports

    app.register_blueprint(views, url_prefix='/')
    app.register_blueprint(auth, url_prefix='/api/auth')
    app.register_blueprint(users, url_prefix='/api/users')
    app.register_blueprint(admin, url_prefix='/api/admin')
    app.register_blueprint(reports, url_prefix='/api/admin/reports')

    # --- Error Handlers ---
    @app.errorhandler(404)
    def not_found(e):
        return render_template('404.html'), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({'success': False, 'message': 'Method not allowed'}), 405

    @app.errorhandler(500)
    def internal_error(e):
        return jsonify({'success': False, 'message': 'Internal server error'}), 500

    if app.config.get('ENV') == 'production':
        @app.errorhandler(Exception)
        def handle_exception(e):
            app.logger.error(f"Unhandled exception: {str(e)}")
            return jsonify({"success": False, "message": "Internal server error"}), 500

    # --- Teardown ---
    @app.teardown_appcontext
    def teardown_db(exception):
        close_db()

    # --- Security Headers ---
    @app.after_request
    def set_secure_headers(response):
        response.headers['Content-Security-Policy'] = (
            "default-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
            "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; "
            "font-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net data:; "
            "connect-src 'self' https://cdn.jsdelivr.net; "
            "img-src 'self' data:; "
            "object-src 'none'; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'; "
            "upgrade-insecure-requests;"
        )
        return response

    return app
