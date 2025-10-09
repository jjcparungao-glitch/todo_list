import { Post, Get, Put, Delete } from "./api.js";
import { showToast } from "./toast.js";

// Global state
let activeTask = null;
let remainingSeconds = 0;
let timerInterval = null;
let selectedTaskId = null;
let tasks = [];
// Elements
document.addEventListener("DOMContentLoaded", () => {
  // --- Sidebar functionality ---
  const sidebar = document.getElementById("sidebar");
  const enlargeBtn = document.getElementById("expand-sidebar");
  const minimizeBtn = document.getElementById("collapse-sidebar");
  const sidebarTitle = document.getElementById("sidebartitle");
  const sections = document.querySelectorAll("main section");
  const mainContent = document.getElementById("main-content");
  const navButtons = document.querySelectorAll(".sidebar-btn");
  // Mobile menu elements
  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const mobileMenu = document.getElementById("mobile-menu");
  const mobileNavButtons = document.querySelectorAll(".mobile-nav-btn");

  // Toggle mobile menu
  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener("click", () => {
      mobileMenu.classList.toggle("visible");
      mobileMenu.classList.toggle("hidden");
    });
  }

  // Mobile nav buttons functionality
  mobileNavButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.target;

      // Hide mobile menu after selection on small screens
      mobileMenu.classList.add("hidden");
      mobileMenu.classList.remove("visible");

      // Show selected section
      sections.forEach((section) => section.classList.add("hidden"));
      const targetSection = document.getElementById(targetId);
      if (targetSection) targetSection.classList.remove("hidden");

      // Highlight selected button in mobile nav
      mobileNavButtons.forEach((btn) =>
        btn.classList.remove("bg-gray-200", "text-red-700", "font-semibold")
      );
      button.classList.add("bg-gray-200", "text-red-700", "font-semibold");

      // Also update the desktop sidebar selection
      navButtons.forEach((btn) => {
        if (btn.dataset.target === targetId) {
          btn.classList.add("bg-gray-200", "text-red-700", "font-semibold");
        } else {
          btn.classList.remove("bg-gray-200", "text-red-700", "font-semibold");
        }
      });
    });
  });

  // Sidebar collapse/expand
  enlargeBtn.addEventListener("click", () => {
    sidebar.classList.add("sidebar-collapsed");
    mainContent.classList.add("main-collapsed");
    enlargeBtn.classList.add("hidden");
    minimizeBtn.classList.remove("hidden");
    sidebarTitle.classList.add("opacity-0", "scale-0", "hidden");
  });

  minimizeBtn.addEventListener("click", () => {
    sidebar.classList.remove("sidebar-collapsed");
    mainContent.classList.remove("main-collapsed");
    minimizeBtn.classList.add("hidden");
    enlargeBtn.classList.remove("hidden");
    sidebarTitle.classList.remove("opacity-0", "scale-0", "hidden");
  });

  // --- Default Dashboard View ---
  const dashboardButton = document.getElementById("dashboard-btn");
  const dashboardSection = document.getElementById("dashboard");
  if (dashboardButton && dashboardSection) {
    dashboardButton.classList.add(
      "bg-gray-200",
      "text-red-700",
      "font-semibold"
    );
    dashboardSection.classList.remove("hidden");
  }
  // --- Navigation buttons ---
  navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.target;

      sections.forEach((section) => section.classList.add("hidden"));
      const targetSection = document.getElementById(targetId);
      if (targetSection) targetSection.classList.remove("hidden");

      navButtons.forEach((btn) =>
        btn.classList.remove("bg-gray-200", "text-red-700", "font-semibold")
      );
      button.classList.add("bg-gray-200", "text-red-700", "font-semibold");
    });
  });

  // ===== LOGOUT =====
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".logout-btn");
    if (!btn) return;

    e.preventDefault();
    btn.disabled = true;

    try {
      await Post("/auth/logout");
      showToast("Logged out successfully", "success");
      setTimeout(() => window.location.replace("/login"), 800);
    } catch (err) {
      const msg = err?.response?.data?.message || "Logout failed";
      showToast(msg, "error");
      btn.disabled = false;
    }
  });
  //TASK MANAGEMENT ELEMENTS
  const taskTableBody = document.getElementById("task-table-body");
  const emptyTaskState = document.getElementById("emptyTaskState");
  const taskModal = document.getElementById("task-modal");
  const taskForm = document.getElementById("task-form");
  const taskModalTitle = document.getElementById("task-modal-title");
  const deleteModal = document.getElementById("delete-modal");
  const openAddTaskBtn = document.getElementById("open-add-task");
  const closeTaskModalBtn = document.getElementById("close-task-modal");
  const cancelDeleteBtn = document.getElementById("cancel-delete");
  const confirmDeleteBtn = document.getElementById("confirm-delete");

  // Initial load of tasks and active task
  fetchActiveTasks();
  fetchTasks();

  // Enhanced formatTime function
  function formatTime(seconds) {
    // Convert to number and handle invalid inputs
    seconds = parseInt(seconds, 10);

    if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) {
      console.error("Invalid time value:", seconds);
      return "00:00";
    }

    // No maximum limit
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");

    // Format minutes with at least 2 digits
    const formattedMinutes = m.toString().padStart(2, "0");

    return `${formattedMinutes}:${s}`;
  }

  // Update timer display
  function updateTimerDisplay() {
    const timerDisplay = document.getElementById("timer-display");
    if (timerDisplay) {
      timerDisplay.textContent = formatTime(remainingSeconds);
    }
  }

  // Run countdown
  function runTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if (remainingSeconds <= 0) {
        clearInterval(timerInterval);
        remainingSeconds = 0;
        updateTimerDisplay();
        swapButtonVisibility("completed");
        return;
      }
      remainingSeconds--;
      updateTimerDisplay();
    }, 1000);
  }

  // Swap buttons based on state
  function swapButtonVisibility(state) {
    const startBtn = document.getElementById("start-btn");
    const pauseBtn = document.getElementById("pause-btn");
    const resumeBtn = document.getElementById("resume-btn");
    const stopBtn = document.getElementById("stop-btn");

    if (!startBtn || !pauseBtn || !resumeBtn || !stopBtn) return;

    startBtn.classList.add("hidden");
    pauseBtn.classList.add("hidden");
    resumeBtn.classList.add("hidden");
    stopBtn.classList.add("hidden");

    switch (state) {
      case "start":
        startBtn.classList.remove("hidden");
        break;
      case "in-progress":
        pauseBtn.classList.remove("hidden");
        stopBtn.classList.remove("hidden");
        break;
      case "paused":
        resumeBtn.classList.remove("hidden");
        stopBtn.classList.remove("hidden");
        break;
      case "completed":
        // Optionally, allow restarting the same task
        startBtn.classList.remove("hidden");
        break;
    }
  }

  // Handle task selection
  function handleTaskSelection(taskId) {
    const task = tasks.find((t) => t.id == taskId);
    if (!task) return;

    console.log("Selected task:", task);

    // Set active task
    activeTask = task;

    // Calculate time correctly based on status
    if (task.status === "in-progress" && task.start_time) {
      // For in-progress tasks: calculate based on elapsed time since start
      const elapsedSeconds = calculateElapsedSeconds(task.start_time);
      const totalSeconds = task.allocated_time * 60;
      remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
    } else if (task.status === "paused") {
      // For paused tasks: use the stored remaining_time directly
      remainingSeconds = parseInt(task.remaining_time, 10) || 0;
    } else {
      // For pending tasks: use allocated_time converted to seconds
      remainingSeconds = task.allocated_time * 60;
    }

    updateTimerDisplay();

    // Update UI based on status
    if (task.status === "in-progress") {
      swapButtonVisibility("in-progress");
      runTimer();
    } else if (task.status === "paused") {
      swapButtonVisibility("paused");
    } else {
      swapButtonVisibility("start");
    }
  }

  // Set up task card click handlers
  function setupTaskCardListeners() {
    document.querySelectorAll(".task-card").forEach((card) => {
      card.addEventListener("click", () => {
        const checkbox = card.querySelector(".task-checkbox");
        const checkIcon = card.querySelector(".checkmark i");

        // Deselect all others
        document.querySelectorAll(".task-card").forEach((c) => {
          const cb = c.querySelector(".task-checkbox");
          const ci = c.querySelector(".checkmark i");
          if (cb) cb.checked = false;
          if (ci) ci.classList.add("hidden");
        });

        // Select current
        checkbox.checked = true;
        checkIcon.classList.remove("hidden");

        handleTaskSelection(checkbox.dataset.taskId);
      });
    });
  }

  // Button handlers
  document.getElementById("start-btn").onclick = async () => {
    if (!activeTask) return showToast("Select a task first", "error");

    try {
      await startTaskTimer(activeTask.id);
      swapButtonVisibility("in-progress");
      runTimer();
      activeTask.status = "in-progress";
    } catch (error) {
      showToast("Failed to start task", "error");
      console.error(error);
    }
  };
  // API FUNCTIONS
  async function createTask(taskData) {
    try {
      const res = await Post("/users/create", taskData);
      console.log(res);
      if (res.success) {
        showToast("Task created successfully", "success");
        fetchTasks();
        closeTaskModal();
      } else {
        showToast(res.message || "Failed to create task", "error");
      }
    } catch (error) {
      const msg = error?.response?.data?.message || "Failed to create task";
      showToast(msg, "error");
    }
  }

  async function updateTask(taskId, taskData) {
    try {
      const res = await Put(`/users/edit/${taskId}`, taskData);
      if (res.success) {
        showToast("Task updated successfully", "success");
        fetchTasks();
        closeTaskModal();
      } else {
        showToast(res.message || "Failed to update task", "error");
      }
    } catch (error) {
      const msg = error?.response?.data?.message || "Failed to update task";
      showToast(msg, "error");
    }
  }

  async function deleteTask() {
    if (!selectedTaskId) return;

    try {
      const res = await Delete(`/users/delete/${selectedTaskId}`);
      if (res.success) {
        showToast("Task deleted successfully", "success");
        fetchTasks();
        closeDeleteModal();
      } else {
        showToast(res.message || "Failed to delete task", "error");
      }
    } catch (error) {
      const msg = error?.response?.data?.message || "Failed to delete task";
      showToast(msg, "error");
    }
  }
  // TIMER API FUNCTIONS
  async function startTaskTimer(taskId) {
    try {
      console.log(`Starting task ID: ${taskId}`); // Log task ID
      const res = await Put(`/users/start/${taskId}`);
      if (res.success) {
        showToast("Task timer started", "success");
        fetchTasks();
      } else {
        showToast(res.message || "Failed to start task timer", "error");
        console.log(res);
      }
    } catch (error) {
      console.error("Full error details:", error.response?.data || error);
      const msg =
        error?.response?.data?.message || "Failed to start task timer";
      showToast(msg, "error");
    }
  }

  async function pauseTaskTimer(taskId) {
    try {
      const res = await Put(`/users/pause/${taskId}`, {
        remaining_time: remainingSeconds,
      });

      if (res.success) {
        showToast("Task timer paused", "success");
        fetchTasks();
      } else {
        showToast(res.message || "Failed to pause task timer", "error");
        console.log(res);
      }
    } catch (error) {
      const msg =
        error?.response?.data?.message || "Failed to pause task timer";
      showToast(msg, "error");
    }
  }

  async function resumeTaskTimer(taskId) {
    try {
      // Send the current remaining time when resuming
      const res = await Put(`/users/resume/${taskId}`, {
        remaining_time: remainingSeconds,
      });

      if (res.success) {
        showToast("Task timer resumed", "success");
        fetchTasks();
      } else {
        showToast(res.message || "Failed to resume task timer", "error");
        console.log(res);
      }
    } catch (error) {
      const msg =
        error?.response?.data?.message || "Failed to resume task timer";
      showToast(msg, "error");
    }
  }

  async function stopTaskTimer(taskId) {
    try {
      const res = await Put(`/users/stop/${taskId}`, {
        remaining_time: remainingSeconds,
      });

      if (res.success) {
        showToast("Task timer stopped", "success");
        fetchTasks();
      } else {
        showToast(res.message || "Failed to stop task timer", "error");
        console.log(res);
      }
    } catch (error) {
      const msg = error?.response?.data?.message || "Failed to stop task timer";
      showToast(msg, "error");
    }
  }

  document.getElementById("pause-btn").onclick = async () => {
    if (!activeTask) return;

    try {
      clearInterval(timerInterval);
      await pauseTaskTimer(activeTask.id, remainingSeconds);
      swapButtonVisibility("paused");
      activeTask.status = "paused";
    } catch (error) {
      showToast("Failed to pause task", "error");
    }
  };

  document.getElementById("resume-btn").onclick = async () => {
    if (!activeTask) return;

    try {
      await resumeTaskTimer(activeTask.id);
      swapButtonVisibility("in-progress");
      runTimer();
      activeTask.status = "in-progress";
    } catch (error) {
      showToast("Failed to resume task", "error");
    }
  };

  document.getElementById("stop-btn").onclick = async () => {
    if (!activeTask) return;

    try {
      clearInterval(timerInterval);
      await stopTaskTimer(activeTask.id);
      remainingSeconds = 0;
      updateTimerDisplay();
      swapButtonVisibility("completed");
      fetchTasks(); // Refresh task list
      activeTask = null;
    } catch (error) {
      showToast("Failed to complete task", "error");
    }
  };

  // API OPERATIONS

  async function fetchActiveTasks() {
    try {
      const res = await Get("/users/active");
      console.log("Active task response:", res);

      if (res.success && res.task) {
        // We have an active task
        activeTask = res.task;

        // Ensure numeric values
        activeTask.allocated_time =
          parseInt(activeTask.allocated_time, 10) || 0;
        activeTask.remaining_time =
          parseInt(activeTask.remaining_time, 10) || 0;

        console.log("Active task found:", activeTask);

        if (activeTask.status === "in-progress") {
          // FIXED: Use stored remaining_time instead of allocated_time for resumed tasks
          // Calculate how much time has elapsed since the task was last resumed
          const elapsedSeconds = calculateElapsedSeconds(activeTask.start_time);

          // Start from the remaining_time that was saved, not the full allocated time
          remainingSeconds = Math.max(
            0,
            activeTask.remaining_time - elapsedSeconds
          );

          console.log(
            `In-progress task: remaining=${activeTask.remaining_time}s, elapsed=${elapsedSeconds}s, final=${remainingSeconds}s`
          );

          // Update UI
          updateTimerDisplay();
          swapButtonVisibility("in-progress");
          runTimer(); // Auto-start timer for in-progress tasks
          showToast("Active task resumed", "success");
        } else if (activeTask.status === "paused") {
          // For paused tasks, use the stored remaining_time directly
          remainingSeconds = activeTask.remaining_time;
          console.log(`Paused task: remaining=${remainingSeconds}s`);

          updateTimerDisplay();
          swapButtonVisibility("paused");
          showToast("Paused task loaded", "info");
        }

        // Highlight this task in the task selection when tasks are loaded
        selectedTaskId = activeTask.id;
      } else {
        // No active task found - this is normal and not an error
        console.log("No active tasks found");
        remainingSeconds = 0;
        updateTimerDisplay();
        activeTask = null;
        // Reset timer display
        document.getElementById("timer-display").textContent = "00:00";
      }
    } catch (error) {
      console.error("Failed to fetch active tasks:", error);
      showToast("Error checking for active tasks", "error");
    }
  }

  async function fetchTasks() {
    try {
      const res = await Get("/users/tasks");
      console.log("Fetched tasks:", res);

      if (res.success) {
        // Process tasks to ensure proper time values
        tasks = (res.tasks || []).map((task) => {
          // Ensure numeric values
          task.allocated_time = parseInt(task.allocated_time, 10) || 0;

          // For remaining_time: if null/undefined, calculate based on allocated_time
          if (!task.remaining_time && task.remaining_time !== 0) {
            task.remaining_time = task.allocated_time * 60; // Convert to seconds
          } else {
            task.remaining_time = parseInt(task.remaining_time, 10) || 0;
          }

          // For in-progress tasks, recalculate remaining time based on start time
          if (task.status === "in-progress" && task.start_time) {
            const elapsedSeconds = calculateElapsedSeconds(task.start_time);
            const totalSeconds = task.allocated_time * 60;
            task.remaining_time = Math.max(0, totalSeconds - elapsedSeconds);
          }

          return task;
        });

        // Call the main renderTasks function
        renderTasks();
        renderTaskCheckboxes();

        // Update visibility is now handled in renderTasks
      } else {
        showToast("Failed to load tasks", "error");
      }
    } catch (error) {
      showToast("Error loading tasks", "error");
      console.error(error);
    }
  }

  // Render task checkboxes in dashboard
  function renderTaskCheckboxes() {
    const container = document.getElementById("task-selection");
    if (!container) return;

    // Save the add task button if it exists
    const addTaskBtn = container.querySelector("#open-add-task");

    // Clear existing checkboxes
    container.innerHTML = "";

    // Add back the Add Task button
    if (addTaskBtn) container.appendChild(addTaskBtn);

    // Filter tasks that are not completed
    const availableTasks = tasks.filter((t) => t.status !== "completed");

    if (availableTasks.length === 0) {
      const noTaskMsg = document.createElement("div");
      noTaskMsg.className = "text-center p-4 text-gray-500";
      noTaskMsg.textContent =
        "No available tasks. Create a new task to get started.";
      container.appendChild(noTaskMsg);
      return;
    }

    // Add task checkboxes
    availableTasks.forEach((task) => {
      const isActive = selectedTaskId && task.id == selectedTaskId;

      const label = document.createElement("label");
      label.className =
        "task-card flex items-center justify-between p-3 bg-white rounded shadow cursor-pointer hover:bg-gray-100 transition mb-2";

      let statusClass;
      switch (task.status) {
        case "pending":
          statusClass = "text-blue-600";
          break;
        case "in-progress":
          statusClass = "text-yellow-600";
          break;
        case "paused":
          statusClass = "text-orange-600";
          break;
        default:
          statusClass = "text-gray-600";
      }

      label.innerHTML = `
  <div class="flex items-center gap-2">
    <input type="checkbox" class="hidden task-checkbox" data-task-id="${
      task.id
    }" ${isActive ? "checked" : ""} />
    <span class="checkmark w-6 h-6 rounded-full border-2 flex items-center justify-center">
      <i class="fas fa-check text-xs text-blue-500 ${
        isActive ? "" : "hidden"
      }"></i>
    </span>
    <div>
      <div class="font-semibold">${escapeHTML(task.title)}</div>
      <div class="text-xs ${statusClass}">${task.status}</div>
    </div>
  </div>
  <div class="text-sm task-remaining">${formatTime(task.remaining_time)}</div>
`;

      container.appendChild(label);
    });

    // Set up task selection event listeners
    setupTaskCardListeners();
  }

  // ===== UI RENDERING =====

