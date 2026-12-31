import { useState, useEffect } from 'react';

//for redirecting to task page after successful logging in
import { useNavigate } from "react-router-dom";

//get the url used by routes, can be changed in the file
import { BACKEND_URL } from "./config";

export default function LoginPage({ currentUser, setCurrentUser }){
    const navigate = useNavigate(); //for redirecting to task page after successful logging in, useNavigate() is a React hook

    //login/register credentials
    const [usernameInput, setUsernameInput] = useState("")
    const [passwordInput, setPasswordInput] = useState("")
    const [pageMessage, setPageMessage] = useState("")

    async function handleRegisterUser(){
        if (!usernameInput.trim() || !passwordInput.trim()){return;}
        //send to backend as a payload to register
        const response = await fetch(BACKEND_URL + "/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                username: usernameInput,
                password: passwordInput,
            }),
        });
        //save the response from backend
        if (response.ok) {
            setUsernameInput("");
            setPasswordInput("");
            //clear any existing local mem after registering so it doesnt autofill with another account
            localStorage.removeItem("currentUser");
            //update page message and ask them to login in again
            setPageMessage("Successfully created your account. Please log in.");
        }
        if (!response.ok) {setPageMessage("Failed to register your account.");}
    }

    async function handleLoginUser(e){
        e.preventDefault();
        if (!usernameInput.trim() || !passwordInput.trim()){return;}
        //send to backend as a payload to register
        const response = await fetch(BACKEND_URL + "/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                username: usernameInput,
                password: passwordInput,
            }),
        });

        //save the response from backend
        if (response.ok) {
            //the user id and username is in the response
            const newUserData = await response.json();
            //remember who is logged in
            setCurrentUser(newUserData);
            
            //save login credentials (user_id, username and optional display_name) into local storage as key:value pairs
            localStorage.setItem("currentUser", JSON.stringify(newUserData));
            setPageMessage("You are now logged in!");
            setUsernameInput("");
            setPasswordInput("");   
            //redirect to task page after successful login
            navigate("/");
        }
        if (!response.ok) {setPageMessage("Invalid login.");}
    }

    return(
        <main >
            <h2>LOGIN TO YOUR ACCOUNT</h2>
            <div>{pageMessage}</div>
            <form onSubmit={handleLoginUser}>
                <div>
                    Username: <input type="text" placeholder="username" value={usernameInput} onChange={(e) => setUsernameInput(e.target.value)} />
                </div>
                <div>
                    Password: <input type="password" value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} />
                </div>
                <button type="submit">Login</button>
                <button type="button" onClick={() => handleRegisterUser()}>Register</button>
            </form>
            <p>This site is a personal project, please do not use any usernames or passwords that can be used to access sensitive information.</p>
            <p>Please wait 30~ seconds for the first login/register upon visiting the site for the server to awaken, as it is hosted using Render's free tier.</p>
        </main>
    );
}

//for testing:
//username: cat
// PW: 123