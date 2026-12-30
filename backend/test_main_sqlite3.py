import main
import sqlite3
import pytest
#pytest uses two simple naming rules to find them automatically:
#1. File name: Any file starting with test_ (like test_main.py).
#2. Function name: Any function inside that file starting with test_ (like def test_login_fails():).
#When you type pytest in the terminal, it scans the folder, finds every test_ file and runs every test_ function inside, and tells you how many passed or failed.

#When pytest runs a test, it looks at the parameters in the test function’s signature, and then searches for fixtures that have the same names as those parameters.
#Once pytest finds the matching fixtures, it runs them and captures what they returned, and passes those objects into the test function as arguments.

from fastapi.testclient import TestClient

#Create the simulated browser wrapped around the FastAPI app
client = TestClient(main.app)
#fastapi.testclient is FastAPI's built-in "fake browser"
#it lets the Python test scripts in this file call API endpoints directly in memory without needing a server to make real network requests

#Putting @pytest.fixture above a function means is a setup helper, not a test. Only runs when called by a test unless autouse=True
#autouse=True tells pytest to run this fixture before every single test in the file, same as putting it in the test paranthesis.
#this will generate a fresh db with new tables and connect to it for every single test
@pytest.fixture(autouse=True)
def temp_test_db(monkeypatch, tmp_path): #monkeypatch and tmp_path are built-in fixtures that come with pytest
    test_db_path = tmp_path / "test_taskapp.db" #tmp_path creates a new empty temp folder for the test run, it is cleaned up afterwards

    def get_test_db(): #helper function to access the table, it must be nested inside here because it opens the temp db inside the tmp folder path, which only exists here
        #also because every test creates it own brand-new folder instead of sharing one leftover database.
        conn = sqlite3.connect(test_db_path) #connects to the tmp db file we create
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn
    
    # in imported main file, finds the function named "get_db", and temp replace with get_test_db ^, any call to get_db() in main.py will use the test database instead.
    monkeypatch.setattr(main, "get_db", get_test_db)
    
    #test_taskapp.db starts out with 0 tables, so run main.init_db() calls the helper function to create the tables first.
    main.init_db()

#Within a single test, each requested fixture runs once, results are saved, and the result is used if multiple fixtures or the test calls them again within the same test.
#Values reset between tests: Once a test finishes, pytest wipes the cache and runs the fixture fresh for the next test, tests never pollute each other.

#monkeypatch is a built-in pytest fixture that temporarily replaces a function or variable during a test, then puts it back once the test is done
#(like redirecting main.get_db to a throwaway test database file)
#It automatically restores the original db afterwards, it never touches main.py or pollutes database with test entries


#test registration and login
def test_register():
    username = "testuser"
    password = "123"
    response_register = client.post("/register", json={"username": username, "password": password})
    assert response_register.status_code == 204

    response_login = client.post("/login", json={"username": username, "password": password})
    assert response_login.status_code == 200
    assert "user_token" in response_login.json() #check if the received userdata is correct
    assert response_login.json()["username"] == username

    #FAILURE
    #400 = sent bad or disallowed data, 401 = wrong credentials, 404 = resource doesnt exist (put or delete something that isnt there), 422 = data doesnt match pydantic model
    response_register_twice = client.post("/register", json={"username": username, "password": password})
    assert response_register_twice.status_code == 400
    response_register_too_long = client.post("/register", json={"username": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "password": password})
    assert response_register_too_long.status_code == 422
    response_login_wrong = client.post("/login", json={"username": username, "password": "WRONGPASSWORD"})
    assert response_login_wrong.status_code == 401


#TEST TASK ROUTES
#Reusable fixture that registers + logs in a user and returns their Bearer header to be used in all task routes (see what is sent in frontend task route)
@pytest.fixture
def auth_headers():
    username = "testuser"
    password = "123"
    #register
    client.post("/register", json={"username": username, "password": password})
    #login
    response_login = client.post("/login", json={"username": username, "password": password})
    token = response_login.json()["user_token"]
    return {"Authorization": f"Bearer {token}"}



#THIS IS A HELPER FUNCTION, NOT A FIXTURE
def get_tasklist(headers):
    fetchlist_response = client.get("/tasks", headers = headers)
    assert fetchlist_response.status_code == 200
    return fetchlist_response.json() #.json() converts the HTTP response data into a Python list



