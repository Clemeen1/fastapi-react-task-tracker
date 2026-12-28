import { useState, useEffect } from 'react';

//get the url used by routes, can be changed in the file
import { BACKEND_URL } from "./config";

export default function Account({currentUser, setCurrentUser}){

    
    //for changing password
    const [currentPasswordInput, setCurrentPasswordInput] = useState("");
    const [newPasswordInput, setNewPasswordInput] = useState("");

    //for setting a displayName
    const[displayNameInput,setDisplayNameInput]=useState("");
    const[displayNamePasswordInput,setDisplayNamePasswordInput]=useState("");
    
    //for deleting account
    const[deleteAccountPasswordInput, setDeleteAccountPasswordInput]=useState("");

    const[pageMessage,setPageMessage]=useState("");
    
    //store token of logged in user
    const userToken = currentUser?.user_token;

    async function handleChangePassword(e){
        e.preventDefault(); // Stop form from refreshing the page
        if (!currentPasswordInput.trim() || !newPasswordInput.trim()){
            setPageMessage("Please enter all fields.");
            return;
        }
        //send in the usertoken and password to check and the new password
        const response = await fetch(BACKEND_URL + "/account/change_password", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify({
                password: currentPasswordInput,
                new_password: newPasswordInput
            }),
        });

        if (response.ok) {
            //update the page and clear inputs if successful
            setPageMessage("Password changed successfully!");
            setCurrentPasswordInput("");
            setNewPasswordInput("");

            //force logout, clear any existing userdata on local memory, it will redirect to login page
            localStorage.removeItem("currentUser");
            setCurrentUser(null);
        }
        if (!response.ok) {
            const errorData = await response.json();
            setPageMessage(errorData.detail);
        }
    }

    async function handleChangeDisplayName(){
        if (!displayNameInput.trim() || !displayNamePasswordInput.trim()){
            setPageMessage("Please enter all fields.");
            return;
        }

        //send in the usertoken and password to check and the new display_name
        const response = await fetch(BACKEND_URL + "/account/change_display_name", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify({
                password: displayNamePasswordInput,
                display_name: displayNameInput
            }),
        });

        if (response.ok) {
            //update the page and clear inputs if successful
            const updatedUser = {...currentUser, display_name: displayNameInput};
            setCurrentUser(updatedUser);

            localStorage.setItem("currentUser", JSON.stringify(updatedUser));
            setPageMessage("Sucessfully changed your display name!");
            setDisplayNameInput("");
            setDisplayNamePasswordInput("");
        }
        if (!response.ok) {
            const errorData = await response.json();
            setPageMessage(errorData.detail);
        }
    }

    async function handleDeleteAccount(){
        if (!deleteAccountPasswordInput.trim()){
            setPageMessage("Please enter your password in order to delete your account.");
            return;
        }
        //send in the usertoken and password to check
        const response = await fetch(BACKEND_URL + "/account/delete_account", {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify({
                password: deleteAccountPasswordInput,
            }),
        });
        if (response.ok) {
            //clear any existing userdata on local memory, it will logout and redirect to login page
            localStorage.removeItem("currentUser");
            setCurrentUser(null);
        }
        if (!response.ok) {
            const errorData = await response.json();
            setDeleteAccountPasswordInput("");
            setPageMessage(errorData.detail);
        }
    }

    return(
        <div>
            <h2>CHANGE YOUR PASSWORD</h2>
            <form onSubmit={handleChangePassword}>
                <input type="password" placeholder="Current Password" 
                value={currentPasswordInput} 
                onChange={(e) => setCurrentPasswordInput(e.target.value)} 
                />
                <input type="password" placeholder="New Password" 
                value={newPasswordInput} 
                onChange={(e) => setNewPasswordInput(e.target.value)} 
                />
                <button type="submit">Change Password</button>
            </form>
            
            <h2>SET A DISPLAY NAME</h2>
            <div>Current display name: {currentUser?.display_name || "None"}</div>
            <input placeholder="Display Name" value={displayNameInput} onChange={(e) => setDisplayNameInput(e.target.value)} />
            <input type="password" value = {displayNamePasswordInput} onChange={(e) => setDisplayNamePasswordInput(e.target.value)} />
            <button type ="button" onClick = {() => {handleChangeDisplayName()}}>Change Display Name</button>
            <div>{pageMessage}</div>

            <h2>DELETE YOUR ACCOUNT</h2>
            <input type="password" value = {deleteAccountPasswordInput} onChange={(e) => setDeleteAccountPasswordInput(e.target.value)} />
            <button type ="button" onClick = {() => {handleDeleteAccount()}}>Delete Account</button>
        </div>
    );
}