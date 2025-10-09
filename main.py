from todo_list import create_app  
from flask_cors import CORS

app = create_app()

# Configure CORS for production - restrict to your domain only
if app.config.get('ENV') == 'production':
    CORS(app, resources={r"/*": {"origins": ["https://jjcparungao.pythonanywhere.com"]}})
else:
    # Allow all origins in development
    CORS(app)

if __name__ == '__main__':
    app.run(debug=False)