function renderTasks() {
  if (!taskTableBody) return;
  
  if (tasks.length === 0) {
    taskTableBody.classList.add("hidden");
    emptyTaskState.classList.remove("hidden");
    return;
  }

  taskTableBody.classList.remove("hidden");
  emptyTaskState.classList.add("hidden");

  // Check if we're on mobile (screen width less than 768px)
  const isMobile = window.innerWidth < 768;
  
  if (isMobile) {
    // Mobile stacked cards view
    const tableContainer = taskTableBody.closest('.overflow-x-auto');
    if (tableContainer) {
      const cardContainer = document.createElement('div');
      cardContainer.className = 'grid grid-cols-1 gap-4 py-4 px-2';
      cardContainer.id = 'task-cards-container';
      
      tasks.forEach((task) => {
        const card = document.createElement('div');
        card.className = `bg-white p-4 rounded-lg shadow border-l-4 ${
          task.status === 'completed' ? 'border-green-500' : 
          task.status === 'in-progress' ? 'border-yellow-500' : 
          task.status === 'paused' ? 'border-gray-500' : 
          'border-orange-500'
        } hover:shadow-md transition-shadow`;
        
        const statusBadge =
          task.status === "pending"
            ? '<span class="px-2 py-1 bg-green-100 text-orange-800 rounded-full text-xs">Pending</span>'
            : task.status === "in-progress"
            ? '<span class="px-2 py-1 bg-green-100 text-yellow-800 rounded-full text-xs">In Progress</span>'
            : task.status === "paused"
            ? '<span class="px-2 py-1 bg-red-100 text-gray-800 rounded-full text-xs">Paused</span>'
            : '<span class="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Completed</span>';
            
        card.innerHTML = `
          <div class="flex justify-between items-start mb-3">
            <h3 class="font-semibold text-lg text-gray-800">${escapeHTML(task.title)}</h3>
            ${statusBadge}
          </div>
          <div class="space-y-3 mb-4">
            <p class="text-sm"><span class="font-medium text-gray-500">Description:</span> ${escapeHTML(task.description || 'No description')}</p>
            <p class="text-sm"><span class="font-medium text-gray-500">Time allocated:</span> ${escapeHTML(task.allocated_time)} minutes</p>
            <p class="text-sm"><span class="font-medium text-gray-500">ID:</span> ${escapeHTML(task.id)}</p>
          </div>
          <div class="flex justify-end space-x-2 border-t pt-3">
            <button class="edit-task-btn text-blue-600 hover:text-blue-800 p-2" data-id="${task.id}">
              <i class="fas fa-edit"></i> Edit
            </button>
            <button class="delete-task-btn text-red-600 hover:text-red-800 p-2" data-id="${task.id}">
              <i class="fas fa-trash-alt"></i> Delete
            </button>
          </div>
        `;
        
        cardContainer.appendChild(card);
      });
      
      // Replace table with cards
      const oldCards = document.getElementById('task-cards-container');
      if (oldCards) oldCards.remove();
      
      tableContainer.parentNode.insertBefore(cardContainer, tableContainer);
      tableContainer.classList.add('hidden', 'md:block');
    }
  } else {
    // Desktop table view - show table and remove cards if they exist
    const tableContainer = taskTableBody.closest('.overflow-x-auto');
    const cardContainer = document.getElementById('task-cards-container');
    
    if (tableContainer) tableContainer.classList.remove('hidden', 'md:block');
    if (cardContainer) cardContainer.remove();
    
    // Clear the table body to refresh content
    taskTableBody.innerHTML = "";
    
    // Standard table rendering
    tasks.forEach((task) => {
      const row = document.createElement("tr");
      row.className = "hover:bg-gray-50";

      const statusBadge =
        task.status === "pending"
          ? '<span class="px-2 py-1 bg-green-100 text-orange-800 rounded-full text-xs">Pending</span>'
          : task.status === "in-progress"
          ? '<span class="px-2 py-1 bg-green-100 text-yellow-800 rounded-full text-xs">In Progress</span>'
          : task.status === "paused"
          ? '<span class="px-2 py-1 bg-red-100 text-gray-800 rounded-full text-xs">Paused</span>'
          : '<span class="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Completed</span>';

      row.innerHTML = `
        <td class="px-6 py-4 text-sm font-medium text-gray-900">${escapeHTML(task.id)}</td>
        <td class="px-6 py-4 text-sm text-gray-700">${escapeHTML(task.title)}</td>
        <td class="px-6 py-4 text-sm text-gray-700">${escapeHTML(task.description || '')}</td>
        <td class="px-6 py-4 text-sm text-gray-700 capitalize">${escapeHTML(task.allocated_time)}</td>
        <td class="px-6 py-4 text-left">${statusBadge}</td>
        <td class="px-6 py-4 text-center">
          <button class="edit-task-btn text-blue-600 hover:text-blue-800 mx-1" data-id="${task.id}">
            <i class="fas fa-edit text-lg"></i>
          </button>
          <button class="delete-task-btn text-red-600 hover:text-red-800 mx-1" data-id="${task.id}">
            <i class="fas fa-trash-alt text-lg"></i>
          </button>
        </td>
      `;

      taskTableBody.appendChild(row);
    });
  }

  // Add event listeners for both table and card views
  addTaskActionListeners();
}


