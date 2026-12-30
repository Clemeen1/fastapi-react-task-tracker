# FastAPI + React Task Manager
A full-stack task management web application built with **FastAPI**, **PostgreSQL (Psycopg 3)**, and **React**. Built as a personal learning experience focused on backend security, RESTful API design, data isolation, and automated integration testing.

**Live Demo:** https://fastapi-react-task-tracker-ui.onrender.com/
> *Note: It is hosted on Render using the free tier. Initial Register/Login may take ~30 seconds to wake the server from sleep.

## AI Usage Disclaimer
AI assistance was used strictly as a learning aid, specifically for documentation explanation, CSS styling guidance, and debugging support during development. All core backend logic, database design, and testing were implemented and verified by the author. AI generated code was never blindly copy-pasted without a full understanding of its use.

## Features
- **JWT Authentication & Security:** Stateless authentication using `HTTPBearer` tokens, PBKDF2 password hashing, and environment-managed signing keys (`python-dotenv`).
- **Multi-User Data Isolation:** Every task query and mutation is scoped by an authenticated `user_id`, blocking unauthorized cross-user access.
- **Relational PostgreSQL Schema:** Enforces foreign-key constraints (`PRAGMA foreign_keys = ON`) with `ON DELETE CASCADE` so deleting a user account automatically wipes all associated tasks with that account.
- **Full Task Management:** Create, edit, complete, filter (by title, priority `1–5`, and completion status), sort, and drag-and-drop reorder tasks with saved orders persisting.
- **Account Management:** Update display names, change passwords with current-password verification, and deletion of accounts without orphaning database entries.
- **Automated Tests:** Isolated `pytest` + `TestClient` suite using `monkeypatch` and `tmp_path` to verify authentication, CRUD lifecycles, cross-user security boundaries, and cascade deletion without touching production data.

## Tech Stack
- **Backend:** Python, FastAPI, PostgreSQL (Psycopg 3), PyJWT, Pydantic v2, `python-dotenv`
- **Testing:** `pytest`, `httpx` (`fastapi.testclient`)
- **Frontend:** React, Vite, React Router, CSS

## Project Structure
```text
├── backend/
│   ├── main.py              # FastAPI routes, JWT auth, and PostgreSQL database logic
│   ├── test_main.py         # Pytest integration & security test suite
│   ├── requirements.txt     # Backend Python dependencies
│   └── .env.example         # Environment variable template
├── frontend/
│   ├── src/                 # React components (TaskPage, LoginPage, AccountPage, Layout)
│   └── package.json         # Frontend dependencies
└── .gitignore
```

## API Endpoints

### Authentication & Account
| Method | Endpoint | Auth Required | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/register` | No | Register a new user account (`204`) |
| `POST` | `/login` | No | Authenticate credentials and issue a JWT (`200`) |
| `PUT` | `/account/change_display_name` | Yes | Update user's display name (`204`) |
| `PUT` | `/account/change_password` | Yes | Verify current password and update password (`204`) |
| `DELETE` | `/account/delete_account` | Yes | Verify password and cascade-delete user + tasks (`204`) |

### Tasks
| Method | Endpoint | Auth Required | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/tasks` | Yes | Retrieve all tasks belonging to the authenticated user (`200`) |
| `POST` | `/tasks` | Yes | Create a new task (`200`) |
| `PUT` | `/tasks` | Yes | Update task title, description, or priority (`200`) |
| `PUT` | `/tasks/{task_id}` | Yes | Toggle task completion status (`200`) |
| `PUT` | `/tasks/reorder` | Yes | Persist custom drag-and-drop task order |
| `DELETE` | `/tasks/{task_id}` | Yes | Delete a task owned by the authenticated user (`200`) |

## Local Setup & Installation

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Activate virtual environment:
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in `backend/` (see `.env.example`):
```env
SECRET_KEY=your_generated_secret_key_here
```

Start the FastAPI development server:
```bash
fastapi dev main.py
```

Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

## Running Tests
Run the automated backend tests from the `backend/` directory:

```bash
pytest -v
```

Tests automatically redirect database connections to temporary per-test PostgreSQL files via `monkeypatch` and `tmp_path`.
