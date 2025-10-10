import { Post, Get, Put, Delete } from "./api.js";
import { showToast } from "./toast.js";

// Global state
let activeTask = null;
let timerInterval = null;
let selectedTaskId = null;
let tasks = [];

// Enhanced formatTime function
function formatTime(seconds) {
  seconds = parseInt(seconds, 10);

  if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) {
    console.error("Invalid time value:", seconds);
    return "00:00";
  }

  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");

  const formattedMinutes = m.toString().padStart(2, "0");
  return `${formattedMinutes}:${s}`;
}
// calculate duration
function calculateDuration(startTimeISO, endTimeISO) {
  if (!startTimeISO || !endTimeISO) return "00:00:00";

  try {
    const start = new Date(startTimeISO);
    const end = new Date(endTimeISO);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      console.error("Invalid time(s):", { startTimeISO, endTimeISO });
      return "00:00:00";
    }

    const diffMs = end - start;
    if (diffMs < 0) return "00:00:00"; // avoid negatives

    const totalSeconds = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSeconds / 3600)
      .toString()
      .padStart(2, "0");
    const minutes = Math.floor((totalSeconds % 3600) / 60)
      .toString()
      .padStart(2, "0");
    const seconds = (totalSeconds % 60).toString().padStart(2, "0");

    return `${hours}:${minutes}:${seconds}`;
  } catch (error) {
    console.error("Error calculating duration:", error);
    return "00:00:00";
  }
}

// Calculate elapsed seconds since start time
function calculateElapsedSeconds(startTimeISO) {
  if (!startTimeISO) return 0;

  try {
    const startTime = new Date(startTimeISO);
    const now = new Date();

    if (isNaN(startTime.getTime())) {
      console.error("Invalid start time:", startTimeISO);
      return 0;
    }

    const elapsedMs = now - startTime;
    return Math.floor(elapsedMs / 1000);
  } catch (error) {
    console.error("Error calculating elapsed time:", error);
    return 0;
  }
}

// Update timer display with elapsed time
function updateTimerDisplay() {
  const timerDisplay = document.getElementById("timer-display");
  if (!timerDisplay || !activeTask || !activeTask.start_time) {
    timerDisplay.textContent = "00:00";
    return;
  }

  const elapsedSeconds = calculateElapsedSeconds(activeTask.start_time);
  timerDisplay.textContent = formatTime(elapsedSeconds);
}

// Run timer (counts up for elapsed time)
function runTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    updateTimerDisplay();
  }, 1000);
}

// Swap buttons based on state
function swapButtonVisibility(state) {
  const startBtn = document.getElementById("start-btn");
  const stopBtn = document.getElementById("stop-btn");

  if (!startBtn || !stopBtn) return;

  startBtn.classList.add("hidden");
  stopBtn.classList.add("hidden");

  switch (state) {
    case "start":
      startBtn.classList.remove("hidden");
      break;
    case "in-progress":
      stopBtn.classList.remove("hidden");
      break;
    case "completed":
      startBtn.classList.remove("hidden");
      break;
  }
}