#create 1 task > get the tasklist > edit that task > complete that task > delete that task
def test_task_cycle(auth_headers):
    #create a task first
    #no need to put "Content-Type": "application/json" in the headers cause TestClient automatically adds it to the headers once it sees json={}
    create_response = client.post("/tasks", headers=auth_headers, json={"title": "pet the cat", "description": "pet the cat so it is happy", "priority": 1})
    assert create_response.status_code == 200

    #get a list of tasks
    tasklist = get_tasklist(auth_headers)
    assert tasklist[0]["title"] == "pet the cat" 
    assert tasklist[0]["priority"] == 1

    #edit the task (first task_id created is always 1)
    edit_res = client.put("/tasks", headers=auth_headers, json={"title": "adopt a 2nd cat", "description": "cat needs a friend", "priority": 3, "task_id": 1})
    assert edit_res.status_code == 200
    #check if the edit saved by getting list again
    new_tasklist = get_tasklist(auth_headers)
    assert new_tasklist[0]["title"] == "adopt a 2nd cat" 
    
    #mark task completed (it starts as False)
    complete_res = client.put("/tasks/1", headers=auth_headers)
    #check if the task is now completed
    assert complete_res.status_code == 200
    assert complete_res.json()["completed"] == True
    
    #delete task
    delete_res = client.delete("/tasks/1", headers=auth_headers)
    #check if deleted
    assert delete_res.status_code == 204
    new_tasklist = get_tasklist(auth_headers)
    assert len(new_tasklist) == 0 #check if the tasklist is now empty after deleted the single task 

#MULTI USER SECURITY
@pytest.fixture
def auth_headers_A():
    username = "testuser_A"
    password = "123"
    #register
    client.post("/register", json={"username": username, "password": password})
    #login
    response_login = client.post("/login", json={"username": username, "password": password})
    token = response_login.json()["user_token"]
    return {"Authorization": f"Bearer {token}"}

@pytest.fixture
def auth_headers_B():
    username = "testuser_B"
    password = "123"
    #register
    client.post("/register", json={"username": username, "password": password})
    #login
    response_login = client.post("/login", json={"username": username, "password": password})
    token = response_login.json()["user_token"]
    return {"Authorization": f"Bearer {token}"}


def test_multiuser(auth_headers_A, auth_headers_B):
    #user A creates a task
    create_response = client.post("/tasks", headers=auth_headers_A, json={"title": "A's task", "description": "A wants to do this", "priority": 1})

    #User B should get [] (empty tasklist)
    fetchlist_response = client.get("/tasks", headers = auth_headers_B)
    assert fetchlist_response.json() == []

    #user B attempts to edit A's task without creating any task first (first task_id created is always 1)
    edit_res = client.put("/tasks", headers=auth_headers_B, json={"title": "A's task edit attempt", "description": "aaaaaaaa", "priority": 3, "task_id": 1})
    assert edit_res.status_code == 404

    #user B attempts to delete A's task
    delete_res = client.delete("/tasks/1", headers=auth_headers_B)
    assert delete_res.status_code == 404

#ACCOUNT SETTINGS AND DELETION
def test_account_lifecycle(auth_headers_A):
    #change A's password
    username = "testuser_A"
    new_password = "6767"
    change_password_res = client.put("/account/change_password", headers = auth_headers_A, json = {"password": "123", "new_password": new_password})
    assert change_password_res.status_code == 204

    #try to login with new password
    response_login= client.post("/login", json={"username": username, "password": new_password})
    assert response_login.status_code == 200
    new_token = response_login.json()["user_token"]
    new_auth_headers_A = {"Authorization": f"Bearer {new_token}"}

    #change A's display name
    change_display_res = client.put("/account/change_display_name", headers = new_auth_headers_A, json = {"password": new_password, "display_name": "Kurisutina"})
    assert change_display_res.status_code == 204
    #check if dispaly name changed correctly
    response_login = client.post("/login", json={"username": username, "password": new_password})
    assert response_login.json()["display_name"] == "Kurisutina"

    #create a task first
    create_response = client.post("/tasks", headers=new_auth_headers_A, json={"title": "delete account test", "description": "this task should be deleted", "priority": 1})
    assert create_response.status_code == 200

    #delete A's account
    delete_account_res = client.request("DELETE", "/account/delete_account", headers = new_auth_headers_A, json = {"password": new_password})
    assert delete_account_res.status_code == 204
    
    #check if account still exists by attempting to log in
    response_login= client.post("/login", json = {"username": username, "password": new_password})
    assert response_login.status_code == 401        

    #check if the request is rejected by get_current_user fn since the user no longer exists in the db
    fetchlist_response = client.get("/tasks", headers = auth_headers_A)
    assert fetchlist_response.status_code == 401 #this comes from get_current_user fn

    #check if any tasks were orphaned in the table after deleted the user
    conn = main.get_db()
    remaining_tasks = conn.execute("SELECT * FROM tasks WHERE user_id = 1").fetchall()
    conn.close()
    assert remaining_tasks == []