function addTaskActionListeners() {
  document.querySelectorAll(".edit-task-btn").forEach((btn) => {
    btn.addEventListener("click", () => editTask(btn.dataset.id));
  });
  document.querySelectorAll(".delete-task-btn").forEach((btn) => {
    btn.addEventListener("click", () => openDeleteConfirmation(btn.dataset.id));
  });
}

// Add window resize listener to handle switching between views
window.addEventListener('resize', function() {
  // Debounce the resize event to avoid excessive rendering
  clearTimeout(window.resizeTimer);
  window.resizeTimer = setTimeout(function() {
    if (tasks && tasks.length > 0) {
      renderTasks();
    }
  }, 250);
});

  function openAddTaskModal() {
    selectedTaskId = null;
    taskForm.reset();
    taskModalTitle.innerHTML = '<i class="fas fa-plus mr-2"></i> Add Task';
    document.getElementById("task-title").required = true;
    document.getElementById("task-time").required = true;
    taskModal.classList.remove("hidden");
  }

  function closeTaskModal() {
    taskModal.classList.add("hidden");
    taskForm.reset();
  }

  function editTask(taskId) {
    const task = tasks.find((t) => t.id == taskId);
    if (!task) return;

    selectedTaskId = taskId;
    document.getElementById("task-id").value = task.id;
    document.getElementById("task-title").value = task.title;
    document.getElementById("task-description").value = task.description;
    document.getElementById("task-time").value = task.allocated_time;

    taskModalTitle.innerHTML = '<i class="fas fa-edit mr-2"></i> Edit Task';
    taskModal.classList.remove("hidden");
  }

  function openDeleteConfirmation(taskId) {
    selectedTaskId = taskId;
    deleteModal.classList.remove("hidden");
  }

  function closeDeleteModal() {
    deleteModal.classList.add("hidden");
    selectedTaskId = null;
  }

  //event listeners
  if (openAddTaskBtn)
    openAddTaskBtn.addEventListener("click", openAddTaskModal);
  if (closeTaskModalBtn)
    closeTaskModalBtn.addEventListener("click", closeTaskModal);
  if (taskForm) taskForm.addEventListener("submit", handleTaskFormSubmit);
  if (cancelDeleteBtn)
    cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  if (confirmDeleteBtn) confirmDeleteBtn.addEventListener("click", deleteTask);

  //escape HTML to prevent XSS
  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // Handle form submission
  // Fix task form submission handling
  function handleTaskFormSubmit(e) {
    e.preventDefault();

    // Get form values
    const title = document.getElementById("task-title").value;
    const description = document.getElementById("task-description").value;
    const allocatedTime = parseInt(
      document.getElementById("task-time").value,
      10
    );

    // Validate input
    if (!title || isNaN(allocatedTime) || allocatedTime <= 0) {
      showToast("Please enter valid title and time", "error");
      return;
    }

    // Prepare data object - ensure allocated_time is a number
    const taskData = {
      title: title,
      description: description,
      allocated_time: allocatedTime, // Ensure this is a number
    };

    // Submit to backend based on whether it's a new or edited task
    if (selectedTaskId) {
      updateTask(selectedTaskId, taskData);
    } else {
      createTask(taskData);
    }
  }

  [taskModal, deleteModal].forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });

  // Close modals on ESC
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      [taskModal, deleteModal].forEach((modal) =>
        modal.classList.add("hidden")
      );
    }
  });

  function calculateElapsedSeconds(startTimeISO) {
    if (!startTimeISO) return 0;

    try {
      // Parse the ISO timestamp from the server
      const startTime = new Date(startTimeISO);
      const now = new Date();

      // Check if date is valid
      if (isNaN(startTime.getTime())) {
        console.error("Invalid start time:", startTimeISO);
        return 0;
      }

      const elapsedMs = now - startTime;
      const elapsedSec = Math.floor(elapsedMs / 1000);

      console.log(
        `Task started at: ${startTime}, elapsed: ${elapsedSec} seconds`
      );

      return elapsedSec;
    } catch (error) {
      console.error("Error calculating elapsed time:", error);
      return 0;
    }
  }
});
