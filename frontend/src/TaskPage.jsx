import { useState, useEffect } from 'react';

//get the url used by routes, can be changed in the file
import { BACKEND_URL } from "./config";

export default function TaskPage({currentUser, setCurrentUser}){
    //list of tasks
    const [taskList, setTaskList] = useState([]);

    //form input states
    const [taskTitleInput, setTaskTitleInput] = useState("")
    const [taskDescInput, setTaskDescInput] = useState("")
    const [taskPriorityInput, setTaskPriorityInput] = useState("5")
    const [pageMessage, setPageMessage] = useState("")

    //editting task states
    const [editingTaskId, setEditingTaskId] = useState(null)
    const [editingTaskInput, setEditingTaskInput] = useState("")
    const [editingTaskDescInput, setEditingTaskDescInput] = useState("")
    const [editingTaskPriorityInput, setEditingTaskPriorityInput] = useState("")

    //dragging tasks to reorder
    const [draggedIndex, setDraggedIndex] = useState(null)

    //accordions open
    const [expandedTaskIds, setExpandedTaskIds] = useState([])

    //task filters
    const [filterTitleInput, setFilterTitleInput] = useState("")
    const [filterPriorityInput, setFilterPriorityInput] = useState("")
    const [filterCompletedInput, setFilterCompletedInput] = useState("")
    
    //sort table
    const [sortBy, setSortBy] = useState("")

    //store the currently logged in user's token string that was given on login
    const userToken = currentUser?.user_token; //the ? is optional chaining so it doesnt crash if currentUser is null
 
    //FETCH LIST of tasks on page load if a user is logged in
    useEffect(() => {
        if (!userToken) return; //dont fetch if not logged in

        async function fetchTasks() {
            const response = await fetch(`${BACKEND_URL}/tasks`, {
                headers: {
                    "Authorization": `Bearer ${userToken}` //send the user token inside the headers object of the React fetch call.
                }
            });
            if (response.ok) {
                const data = await response.json();
                setTaskList(data);
            }
        }
        fetchTasks();
    }, [currentUser]); //<-- reruns if currentUser changes

    //CREATE TASK
    async function handleSubmitTask(e) {
        e.preventDefault(); // Stop form from refreshing the page
        if (!taskTitleInput.trim()) return;
        let description = String(taskDescInput);
        if (!taskDescInput.trim()) {
            description = "Describe your task here!";
        }

        //send the new task to backend to be added to database
        const response = await fetch(BACKEND_URL + "/tasks", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify({
                title: taskTitleInput,
                description: description,
                priority: Number(taskPriorityInput),
            }),
        });
        //save the response from backend as a variable
        if (response.ok) {
            const createdTask = await response.json();
            //add it to the taskList
            setTaskList([...taskList, createdTask]);
            //reset inputs afterwards
            setTaskTitleInput("");
            setTaskDescInput("");
            setTaskPriorityInput("5");
            handleClearFilters(); //clear active filters so user sees their new task
        }
    }

    //DELETE TASK
    async function handleDeleteTask(taskId){
        //save a taskList backup for roll back if failed to delete
        const taskListBackup = taskList;
        //update the UI first (optimistic)
            //update taskList using .filter() to remove the task that matches taskId
            setTaskList(taskList.filter((task) => task.task_id !== taskId));
        
        //send the request
        const response = await fetch(`${BACKEND_URL}/tasks/${taskId}`, {
            method: "DELETE", 
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
        });

        //rollback and display message if it failed to delete
        if (!response.ok) {
            const deleteResponse = await response.json();
            setTaskList(taskListBackup);
            setPageMessage(deleteResponse.message);
        }
    }

    //TOGGLE COMPLETE TASK
    async function handleToggleTask(taskId){
        const taskListBackup = taskList;
        //loop through tasklist, for each task return the new updated task if the task ids match, if not, return the same task
        setTaskList(taskList.map((task) => (task.task_id === taskId? {...task, completed: !task.completed} : task)));

        const response = await fetch(`${BACKEND_URL}/tasks/${taskId}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
        });
        if (!response.ok) {
            //revert back to the old tasklist if it failed
            setTaskList(taskListBackup);
        }
    }

    //EDIT TASK: #1 set the task ID and prefill with the original taskTitle
    function handleEditTask(taskId, taskTitle, taskDesc, taskPriority){
        setEditingTaskId(taskId);
        setEditingTaskInput(taskTitle);
        setEditingTaskDescInput(taskDesc);
        setEditingTaskPriorityInput(taskPriority);
        
        //expand the task thats being edited if its not already expanded
        if (!expandedTaskIds.includes(taskId)){
            const copy = [...expandedTaskIds, taskId] //add the task
            setExpandedTaskIds(copy);
        }
    }

    //EDIT TASK: #2 Submit the edited task (uses optimistic UI update pattern to solve noticeable delay)
    async function handleSaveEditTask(overridePriority = editingTaskPriorityInput){
        if (!editingTaskInput.trim() || !overridePriority) return;

        //save the previous tasklist first
        const taskListBackup = taskList;
        const tempEditedTaskId = editingTaskId;
        const tempEditedTaskTitle = editingTaskInput;
        const tempEditedTaskDesc = editingTaskDescInput;
        //writing it like this because of stale value bug from handleSaveEditTask being called in the same onChange render, causing the handler to keep using old value instead of new one
        const tempEditedTaskPriority = overridePriority;
        //reset the inputs
        setEditingTaskId(null);
        setEditingTaskInput("");
        setEditingTaskDescInput("");
        setEditingTaskPriorityInput("");

        //update tasklist immediately, loop through tasklist, for each task change it to be the editedtask if the id matches, else, leave it as it is
        setTaskList(taskList.map((task) => 
            ( task.task_id === tempEditedTaskId ? {...task, title: tempEditedTaskTitle, description: tempEditedTaskDesc, priority: tempEditedTaskPriority} : task)));
        
        //send to backend, update table with new title using taskId
        const response = await fetch(BACKEND_URL + "/tasks", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify({
                title: tempEditedTaskTitle,
                description: String(tempEditedTaskDesc),
                priority: Number(tempEditedTaskPriority),
                task_id: Number(tempEditedTaskId)
            }),
        });

        //revert if it failed to update the table
        if (!response.ok) {
            setEditingTaskId(tempEditedTaskId);
            setEditingTaskInput(tempEditedTaskTitle);
            setEditingTaskDescInput(tempEditedTaskDesc);
            setEditingTaskPriorityInput(tempEditedTaskPriority);
            setTaskList(taskListBackup);
            setPageMessage("Failed to edit your task");
        }
    }

    //(THIS WAS REMOVED FROM THE PAGE) reorder task by clicking arrow buttons (optimistic)
    async function handleClickReorderTask(index, direction){
        let targetIndex;
        if (direction === "up"){
            targetIndex = index - 1;
        } else {
            targetIndex = index + 1;
        }
        if (targetIndex < 0 || targetIndex >= taskList.length) return;

        const taskListBackup = taskList;
        const reorderedTaskList = [...taskList];
        //array destructuring assignment to order the 2 tasks
        [reorderedTaskList[index], reorderedTaskList[targetIndex]] = [reorderedTaskList[targetIndex], reorderedTaskList[index]];
        setTaskList(reorderedTaskList);
        //extract the reordered ids
        const reorderedIds = reorderedTaskList.map((task) => task.task_id);
        //update the table with the new id sequence
        const response = await fetch(BACKEND_URL + "/tasks/reorder", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify(reorderedIds),
        });
        //revert the tasklist if it failed to update the table
        if (!response.ok) {
            setTaskList(taskListBackup);
            setPageMessage("Failed to reorder tasks");
        }
    }

    //REORDER TASK drag n Drop hover, changes UI only, does not actually reorder until you drop (optimistic)
    function handleReorderTaskDrag(e, targetIndex){
        e.preventDefault();
        if (targetIndex === draggedIndex || draggedIndex === null){ ; return; }
        const reorderedTaskList = [...taskList];

        //remove the dragged item from the list
        const draggedTask = reorderedTaskList.splice(draggedIndex, 1);
        setDraggedIndex(targetIndex);
        //slot it back in the new order
        reorderedTaskList.splice(targetIndex, 0, draggedTask[0])
        setTaskList(reorderedTaskList);
    }
    //REORDER TASK after dropping dragged task (optimistic)
    async function handleReorderTaskDrop(){
        if (draggedIndex === null){ setDraggedIndex(null); return; }
        const taskListBackup = taskList;

        //extract the already reordered ids from drag
        const reorderedIds = taskList.map((task) => task.task_id);

        //update the table with the new id sequence
        const response = await fetch(`${BACKEND_URL}/tasks/reorder`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${userToken}`
            },
            body: JSON.stringify(reorderedIds),
        });
        //revert the tasklist if it failed to update the table
        if (!response.ok) {
            setTaskList(taskListBackup);
            setPageMessage("Failed to reorder tasks");
        }
    }

    function handleExpandTask(taskId){
        if (expandedTaskIds.includes(taskId)){
            const copy = expandedTaskIds.filter((id) => id !== taskId); //remove the task
            setExpandedTaskIds(copy);   
        }
        else{
            const copy = [...expandedTaskIds, taskId] //add the task
            setExpandedTaskIds(copy);   
        }
    }


    //clear active filters when you click clear button or add a new task
    function handleClearFilters(){
        setFilterTitleInput("");
        setFilterPriorityInput("");
        setFilterCompletedInput("");
    }


    //filters out the tasklist received from backend, to display based on user set filters
    const visibleTaskList = taskList.filter((task) => {
        //return false for a task if the title doesnt match the filter
        const titleFilter = filterTitleInput.trim().toLowerCase();
        if (titleFilter && !task.title.toLowerCase().includes(titleFilter)){
            return false;
        }
        //return false for a task if priority doesnt match the filter
        if (filterPriorityInput && task.priority !== Number(filterPriorityInput)){
            return false;
        }
        //return false for a task if completed doesnt match the filter
        //writing it like this to get around javascript quirk where string "false" is a truthy value
        if (filterCompletedInput !== "" && Boolean(task.completed) !== (filterCompletedInput === "true")) {
            return false;
        }
        //only include a task in the visibleTasksList if all the filters match
        return true;
    });


    //TASK SORTING LOGIC
    const sortedVisibleTaskList = [...visibleTaskList];
    //use .sort to mutate the list
    if (sortBy){
        sortedVisibleTaskList.sort((a, b) => {
            if (sortBy === "ascendingTitle"){
                return a.title.localeCompare(b.title);
            }
            if (sortBy === "descendingTitle"){
                return b.title.localeCompare(a.title);
            }
            let priorityDifference = 0;
            if (sortBy === "ascendingPriority"){
                return a.priority - b.priority;
            }
            if (sortBy === "descendingPriority"){
                return b.priority - a.priority;
            }
        });
    }

    return (
        <div>
            <h1>{currentUser? `${currentUser.display_name}'s ` : "Your " }Task List</h1>
            <div className='section-container'>
                <h2>Create a New Task: </h2>
                <form onSubmit={handleSubmitTask} className="create-task-form">
                    <input type="text" placeholder="Title" 
                        value={taskTitleInput} 
                        onChange={(e) => setTaskTitleInput(e.target.value)} 
                    />
                    <textarea type="text" placeholder="Description" 
                    value={taskDescInput} 
                    onChange={(e) => setTaskDescInput(e.target.value)} 
                    />
                    <select value={taskPriorityInput} onChange={(e) => setTaskPriorityInput(e.target.value)}>
                        <option value="1">1 (Urgent)</option>
                        <option value="2">2 (High)</option>
                        <option value="3">3 (Medium)</option>
                        <option value="4">4 (Low)</option>
                        <option value="5">5 (Lowest)</option>
                    </select>
                    <button type="submit">Create Task</button>
                </form>
            </div>

            <div className='section-container'>
                <h2>Task List:</h2>
                {sortedVisibleTaskList.length === 0 ? <div>{filterTitleInput || filterCompletedInput || filterPriorityInput ? "No Tasks Matching Your Filter" : "No Tasks currently. Add one above!"}</div> :
                    <ul>
                        {sortedVisibleTaskList.map((task, index) => (
                            <li
                                key={task.task_id} 
                                className={`task-item ${index === draggedIndex ? "dragging" : ""}`} 
                                draggable = {task.task_id !== editingTaskId}
                                onDragStart={() => setDraggedIndex(index)} 
                                onDragOver={(e) => handleReorderTaskDrag(e, index)} 
                                onDrop={() => handleReorderTaskDrop()} 
                                onDragEnd={() => setDraggedIndex(null)}
                            >
                                {task.task_id === editingTaskId ? 
                                    <div>
                                        <input 
                                            value={editingTaskInput} 
                                            onChange={(e) => setEditingTaskInput(e.target.value)} 
                                            autoFocus 
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {handleSaveEditTask();}
                                                else if (e.key === "Escape") {setEditingTaskId(null);}
                                            }}
                                        />
                                        <button type="button" onClick={() => {handleSaveEditTask()}}>Submit</button>
                                    </div> :
                                    <span onClick ={() => {handleExpandTask(task.task_id)}} 
                                    className={`task-title ${task.completed ? "completed" : ""}`}> 
                                        {task.title}
                                    </span>
                                }
                                <div className={`task-priority p${task.priority} ${task.completed ? "completed" : ""}`}>
                                    {task.task_id === editingTaskId ? 
                                        <><select
                                                value={editingTaskPriorityInput} 
                                                onChange={(e) => {
                                                    const newPriority = Number(e.target.value);
                                                    setEditingTaskPriorityInput(newPriority);
                                                    handleSaveEditTask(newPriority);
                                                }}
                                                >
                                                <option value="1">1 (Urgent)</option>
                                                <option value="2">2 (High)</option>
                                                <option value="3">3 (Medium)</option>
                                                <option value="4">4 (Low)</option>
                                                <option value="5">5 (Lowest)</option>
                                            </select></> 
                                    : task.priority}
                                </div>
                                
                                <div className="task-actions">
                                     {task.task_id === editingTaskId ? "" : <button type="button" onClick={() => {handleExpandTask(task.task_id)}}>{expandedTaskIds.includes(task.task_id) ? "▲" : "▼"}</button>}
                                    {task.task_id === editingTaskId ? "" : <button type="button" onClick={() => handleEditTask(task.task_id, task.title, task.description, task.priority)}>Edit</button>}
                                    <button type="button" onClick={() => handleDeleteTask(task.task_id)}>Delete</button>
                                </div>
                                <input type="checkbox" className="task-checkbox" checked={task.completed} onChange={() => handleToggleTask(task.task_id)}/>
                                
                                {task.task_id === editingTaskId ? 
                                    <>
                                        <input 
                                            value={editingTaskDescInput} 
                                            onChange={(e) => setEditingTaskDescInput(e.target.value)} 
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter"){handleSaveEditTask();} 
                                                else if (e.key === "Escape") {setEditingTaskId(null);}
                                            }}
                                        />
                                    </> : <>{expandedTaskIds.includes(task.task_id) ? <div className="task-expanded">{task.description}</div> : ""}</>
                                }
                            </li>
                        ))}
                    </ul>
                }
            </div>
            
            <div className='section-container'>
                <div className="filters-bar">
                    <h3>Filters:</h3>
                    <input type="text" placeholder="Title" value={filterTitleInput} onChange={(e) => setFilterTitleInput(e.target.value)}/>
                    <select
                        value={filterPriorityInput}
                        onChange={(e) => setFilterPriorityInput(e.target.value)}
                        >
                        <option value="">All Priority</option>
                        <option value="1">1 (Urgent)</option>
                        <option value="2">2 (High)</option>
                        <option value="3">3 (Medium)</option>
                        <option value="4">4 (Low)</option>
                        <option value="5">5 (Lowest)</option>
                    </select>
                    
                    <select
                        value={filterCompletedInput}
                        onChange={(e) => setFilterCompletedInput(e.target.value)}
                        >
                        <option value="">All Completion</option>
                        <option value="true">Completed Only</option>
                        <option value="false">Uncompleted Only</option>
                    </select>
                    <button type="button" onClick={() => handleClearFilters()}>Clear Filters</button>
                </div>
                <div className="filters-bar">
                    <h3>Sorting:</h3>
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        >
                        <option value="">No Sort</option>
                        <option value="ascendingTitle">A - Z</option>
                        <option value="descendingTitle">Z - A</option>
                        <option value="ascendingPriority">Priority High to Low</option>
                        <option value="descendingPriority">Priority Low to High</option>
                    </select>
                </div>
            </div>
            
            <div>{pageMessage ? `Notification: ${pageMessage}` : ""}</div>
        
        </div>
    );
}