document.addEventListener("DOMContentLoaded", async() => {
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
  try {
    await Post("/auth/refresh");
    // Optionally, handle UI updates or errors here
    console.log("Access token refreshed on reload.");
  } catch (error) {
    console.warn("Token refresh failed:", error);
    // Optionally, redirect to login if refresh fails
    window.location.href = "/login";
  }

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
    mainContent.classList.remove("md:ml-64");
    enlargeBtn.classList.add("hidden");
    minimizeBtn.classList.remove("hidden");
    sidebarTitle.classList.add("opacity-0", "scale-0", "hidden");
  });

  minimizeBtn.addEventListener("click", () => {
    sidebar.classList.remove("sidebar-collapsed");
    mainContent.classList.remove("main-collapsed");
    mainContent.classList.add("md:ml-64");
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

  // TASK MANAGEMENT ELEMENTS
  const taskTableBody = document.getElementById("task-table-body");
  const emptyTaskState = document.getElementById("emptyTaskState");
  const taskModal = document.getElementById("task-modal");
  const taskForm = document.getElementById("task-form");
  const taskModalTitle = document.getElementById("task-modal-title");
  const deleteModal = document.getElementById("delete-modal");
  const openAddTaskBtn = document.getElementById("open-add-task");
  const mgmtOpenAddTaskBtn = document.getElementById("mgmt-open-add-task");
  const closeTaskModalBtn = document.getElementById("close-task-modal");
  const cancelDeleteBtn = document.getElementById("cancel-delete");
  const confirmDeleteBtn = document.getElementById("confirm-delete");

  // Initial load of tasks and active task
  (async function init() {
    try {
      const [active, taskList] = await Promise.all([
        fetchActiveTasks(),
        fetchTasks(),
      ]);

      renderTaskCheckboxes();
      console.log("Initialization complete");
    } catch (error) {
      console.error("Initialization error:", error);
      showToast("Error during initialization", "error");
    }
  })();

  // Handle task selection
  function handleTaskSelection(taskId) {
    const task = tasks.find((t) => t.id == taskId);
    if (!task) return;

    // STRICTER CHECK: Prevent ANY selection if there's an active in-progress task
    if (
      activeTask &&
      activeTask.status === "in-progress" &&
      activeTask.id != taskId
    ) {
      showToast("You can only work on one task at a time.", "error");
      return;
    }

    console.log("Selected task:", task);

    // Set active task
    activeTask = task;
    selectedTaskId = taskId;

    // Update UI based on status
    if (task.status === "in-progress") {
      swapButtonVisibility("in-progress");
      runTimer();
    } else {
      swapButtonVisibility("start");
      updateTimerDisplay();
    }

    // Update task checkboxes
    renderTaskCheckboxes();
  }

  // Set up task card click handlers
  function setupTaskCardListeners() {
    document.querySelectorAll(".task-card").forEach((card) => {
      card.addEventListener("click", () => {
        const checkbox = card.querySelector(".task-checkbox");
        const taskId = checkbox.dataset.taskId;
        const task = tasks.find((t) => t.id == taskId);

        // PREVENT SELECTION IF THERE'S AN ACTIVE TASK AND THIS ISN'T IT
        if (
          activeTask &&
          activeTask.status === "in-progress" &&
          activeTask.id != taskId
        ) {
          showToast("You can only work on one task at a time.", "error");
          return; // Stop here, don't proceed with selection
        }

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

        handleTaskSelection(taskId);
      });
    });
  }

  // Button handlers
  document.getElementById("start-btn").onclick = async () => {
    if (!activeTask) return showToast("Select a task first", "error");

    // PREVENT STARTING IF THERE'S ALREADY AN ACTIVE TASK (safety check)
    const currentActiveTask = tasks.find((t) => t.status === "in-progress");
    if (currentActiveTask && currentActiveTask.id !== activeTask.id) {
      showToast("Another task is already in progress", "error");
      return;
    }

    try {
      await startTaskTimer(activeTask.id);
      await fetchActiveTasks();
      swapButtonVisibility("in-progress");
      runTimer();
      activeTask.status = "in-progress";
      renderTaskCheckboxes();
    } catch (error) {
      showToast("Failed to start task", "error");
      console.error(error);
    }
  };

  document.getElementById("stop-btn").onclick = async () => {
    if (!activeTask) return;

    try {
      clearInterval(timerInterval);
      await stopTaskTimer(activeTask.id);
      swapButtonVisibility("completed");
      fetchTasks(); // Refresh task list
      activeTask = null;
      selectedTaskId = null;
      renderTaskCheckboxes();
      updateTimerDisplay();
    } catch (error) {
      showToast("Failed to complete task", "error");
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
      console.log(`Starting task ID: ${taskId}`);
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

  async function stopTaskTimer(taskId) {
    try {
      const res = await Put(`/users/stop/${taskId}`);
      if (res.success) {
        showToast("Task completed", "success");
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

  // API OPERATIONS
  async function fetchActiveTasks() {
    try {
      const res = await Get("/users/active");

      if (res.success && res.task) {
        activeTask = res.task;
        selectedTaskId = activeTask.id;

        if (activeTask.status === "in-progress") {
          updateTimerDisplay();
          swapButtonVisibility("in-progress");
          runTimer();
          showToast("Active task loaded", "success");
        } else {
          updateTimerDisplay();
          swapButtonVisibility("start");
        }
      } else {
        activeTask = null;
        selectedTaskId = null;
        updateTimerDisplay();
        swapButtonVisibility("start");
      }

      return activeTask; // Return the active task for further use
    } catch (error) {
      console.error("Failed to fetch active tasks:", error);
      showToast("Error checking for active tasks", "error");
      return null;
    }
  }

  async function fetchTasks() {
    try {
      const res = await Get("/users/tasks");

      if (res.success) {
        tasks = res.tasks || [];
        renderTasks();
        renderTaskCheckboxes();
        return tasks; // s
      } else {
        showToast("Failed to load tasks", "error");
        return [];
      }
    } catch (error) {
      showToast("Error loading tasks", "error");
      console.error(error);
      return [];
    }
  }
  // Render task checkboxes in dashboard
  function renderTaskCheckboxes() {
    const container = document.getElementById("task-selection");
    if (!container) return;

    container.innerHTML = "";

    const availableTasks = tasks.filter(
      (task) => task.status === "pending" || task.status === "in-progress"
    );

    if (availableTasks.length === 0) {
      const emptyMessage = document.createElement("div");
      emptyMessage.className = "text-center text-gray-500 py-4";
      emptyMessage.textContent = "No tasks available";
      container.appendChild(emptyMessage);
      return;
    }

    // ✅ Sort so that "in-progress" tasks appear at the top
    availableTasks.sort((a, b) => {
      if (a.status === "in-progress" && b.status !== "in-progress") return -1;
      if (a.status !== "in-progress" && b.status === "in-progress") return 1;
      return 0;
    });

    availableTasks.forEach((task) => {
      const isSelected = selectedTaskId && task.id == selectedTaskId;
      const isActive = activeTask && activeTask.status === "in-progress";
      const isInProgress = task.status === "in-progress";

      const label = document.createElement("label");
      label.className = `task-card flex items-center justify-between p-3 bg-white rounded shadow cursor-pointer hover:bg-gray-100 transition mb-2 ${
        isActive && !isSelected ? "opacity-50 cursor-not-allowed" : ""
      } ${isInProgress ? "border-l-4 border-yellow-500" : ""}`;

      let statusText, statusColor;
      if (task.status === "in-progress") {
        statusText = "In Progress";
        statusColor = "text-yellow-600";
      } else {
        statusText = "Pending";
        statusColor = "text-blue-600";
      }

      label.innerHTML = `
      <div class="flex items-center gap-2">
        <input type="checkbox" class="hidden task-checkbox" data-task-id="${
          task.id
        }"
          ${isSelected ? "checked" : ""} ${
        isActive && !isSelected ? "disabled" : ""
      }/>
        <span class="checkmark w-6 h-6 rounded-full border-2 flex items-center justify-center ${
          isSelected ? "border-blue-500 bg-blue-50" : "border-gray-300"
        }">
          <i class="fas fa-check text-xs text-blue-500 ${
            isSelected ? "" : "hidden"
          }"></i>
        </span>
        <div>
          <div class="font-semibold">${escapeHTML(task.title)}</div>
          <div class="text-xs ${statusColor}">${statusText}</div>
        </div>
      </div>
      <div class="text-sm text-gray-500">
        ${isInProgress ? "Currently active" : "Click to select"}
      </div>
    `;

      container.appendChild(label);
    });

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

    // Check if we're on mobile
    const isMobile = window.innerWidth < 768;

    if (isMobile) {
      // Mobile stacked cards view
      const tableContainer = taskTableBody.closest(".overflow-x-auto");
      if (tableContainer) {
        const cardContainer = document.createElement("div");
        cardContainer.className = "grid grid-cols-1 gap-4 py-4 px-2";
        cardContainer.id = "task-cards-container";

        tasks.forEach((task) => {
          const card = document.createElement("div");
          card.className = `bg-white p-4 rounded-lg shadow border-l-4 ${
            task.status === "completed"
              ? "border-green-500"
              : task.status === "in-progress"
              ? "border-yellow-500"
              : "border-orange-500"
          } hover:shadow-md transition-shadow`;

          const statusBadge =
            task.status === "pending"
              ? '<span class="px-2 py-1 bg-green-100 text-orange-800 rounded-full text-xs">Pending</span>'
              : task.status === "in-progress"
              ? '<span class="px-2 py-1 bg-green-100 text-yellow-800 rounded-full text-xs">In Progress</span>'
              : '<span class="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Completed</span>';

          card.innerHTML = `
            <div class="flex justify-between items-start mb-3">
              <h3 class="font-semibold text-lg text-gray-800">${escapeHTML(
                task.title
              )}</h3>
              ${statusBadge}
            </div>
            <div class="space-y-3 mb-4">
              <p class="text-sm"><span class="font-medium text-gray-500">Description:</span> ${escapeHTML(
                task.description || "No description"
              )}</p>
              ${
                task.start_time
                  ? `<p class="text-sm"><span class="font-medium text-gray-500">Started:</span> ${new Date(
                      task.start_time
                    ).toLocaleString()}</p>`
                  : ""
              }
              ${
                task.end_time
                  ? `<p class="text-sm"><span class="font-medium text-gray-500">Completed:</span> ${new Date(
                      task.end_time
                    ).toLocaleString()}</p>`
                  : ""
              }
            </div>
            <div class="flex justify-end space-x-2 border-t pt-3">
              <button class="edit-task-btn text-blue-600 hover:text-blue-800 p-2" data-id="${
                task.id
              }">
                <i class="fas fa-edit"></i> Edit
              </button>
              <button class="delete-task-btn text-red-600 hover:text-red-800 p-2" data-id="${
                task.id
              }">
                <i class="fas fa-trash-alt"></i> Delete
              </button>
            </div>
          `;

          cardContainer.appendChild(card);
        });

        // Replace table with cards
        const oldCards = document.getElementById("task-cards-container");
        if (oldCards) oldCards.remove();

        tableContainer.parentNode.insertBefore(cardContainer, tableContainer);
        tableContainer.classList.add("hidden", "md:block");
      }
    } else {
      // Desktop table view
      const tableContainer = taskTableBody.closest(".overflow-x-auto");
      const cardContainer = document.getElementById("task-cards-container");

      if (tableContainer) tableContainer.classList.remove("hidden", "md:block");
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
            : '<span class="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Completed</span>';

        row.innerHTML = `
          <td class="px-6 py-4 text-sm font-medium text-gray-900">${escapeHTML(
            task.id
          )}</td>
          <td class="px-6 py-4 text-sm text-gray-700">${escapeHTML(
            task.title
          )}</td>
          <td class="px-6 py-4 text-sm text-gray-700">${escapeHTML(
            task.description || ""
          )}</td>
            <td class="px-6 py-4 text-sm text-gray-700">
              ${
                task.start_time && task.end_time
                  ? calculateDuration(task.start_time, task.end_time)
                  : task.start_time && !task.end_time
                  ? "In progress"
                  : "Not started"
              }
            </td>
          <td class="px-6 py-4 text-left">${statusBadge}</td>
          <td class="px-6 py-4 text-center">
            <button class="edit-task-btn text-blue-600 hover:text-blue-800 mx-1" data-id="${
              task.id
            }">
              <i class="fas fa-edit text-lg"></i>
            </button>
            <button class="delete-task-btn text-red-600 hover:text-red-800 mx-1" data-id="${
              task.id
            }">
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
      btn.addEventListener("click", () =>
        openDeleteConfirmation(btn.dataset.id)
      );
    });
  }

  // Add window resize listener to handle switching between views
  window.addEventListener("resize", function () {
    clearTimeout(window.resizeTimer);
    window.resizeTimer = setTimeout(function () {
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
    document.getElementById("task-description").value = task.description || "";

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

  // Event listeners
  if (openAddTaskBtn)
    openAddTaskBtn.addEventListener("click", openAddTaskModal);
    if (mgmtOpenAddTaskBtn)
      mgmtOpenAddTaskBtn.addEventListener("click", openAddTaskModal);
  if (closeTaskModalBtn)
    closeTaskModalBtn.addEventListener("click", closeTaskModal);
  if (taskForm) taskForm.addEventListener("submit", handleTaskFormSubmit);
  if (cancelDeleteBtn)
    cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  if (confirmDeleteBtn) confirmDeleteBtn.addEventListener("click", deleteTask);

  // Escape HTML to prevent XSS
  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // Handle form submission
  function handleTaskFormSubmit(e) {
    e.preventDefault();

    // Get form values
    const title = document.getElementById("task-title").value;
    const description = document.getElementById("task-description").value;
    const submitBtn = document.getElementById("submit-task-btn");

    // Validate input
    if (!title) {
      showToast("Please enter a task title", "error");
      return;
    }
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    // Also disable the cancel button to prevent closing during submission
    const cancelBtn = document.getElementById("close-task-modal");
    if (cancelBtn) cancelBtn.disabled = true;
    // Prepare data object
    const taskData = {
      title: title,
      description: description,
    };

    // Submit to backend based on whether it's a new or edited task
    const submitPromise = selectedTaskId
      ? updateTask(selectedTaskId, taskData)
      : createTask(taskData);

    submitPromise.finally(() => {
      // Re-enable buttons regardless of success/failure
      submitBtn.disabled = false;
      submitBtn.innerHTML = "Save";
      if (cancelBtn) cancelBtn.disabled = false;
    });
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
});
