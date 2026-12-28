import { Link, NavLink, Outlet } from "react-router-dom";

export default function NavBar({currentUser, setCurrentUser}){
    
    //LOGOUT EVENT HANDLER
    function handleLogout(){
        setCurrentUser(null);
        //wipe saved login information on local storage
        localStorage.removeItem("currentUser");
    }

    return(
        <>
            <nav className="navbar">
                <span className="nav-brand">
                    Task Tracker (this app is a WIP)
                </span>
                <div className="navbar-links">
                    {currentUser ? (
                        <>
                            <NavLink to="/" end>Task Page</NavLink>
                            <NavLink to="/account" className="nav-link" end>Account</NavLink> 
                            <button type="button" className="logout-btn" onClick={() => handleLogout()}>Logout</button>
                        </> 
                    ) : (
                        <NavLink to="/login" className="nav-link" end>Login</NavLink> 
                    )}
                </div>
            </nav>

            <main className="app-container">
                <Outlet />
            </main>
        </>
    );
}