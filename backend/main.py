from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import sqlite3

# for authentication
import jwt
from datetime import datetime, timedelta, timezone

#for password hashing
import hashlib
import os
import hmac

#secret key
from pathlib import Path
from dotenv import load_dotenv

#security
from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials


app = FastAPI()
#allow incoming connection from Render, defaults to local host if local
frontend_url = os.getenv("https://fastapi-react-task-tracker-ui.onrender.com", "http://localhost:5173")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


#helper function to create tables
#ON DELETE CASCADE deletes all tasks associated with that user_id if the user is ever deleted
def init_db():
    conn = get_db()
    try:
        with conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    display_name TEXT UNIQUE
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS tasks (
                    task_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL, 
                    title TEXT NOT NULL CHECK(LENGTH(title) <= 50),
                    description TEXT DEFAULT '' CHECK(LENGTH(description) <= 500),
                    priority INTEGER NOT NULL DEFAULT 5,
                    completed BOOL NOT NULL DEFAULT FALSE,
                    task_order INTEGER,
                    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
                )
            """)
    finally:
        conn.close()

#helper function to access tables
def get_db():
    conn = sqlite3.connect("taskapp.db")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;") #enforce foreign key usage
    return conn

#helper functions for password hashing and verification
def hash_password(password: str) -> str: #arrow is a return type hint
    salt = os.urandom(16)  # generates a random unique 16-byte salt for each user
    #Mix the password + salt together and scrambles them 100,000 times, impossible to unscramble
    pw_hash = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
     #Converts the bytes into text(hexadecimal) and glues the unique salt and hash with a colon : so SQLite can store it in a single TEXT column.
    return f"{salt.hex()}:{pw_hash.hex()}"

def verify_password(entered_password: str, stored_hash: str) -> bool: #returns true if valid password, false if wrong
    salt_hex, hash_hex = stored_hash.split(":")
    salt = bytes.fromhex(salt_hex)
    #runs the exact same scramble on the password and check if the result matches what is stored
    new_hash = hashlib.pbkdf2_hmac("sha256", entered_password.encode("utf-8"), salt, 100_000)
    return hmac.compare_digest(new_hash.hex(), hash_hex)

# Always looks for .env in the same folder as main.py, regardless of where terminal commands run
env_path = Path(__file__).resolve().parent / ".env"

load_dotenv(dotenv_path=env_path)

load_dotenv()  # Reads variables from .env into os.environ
SECRET_KEY = os.getenv("SECRET_KEY")
# refuse to boot with a clear error instead of silently signing tokens with None
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is not set in environment variables or .env file!")
ALGORITHM = "HS256"

#helper functions for jwt authentication
#this returns a signed token string when a user logs in or registers using a secret key only visible on backend
def create_access_token(user_id: int) -> str: #-> str: is a type hint describing what the fn returns
    #set a future UTC timestamp so token will eventually expire. current time + 24 hours
    expire = datetime.now(timezone.utc) + timedelta(hours=24)

    #build the payload dict, "sub" is short for subject, the standard JWT claim for user ID, PyJWT requires "sub" to be a string
    payload = {"sub": str(user_id), "exp": expire}  #get_current_user will convert the string back with int(payload["sub"])
    
    #sign and encode the payload, returning the token string
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


#read the Bearer <token> header using FastAPI's HTTPBearer 
security = HTTPBearer()
# HTTPBearer() takes incoming Authorization HTTP header and returns a Pydantic data object in the shape of HTTPAuthorizationCredentials, containing .scheme and .credentials
def get_current_user(incoming_credentials: HTTPAuthorizationCredentials = Depends(security)) -> int:
    token = incoming_credentials.credentials
    try:
        #decode and verify the token with jwt.decode() using SECRET_KEY. 
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        
        #Extracts & Returns user_id: Reads int(payload["sub"]) from the verified token and returns the securely verified user_id 
        user_id = payload.get("sub")  #this returns a securely verified userID as an int
        # .get() is Python's safe way to look up a key in a dictionary— returns the value if it exists, or None if it's missing, doesnt crash with error.
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")

         #check if that user exists
        conn = get_db()
        try:
            with conn:
                cursor=conn.execute("""SELECT 1 FROM users WHERE user_id = ?""", (user_id,))
                #check if the username already exists
                existing_user = cursor.fetchone()
                if not existing_user:
                    raise HTTPException(status_code=401, detail="No such user exists.")
        finally:
            conn.close() #cannot close a connection inside the with block, it will crash

        return int(user_id)
    
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    

# Shape of data sent by the frontend when creating a task
class TaskCreate(BaseModel):
    title: str
    description: str = "Describe your task here!"
    priority: int = 5  #Default value if not provided

# Shape of the task sent back to the frontend
class Task(TaskCreate): #inheriting repeated fields from TaskCreate
    completed: bool = False
    task_id: int

# Shape of data sent by the frontend when editing a task title
class TaskEdit(TaskCreate):
    task_id: int

class PasswordRequirement(BaseModel):
    password: str = Field(min_length=2, max_length=30)

# shape of data for registering or logging in
class UserRegisterLogin(PasswordRequirement):
    username: str = Field(min_length=1, max_length=30, strip_whitespace=True)

class ChangePassword(PasswordRequirement):
    new_password: str = Field(min_length=2, max_length=30)

class ChangeDisplayName(PasswordRequirement):
    display_name: str = Field(min_length=3, max_length=30)

class NewDisplayName(BaseModel):
    display_name: str = Field(min_length=3, max_length=30)

# shape of data sent to frontend after successful login
class LoggedInUser(BaseModel):
    user_token: str
    username: str
    display_name: str

#CREATE TABLES IF NOT EXIST AT START
init_db()

#ACCOUNT REGISTER AND LOGIN ROUTES
@app.post("/register",  status_code=204)
def register_user(new_user_data: UserRegisterLogin):
    new_username = new_user_data.username.strip()
    if not new_username:
        raise HTTPException(status_code=400, detail="Please enter a valid username.")
    if not new_user_data.password:
        raise HTTPException(status_code=400, detail="Please enter a valid password.")

    conn = get_db()
    try:
        with conn:
            cursor=conn.execute("""SELECT user_id FROM users WHERE username = ?""",
                (new_username,)
            )

            #check if the username already exists
            existing_user = cursor.fetchone()
            if existing_user:
                raise HTTPException(status_code=400, detail="That username is already in use, try a different one.")

            #create a new password hash
            new_password_hash = hash_password(new_user_data.password)

            #IMPORTANT: when registering the display name is first set to the username by default, can be changed in account page
            new_display_name = new_username

            #insert the new user into users table
            cursor = conn.execute("""INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)""",
                (new_username, new_password_hash, new_display_name)
            )
    finally:
        conn.close() #cannot close a connection inside the with block, it will crash


#login
@app.post("/login")
def login_user(user_data: UserRegisterLogin):
    conn = get_db()
    try:
        with conn:
            cursor=conn.execute("""SELECT * FROM users WHERE username = ?""",
                (user_data.username,)
            )
            #check if that username exists and the corresponding password_hash matches
            existing_user = cursor.fetchone()
            if not existing_user or not verify_password(user_data.password, existing_user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid username or password")

            #create a token with the user_id, then send user data to frontend
            user_token = create_access_token(existing_user["user_id"])

            #send the user_id, username and display_name to frontend if valid logindsssdd
            current_user = LoggedInUser(
                user_token = user_token,
                username = existing_user["username"],
                display_name = existing_user["display_name"],
            )
            return current_user
    finally:
        conn.close()


#change password
@app.put("/account/change_password", status_code=204) #204 means no content returned if successful
def change_password(user_data: ChangePassword, user_id: int = Depends(get_current_user)):
    #check if user exists and password hash matches
    conn = get_db()
    try:
        with conn:
            cursor=conn.execute("""SELECT * FROM users WHERE user_id = ?""",
                (user_id,)
            )
            #check if that username exists and the corresponding password_hash matches
            existing_user = cursor.fetchone()
            if not existing_user or not verify_password(user_data.password, existing_user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid password")

            #create new password hash if valid credentials
            new_password_hash = hash_password(user_data.new_password)

            #update password in the users table
            cursor = conn.execute("""UPDATE users SET password_hash = ? WHERE user_id = ?""", 
                (new_password_hash, user_id,)
            )
            #this route will force logout the user on frontend
            # its fine if route doesnt return anything as long as frontend checks if response.ok
    finally:
        conn.close()


#change display name
@app.put("/account/change_display_name", status_code=204)
def change_display_name(user_data: ChangeDisplayName, user_id: int = Depends(get_current_user), ):
    new_display_name = user_data.display_name.strip()
    if not new_display_name:
        raise HTTPException(status_code=400, detail="Display name cannot be empty.")

    conn = get_db()
    try:
        with conn:
            cursor=conn.execute("""SELECT * FROM users WHERE user_id = ?""",
                (user_id,)
            )
            #check if that username exists and the corresponding password_hash matches
            existing_user = cursor.fetchone()
            if not existing_user or not verify_password(user_data.password, existing_user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid password.")
            
            #update display name in the users table
            cursor = conn.execute("""UPDATE users SET display_name = ? WHERE user_id = ?""", 
                (new_display_name, user_id,)
            )
            #does not need to return anything, keeping the old token on front end, display name is updated on front end
    finally:
        conn.close()


#DELETE ACCOUNT
@app.delete("/account/delete_account", status_code=204)
def delete_account(user_data: PasswordRequirement, user_id: int = Depends(get_current_user)):
    conn = get_db()
    try:
        with conn:
            cursor=conn.execute("""SELECT * FROM users WHERE user_id = ?""",
                (user_id,)
            )
            #check if that username exists and the corresponding password_hash matches
            existing_user = cursor.fetchone()
            if not existing_user or not verify_password(user_data.password, existing_user["password_hash"]):
                raise HTTPException(status_code=401, detail="Invalid password.")
            
            #delete the user
            user_id = existing_user["user_id"]
            cursor = conn.execute("""DELETE FROM users WHERE user_id = ?""", 
                (user_id,)
            )
    finally:
        conn.close()


#TASK TRACKER ROUTES
#route to fetch all entries to be displayed for the current user
@app.get("/tasks")
def get_all_tasks(user_id: int = Depends(get_current_user)): #user_token comes from a url query 
    #Depends() means "run this helper fn first and pass its return value into the parameter"
    conn = get_db()
    try:
        with conn:
            #the task list sent is by default ordered by the user controlled task_order
            cursor = conn.execute("""SELECT * FROM tasks WHERE user_id = ? ORDER BY task_order ASC NULLS LAST""",
                (user_id,)
            )
            tasks = []
            rows = cursor.fetchall()

            for row in rows:
                #convert each row into the Task model
                row_task = Task(
                        title = row["title"],
                        priority = row["priority"],
                        completed = row["completed"],
                        task_id = row["task_id"],
                        description = row["description"]
                    )
                #append each task to the tasks list to be sent to frontend
                tasks.append(row_task)
        return tasks

    finally:
        conn.close()


#CREATE TASK by inserting a new entry into table
@app.post("/tasks")
def create_task(new_task: TaskCreate, user_id: int = Depends(get_current_user)):   #verify incoming payload (new_task) is correct with the BaseModel (TaskCreate)
    title = new_task.title
    priority = new_task.priority
    description = new_task.description

    #insert into table
    conn = get_db()
    try:
        with conn:
            cursor = conn.execute("""INSERT INTO tasks (user_id, title, priority, description) VALUES (?, ?, ?, ?)""",
                (user_id, title, priority, description)
            )
        #keep track of the newly create row primary id, .lastrowid only works with INSERT statements
        new_id = cursor.lastrowid
        
        # Create an instance of the model to send back
        saved_task = Task(
            task_id = new_id,
            title = title,
            description = description,
            priority = priority,
            completed = False
        )
        return saved_task
    finally:
        conn.close()


#EDIT TASK
@app.put("/tasks")
def edit_task(edited_task: TaskEdit, user_id: int = Depends(get_current_user)):   #verify incoming payload is correct with basemodel
    task_id = edited_task.task_id
    title = edited_task.title
    description = edited_task.description
    priority = edited_task.priority

    conn = get_db()
    try:
        with conn:
            cursor = conn.execute("""UPDATE tasks SET title = ?, description = ?, priority = ? WHERE task_id = ? AND user_id = ?""", 
                (title, description, priority, task_id, user_id,)
            )        
            cursor = conn.execute("""SELECT * FROM tasks WHERE task_id = ? AND user_id = ?""", (task_id, user_id,))
            
            #check if that task exists
            row = cursor.fetchone()
            if not row: raise HTTPException(status_code=404, detail="Unable to edit task")
            
            #convert the selected sql row into a clean JSON object using Pydantic model to be sent back
            edited_task = TaskEdit(
                task_id = row["task_id"],                
                title = row["title"],
                description = row["description"],
                priority = row["priority"],
                completed = row["completed"]
            )
            return edited_task
    finally:
        conn.close()


@app.put("/tasks/reorder")
def reorder_task(reorderedIds: list[int], user_id: int = Depends(get_current_user)):
    conn = get_db()
    try:
        with conn:
            # enumerate is a cleaner way of doing a for loop in python
            for task_order, task_id in enumerate(reorderedIds):
                conn.execute("""UPDATE tasks SET task_order = ? WHERE task_id = ? AND user_id = ?""", (task_order, task_id, user_id,))
            return {"message": "Order updated"}
    finally:
        conn.close()


#route to TOGGLE a task completed/uncompleted
@app.put("/tasks/{task_id}")
def complete_task(task_id: int, user_id: int = Depends(get_current_user)):
    conn = get_db()
    try:    #first complete the task by UPDATE then SELECT it
        with conn:
            cursor = conn.execute("""UPDATE tasks SET completed = NOT completed WHERE task_id = ? AND user_id = ?""", (task_id, user_id,))
            cursor = conn.execute("""SELECT * FROM tasks WHERE task_id = ? AND user_id = ?""", (task_id, user_id,))

            #check if the task exists
            row = cursor.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Task not found")
            
            #convert the selected sql row into a clean JSON object using Pydantic model to be sent back
            updated_task = Task(
                task_id = row["task_id"],
                title = row["title"],
                description = row["description"], 
                priority = row["priority"],
                completed = row["completed"]
            )
            return updated_task
    finally:
        conn.close()


@app.delete("/tasks/{task_id}", status_code=204) #user_id is passed as a query parameter (see frontend DELETE code)
def delete_task(task_id: int, user_id: int = Depends(get_current_user)): #verify the task_id and user_id coming in are ints
    conn = get_db()
    try:
        with conn:
            cursor = conn.execute("""DELETE FROM tasks WHERE task_id = ? AND user_id = ?""", (task_id, user_id))    
            if cursor.rowcount == 0:
                raise HTTPException(status_code=404, detail="Could not delete, task not found")
        #return a JSON dict so React can parse the response with response.json()
        return {"message": "Successfully deleted task"}
    
    finally:
        conn.close()


#TODO:
#Polish:
    #More specific error messages in login, username in use, doesnt meet requirements etc, creating account when username is used exist etc, make sure it cant crash
    #CSS still ugly

#Learn:
    #Put on Git
    #More backend stuff