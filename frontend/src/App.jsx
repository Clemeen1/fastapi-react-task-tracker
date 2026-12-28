import './App.css';
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import NavBar from './Layout.jsx';
import LoginPage from './LoginPage.jsx';
import TaskPage from './TaskPage.jsx';
import AccountPage from './AccountPage.jsx';
import { useState, useEffect } from 'react';

export default function App(){
  //store userId for currently logged in user
  const [currentUser, setCurrentUser] = useState(() => {
     //read the local storage first for any saved login information (saved in login page)
    try { //try catch incase saved login data is corrupted
      const savedUser = localStorage.getItem("currentUser");
      return savedUser ? JSON.parse(savedUser) : null;
    } 
    catch {
      return null;
    }
  })

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<NavBar currentUser={currentUser} setCurrentUser={setCurrentUser}/>}>
          <Route path = "/login" element={<LoginPage currentUser={currentUser} setCurrentUser={setCurrentUser} />} />
          <Route path = "/" element={
            currentUser ? <TaskPage currentUser={currentUser} setCurrentUser={setCurrentUser}/> : <Navigate to = "/login" replace />
          }/>
          <Route path = "/account" element={
            currentUser ? <AccountPage currentUser={currentUser} setCurrentUser={setCurrentUser} /> : <Navigate to = "/login" replace />
          }/>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}