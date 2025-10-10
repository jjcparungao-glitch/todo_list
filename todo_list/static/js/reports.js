import { Get } from "./api.js";

// Store chart instances
const chartInstances = {
  taskStatus: null,
  tasksPerDay: null,
  mostActive: null,
  userGrowth: null,
  productivity: null,
  productiveHours: null,
};

let globalPeriod = "today";
let globalDateFilter = getPeriodDateRange(globalPeriod);

document.addEventListener("DOMContentLoaded", async () => {
  // Set up period filter event
  const periodFilter = document.getElementById("global-period-filter");
  if (periodFilter) {
    periodFilter.addEventListener("change", () => {
      globalPeriod = periodFilter.value;
      globalDateFilter = getPeriodDateRange(globalPeriod);
      refreshAllReports();
    });
    // Set default filter
    globalPeriod = periodFilter.value || "today";
    globalDateFilter = getPeriodDateRange(globalPeriod);
  }
  await initializeReports();
  setupEventListeners();
});

async function initializeReports() {
  // Load summary and activity log without date filters
  await loadSummary();
  await loadActivityLog();

  // Load everything else with current date filters
  await refreshAllReports();
}

function setupEventListeners() {
  // Centralized date filter
  const dateFilterBtn = document.getElementById("apply-date-filter");
  if (dateFilterBtn) {
    dateFilterBtn.addEventListener("click", applyGlobalDateFilter);
  }

  // Clear date filter
  const clearFilterBtn = document.getElementById("clear-date-filter");
  if (clearFilterBtn) {
    clearFilterBtn.addEventListener("click", clearGlobalDateFilter);
  }

  // Growth period filter
  const growthPeriod = document.getElementById("growth-period");
  if (growthPeriod) {
    growthPeriod.addEventListener("change", () => {
      renderUserGrowth(growthPeriod.value);
    });
  }

  // Refresh button
  const refreshButton = document.getElementById("refresh-reports");
  if (refreshButton) {
    refreshButton.addEventListener("click", refreshAllReports);
  }
}

// function applyGlobalDateFilter() {
//   const startDate = document.getElementById("global-start-date").value;
//   const endDate = document.getElementById("global-end-date").value;

//   globalDateFilter = {
//     startDate: startDate || null,
//     endDate: endDate || null,
//   };

//   refreshAllReports();
// }

// function clearGlobalDateFilter() {
//   globalDateFilter = { startDate: null, endDate: null };
//   document.getElementById("global-start-date").value = "";
//   document.getElementById("global-end-date").value = "";
//   refreshAllReports();
// }

async function refreshAllReports() {
  try {
    // Refresh all reports that should use date filters
    await Promise.all([
      loadDashboardStats(),
      renderTaskSummary(),
      renderDailyTasks(),
      renderMostActiveUsers(),
      renderUserGrowth(),
      renderActivityHeatmap(),
      renderProductivityScore(),
      renderProductiveHours(),
      loadUserTaskAnalysis(),
      loadUserStatsCards(),
    ]);
  } catch (error) {
    console.error("Error refreshing reports:", error);
  }
}
async function loadSummary() {
  try {
    const adminEl = document.getElementById("dashboard-admin-users");
    const regularEl = document.getElementById("dashboard-regular-users");
    const totalEl = document.getElementById("dashboard-total-users");

    if (!adminEl || !regularEl || !totalEl) {
      setTimeout(loadSummary, 100);
      return;
    }

    const res = await Get("/admin/reports/totals");
    if (res.success) {
      document.getElementById("dashboard-total-users").textContent =
        res.total_users;
      document.getElementById("dashboard-admin-users").textContent =
        res.admin_users;
      document.getElementById("dashboard-regular-users").textContent =
        res.regular_users;
      document.getElementById("total-users").textContent = res.total_users;
      document.getElementById("active-users").textContent = res.active_users;
      document.getElementById("total-tasks").textContent = res.total_tasks;
      document.getElementById("total-logs").textContent = res.total_logs;
      document.getElementById("dashboard-ongoing-tasks").textContent =
        res.ongoing_tasks || 0;

      document.getElementById("dashboard-completed-tasks").textContent =
        res.completed_tasks || 0;
      document.getElementById("dashboard-pending-tasks").textContent =
        res.pending_tasks || 0;

      document.querySelectorAll(
        ".bg-white .text-2xl.font-bold.text-gray-800.mt-2"
      )[1].textContent = res.ongoing_tasks || 0;
      document.querySelectorAll(
        ".bg-white .text-2xl.font-bold.text-gray-800.mt-2"
      )[2].textContent = res.completed_tasks || 0;
    }
  } catch (error) {
    console.error("Error loading summary data:", error);
  }
}

async function loadActivityLog() {
  try {
    const activityTable = document.getElementById("activity-table");
    if (!activityTable) return;

    const res = await Get("/admin/reports/recent-activity");
    if (!res.success) {
      renderEmptyActivityLog("No activity data available");
      return;
    }

    renderActivityLog(res.logs || []);
  } catch (error) {
    console.error("Error loading activity log:", error);
    renderEmptyActivityLog("Unable to load activity data");
  }
}

async function renderTaskSummary() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/task-summary",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    const canvas = document.getElementById("taskStatusChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.taskStatus) {
      chartInstances.taskStatus.destroy();
    }

    chartInstances.taskStatus = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: res.labels,
        datasets: [
          {
            data: res.data,
            backgroundColor: ["#4f46e5", "#f59e0b", "#d97706", "#16a34a"],
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: "bottom" },
          title: { display: true, text: "Task Status Distribution" },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering task summary chart:", error);
  }
}

async function renderDailyTasks() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/daily-tasks",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    const canvas = document.getElementById("tasksPerDayChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.tasksPerDay) {
      chartInstances.tasksPerDay.destroy();
    }

    chartInstances.tasksPerDay = new Chart(ctx, {
      type: "line",
      data: {
        labels: res.labels,
        datasets: [
          {
            label: "Tasks Created",
            data: res.data,
            borderColor: "#b91c1c",
            backgroundColor: "rgba(185,28,28,0.1)",
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        plugins: { title: { display: true, text: "Tasks Created Per Day" } },
      },
    });
  } catch (error) {
    console.error("Error rendering daily tasks chart:", error);
  }
}

async function renderMostActiveUsers() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/most-active-users",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    const canvas = document.getElementById("mostActiveChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.mostActive) {
      chartInstances.mostActive.destroy();
    }

    chartInstances.mostActive = new Chart(ctx, {
      type: "bar",
      data: {
        labels: res.labels,
        datasets: [
          {
            label: "Total Actions",
            data: res.data,
            backgroundColor: "#dc2626",
          },
        ],
      },
      options: {
        indexAxis: "y",
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Most Active Users" },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering most active users chart:", error);
  }
}

function getPeriodDateRange(period) {
  const now = new Date();
  let startDate = null,
    endDate = null;
  const format = (d) => d.toISOString().slice(0, 10);

  switch (period) {
    case "today":
      startDate = format(now);
      endDate = format(now);
      break;
    case "week":
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      startDate = format(weekStart);
      endDate = format(now);
      break;
    case "month":
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate = format(monthStart);
      endDate = format(now);
      break;
    case "year":
      const yearStart = new Date(now.getFullYear(), 0, 1);
      startDate = format(yearStart);
      endDate = format(now);
      break;
    case "all":
      startDate = null;
      endDate = null;
      break;
    default:
      startDate = format(now);
      endDate = format(now);
  }
  return { startDate, endDate };
}

function renderActivityLog(logs) {
  const activityTable = document.getElementById("activity-table");
  if (!activityTable) return;

  activityTable.innerHTML = "";

  if (!logs || logs.length === 0) {
    renderEmptyActivityLog("No activity logs found");
    return;
  }

  const isMobile = window.innerWidth < 768;

  if (isMobile) {
    // Create mobile cards
    const tableContainer = activityTable.closest(".overflow-x-auto");
    if (tableContainer) {
      const cardContainer = document.createElement("div");
      cardContainer.className = "grid grid-cols-1 gap-3 p-4";
      cardContainer.id = "activity-cards-container";

      logs.forEach((log) => {
        const card = document.createElement("div");
        card.className =
          "bg-white p-4 rounded-lg shadow border border-gray-200 hover:shadow-md transition-shadow duration-200";

        const timestamp = new Date(log.timestamp || Date.now());
        const timeString = timestamp.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        const dateString = timestamp.toLocaleDateString();

        card.innerHTML = `
          <div class="flex justify-between items-start mb-3">
            <div class="font-semibold text-gray-800 text-sm truncate flex-1 mr-2">
              ${escapeHTML(log.user || "System")}
            </div>
            <div class="text-xs text-gray-500 whitespace-nowrap">
              ${timeString}
            </div>
          </div>
          <div class="text-gray-700 text-sm mb-3 line-clamp-2">
            ${escapeHTML(log.action || "Unknown action")}
          </div>
          <div class="flex justify-between items-center">
            <div class="text-xs text-gray-500">
              ${dateString}
            </div>
            <div class="w-2 h-2 bg-green-500 rounded-full" title="Activity recorded"></div>
          </div>
        `;

        cardContainer.appendChild(card);
      });

      // Replace table with cards
      const oldCards = document.getElementById("activity-cards-container");
      if (oldCards) oldCards.remove();

      // Hide the table and show cards
      tableContainer.style.display = "none";
      tableContainer.parentNode.insertBefore(cardContainer, tableContainer);

      // Store reference to table container for later restoration
      cardContainer.setAttribute("data-table-container", tableContainer.id);
    }
  } else {
    // Desktop table view
    const tableContainer = activityTable.closest(".overflow-x-auto");
    const cardContainer = document.getElementById("activity-cards-container");

    // Show table container
    if (tableContainer) {
      tableContainer.style.display = "block";
    }

    // Remove card container if it exists
    if (cardContainer) {
      cardContainer.remove();
    }

    // Clear and populate table
    activityTable.innerHTML = "";

    logs.forEach((log) => {
      const row = document.createElement("tr");
      row.className = "hover:bg-gray-50 transition-colors duration-150";

      const timestamp = new Date(log.timestamp || Date.now());
      const formattedTimestamp = timestamp.toLocaleString();

      row.innerHTML = `
        <td class="px-6 py-4 whitespace-nowrap">
          <div class="flex items-center">
            <div class="w-2 h-2 bg-green-500 rounded-full mr-3"></div>
            <span class="font-medium text-gray-900">${escapeHTML(
              log.user || "System"
            )}</span>
          </div>
        </td>
        <td class="px-6 py-4 text-gray-700 max-w-md">
          <div class="line-clamp-2">${escapeHTML(
            log.action || "Unknown action"
          )}</div>
        </td>
        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
          ${formattedTimestamp}
        </td>
      `;

      activityTable.appendChild(row);
    });
  }
}

function renderEmptyActivityLog(message) {
  const activityTable = document.getElementById("activity-table");
  if (!activityTable) return;

  const isMobile = window.innerWidth < 768;

  if (isMobile) {
    const tableContainer = activityTable.closest(".overflow-x-auto");
    const cardContainer = document.getElementById("activity-cards-container");

    // Remove existing cards
    if (cardContainer) cardContainer.remove();

    // Create mobile empty state
    const mobileEmptyContainer = document.createElement("div");
    mobileEmptyContainer.className = "grid grid-cols-1 gap-4 p-4";
    mobileEmptyContainer.id = "activity-cards-container";

    const emptyCard = document.createElement("div");
    emptyCard.className =
      "bg-white p-8 rounded-lg shadow border border-gray-200 text-center";
    emptyCard.innerHTML = `
      <div class="text-gray-400 mb-3">
        <i class="fas fa-clipboard-list text-4xl"></i>
      </div>
      <p class="text-gray-500 font-medium">${escapeHTML(message)}</p>
      <p class="text-gray-400 text-sm mt-2">No recent activities to display</p>
    `;

    mobileEmptyContainer.appendChild(emptyCard);

    // Hide table and show empty state
    if (tableContainer) {
      tableContainer.style.display = "none";
      tableContainer.parentNode.insertBefore(
        mobileEmptyContainer,
        tableContainer
      );
    }
  } else {
    // Desktop empty state
    activityTable.innerHTML = "";
    const row = document.createElement("tr");
    row.innerHTML = `
      <td colspan="3" class="px-6 py-8 text-center">
        <div class="text-gray-400 mb-2">
          <i class="fas fa-clipboard-list text-3xl"></i>
        </div>
        <p class="text-gray-500 font-medium">${escapeHTML(message)}</p>
        <p class="text-gray-400 text-sm mt-1">No recent activities to display</p>
      </td>
    `;
    activityTable.appendChild(row);

    // Ensure table container is visible
    const tableContainer = activityTable.closest(".overflow-x-auto");
    if (tableContainer) {
      tableContainer.style.display = "block";
    }

    // Remove any mobile card container
    const cardContainer = document.getElementById("activity-cards-container");
    if (cardContainer) cardContainer.remove();
  }
}

// Update the resize handler to handle both activity log and user tasks
window.addEventListener("resize", function () {
  // Debounce the resize event
  clearTimeout(window.resizeTimer);
  window.resizeTimer = setTimeout(function () {
    // Re-render both activity log and user tasks analysis on resize
    loadActivityLog();
    loadUserTaskAnalysis();
  }, 250);
});

function getDateRange(filter) {
  const now = new Date();
  let startDate = null,
    endDate = null;

  // Format as YYYY-MM-DD
  const format = (d) => d.toISOString().slice(0, 10);

  switch (filter) {
    case "today":
      startDate = format(now);
      endDate = format(now);
      break;
    case "week":
      // Start of week (Sunday)
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      startDate = format(weekStart);
      endDate = format(now);
      break;
    case "month":
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate = format(monthStart);
      endDate = format(now);
      break;
    case "year":
      const yearStart = new Date(now.getFullYear(), 0, 1);
      startDate = format(yearStart);
      endDate = format(now);
      break;
    case "all":
      startDate = null;
      endDate = null;
      break;
    default:
      startDate = format(now);
      endDate = format(now);
  }
  return { startDate, endDate };
}

async function loadDashboardStats() {
  try {
    // Load avg tasks per user
    const tasksRes = await Get("/admin/reports/avg-tasks");
    console.log("Avg tasks per user response:", tasksRes);
    if (tasksRes.success) {
      document.getElementById("avg-tasks-per-user").textContent =
        tasksRes.avg_tasks;
    }

    // Load productivity score
    const prodRes = await Get("/admin/reports/productivity-score");
    if (prodRes.success) {
      document.getElementById("productivity-score").textContent =
        prodRes.overall_score;
    }
  } catch (error) {
    console.error("Error loading dashboard stats:", error);
  }
}

// User Growth Chart
async function renderUserGrowth(period = "monthly") {
  try {
    const params = { ...globalDateFilter, period };
    const url = buildUrlWithParams("/admin/reports/user-growth", params);
    const res = await Get(url);
    if (!res.success) return;

    const canvas = document.getElementById("userGrowthChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.userGrowth) {
      chartInstances.userGrowth.destroy();
    }

    chartInstances.userGrowth = new Chart(ctx, {
      type: "line",
      data: {
        labels: res.labels,
        datasets: [
          {
            label: "New Users",
            data: res.data,
            borderColor: "#3b82f6",
            backgroundColor: "rgba(59, 130, 246, 0.1)",
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        plugins: {
          title: {
            display: true,
            text: `User Growth (${period === "weekly" ? "Weekly" : "Monthly"})`,
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering user growth chart:", error);
  }
}

// Activity Heatmap
async function renderActivityHeatmap() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/activity-heatmap",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    const container = document.getElementById("activityHeatmap");
    container.innerHTML = "";

    const grid = document.createElement("div");
    grid.className = "grid-cols-25 gap-1";

    // ... rest of heatmap code (same as before)
    grid.appendChild(createCell("", "header"));
    for (let hour of res.xLabels) {
      const hourCell = createCell(hour, "header-hour");
      grid.appendChild(hourCell);
    }

    const maxValue = Math.max(...res.data.flat(), 1);
    res.data.forEach((dayData, dayIndex) => {
      grid.appendChild(createCell(res.yLabels[dayIndex], "header-day"));
      dayData.forEach((value) => {
        const intensity = maxValue > 0 ? value / maxValue : 0;
        const cell = createCell(value > 0 ? value : "", "data");
        cell.style.backgroundColor = getHeatColor(intensity);
        cell.title = `${res.yLabels[dayIndex]} at ${
          res.xLabels[dayIndex % 24]
        }: ${value} activities`;
        grid.appendChild(cell);
      });
    });

    container.appendChild(grid);
  } catch (error) {
    console.error("Error rendering activity heatmap:", error);
  }
}

function escapeHTML(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function buildUrlWithParams(base, params = {}) {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return entries.length ? `${base}?${entries.join("&")}` : base;
}
function createCell(text, type) {
  const cell = document.createElement("div");
  cell.textContent = text;

  if (type === "header") {
    cell.className = "font-bold text-center p-1";
  } else if (type === "header-hour") {
    cell.className = "text-xs text-center rotate-45 origin-bottom-left h-8";
    // For hour labels, use smaller text and rotate
    cell.style.fontSize = "0.7rem";
    cell.style.height = "32px";
  } else if (type === "header-day") {
    cell.className = "font-medium text-right pr-2";
  } else {
    cell.className =
      "h-10 sm:h-12 md:h-12 px-1 w-full hover:ring-1 hover:ring-gray-400 transition-all text-xs flex items-center justify-center md:text-sm";
    // Add tooltip functionality
    cell.title = text || "No activity";
  }

  return cell;
}

function getHeatColor(intensity) {
  // Scale from white to red based on intensity
  if (intensity === 0) return "#f9fafb";
  const r = 255;
  const g = Math.max(0, Math.floor(255 * (1 - intensity)));
  const b = Math.max(0, Math.floor(255 * (1 - intensity)));
  return `rgb(${r},${g},${b})`;
}

// Productivity Score Chart
async function renderProductivityScore() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/productivity-score",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    document.getElementById(
      "overall-productivity"
    ).textContent = `${res.overall_score}%`;

    const canvas = document.getElementById("productivityChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.productivity) {
      chartInstances.productivity.destroy();
    }

    const topLabels = res.labels.slice(0, 5);
    const topData = res.data.slice(0, 5);

    chartInstances.productivity = new Chart(ctx, {
      type: "bar",
      data: {
        labels: topLabels,
        datasets: [
          {
            label: "Completion Rate (%)",
            data: topData,
            backgroundColor: "#ef4444",
          },
        ],
      },
      options: {
        scales: { y: { beginAtZero: true, max: 100 } },
      },
    });
  } catch (error) {
    console.error("Error rendering productivity chart:", error);
  }
}
// Productive Hours Chart
async function renderProductiveHours() {
  try {
    const url = buildUrlWithParams(
      "/admin/reports/productive-hours",
      globalDateFilter
    );
    const res = await Get(url);
    if (!res.success) return;

    document.getElementById(
      "total-productive-hours"
    ).textContent = `${escapeHTML(res.total_hours)} hrs`;

    const canvas = document.getElementById("productiveHoursChart");
    const ctx = canvas.getContext("2d");

    if (chartInstances.productiveHours) {
      chartInstances.productiveHours.destroy();
    }

    chartInstances.productiveHours = new Chart(ctx, {
      type: "pie",
      data: {
        labels: res.labels,
        datasets: [
          {
            data: res.data,
            backgroundColor: [
              "#ef4444",
              "#f97316",
              "#eab308",
              "#22c55e",
              "#3b82f6",
              "#8b5cf6",
              "#ec4899",
            ],
          },
        ],
      },
      options: {
        plugins: {
          legend: { position: "right", labels: { boxWidth: 12 } },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering productive hours chart:", error);
  }
}
async function loadUserStatsCards() {
  try {
    const tasksUrl = buildUrlWithParams(
      "/admin/reports/avg-tasks",
      globalDateFilter
    );
    const completionUrl = buildUrlWithParams(
      "/admin/reports/avg-completion-time",
      globalDateFilter
    );

    const [tasksRes, completionRes] = await Promise.all([
      Get(tasksUrl),
      Get(completionUrl),
    ]);

    if (!tasksRes.success || !completionRes.success) return;

    const completionMap = {};
    (completionRes.data || []).forEach((user) => {
      completionMap[user.user_id] = user;
    });

    const users = (tasksRes.data || []).map((user) => {
      const completion = completionMap[user.user_id] || {};
      return {
        ...user,
        avg_completion_minutes: completion.avg_completion_minutes || 0,
        completion_rate: completion.completion_rate || user.completion || 0,
        total_hours_worked: completion.total_hours_worked || user.hours || 0,
      };
    });

    renderUserStatsCards(users);
  } catch (error) {
    console.error("Error loading user stats cards:", error);
  }
}

function renderUserStatsCards(users) {
  const containerId = "user-stats-cards-container";
  let container = document.getElementById(containerId);

  // Create container if not exists
  if (!container) {
    container = document.createElement("div");
    container.id = containerId;
    container.className =
      "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8";
    // Insert into the reports section (choose your location)
    const reportsSection = document.getElementById("reports-analytics");
    reportsSection?.insertBefore(container, reportsSection.firstChild);
  }

  container.innerHTML = "";

  users.forEach((user) => {
    const card = document.createElement("div");
    card.className =
      "bg-white p-4 rounded-lg shadow-lg flex flex-col justify-between";

    card.innerHTML = `
      <div>
        <h3 class="font-bold text-lg text-red-700 mb-2">${escapeHTML(
          user.user
        )}</h3>
        <p class="text-gray-600 mb-1"><span class="font-semibold">Tasks:</span> ${
          user.tasks
        }</p>
        <p class="text-gray-600 mb-1"><span class="font-semibold">Completion Rate:</span> ${
          user.completion_rate
        }%</p>
        <p class="text-gray-600 mb-1"><span class="font-semibold">Hours Worked:</span> ${
          user.total_hours_worked
        } hrs</p>
        <p class="text-gray-600 mb-1"><span class="font-semibold">Avg Completion Time (min):</span> ${
          user.avg_completion_minutes || 0
        } min</p>
      </div>
    `;
    container.appendChild(card);
  });
}

async function loadUserTaskAnalysis() {
  try {
    const userTasksTable = document.getElementById("user-tasks-table");
    if (!userTasksTable) return;

    const url = buildUrlWithParams(
      "/admin/reports/avg-tasks",
      globalDateFilter
    );
    const res = await Get(url);

    if (!res.success) {
      renderEmptyUserTasks("No task analysis data available");
      return;
    }

    renderUserTasksAnalysis(res.data || []);
  } catch (error) {
    console.error("Error loading user task analysis:", error);
    renderEmptyUserTasks("Unable to load task analysis data");
  }
}

function renderEmptyUserTasks(message) {
  const userTasksTable = document.getElementById("user-tasks-table");
  if (!userTasksTable) return;

  // Clear any existing content
  userTasksTable.innerHTML = "";

  // Add a message row
  const row = document.createElement("tr");
  row.innerHTML = `<td colspan="4" class="px-6 py-4 text-center text-gray-500">${escapeHTML(
    message
  )}</td>`;
  userTasksTable.appendChild(row);

  // Hide any existing card container
  const cardContainer = document.getElementById("user-tasks-cards-container");
  if (cardContainer) cardContainer.remove();
}
function getCurrentDateRange() {
  const filter =
    document.getElementById("user-stats-date-filter")?.value || "today";
  return getDateRange(filter);
}
function renderUserTasksAnalysis(data) {
  const userTasksTable = document.getElementById("user-tasks-table");
  if (!userTasksTable) return;

  userTasksTable.innerHTML = "";

  if (!data || data.length === 0) {
    renderEmptyUserTasks("No user task data available");
    return;
  }

  const isMobile = window.innerWidth < 768;

  if (isMobile) {
    // Create mobile cards
    const tableContainer = userTasksTable.closest(".overflow-x-auto");
    if (tableContainer) {
      const cardContainer = document.createElement("div");
      cardContainer.className = "grid grid-cols-1 gap-4 p-4";
      cardContainer.id = "user-tasks-cards-container";

      data.forEach((item) => {
        const card = document.createElement("div");
        card.className =
          "bg-white p-4 rounded-lg shadow border border-gray-100";

        card.innerHTML = `
          <div class="font-medium text-gray-800 text-lg mb-3">${escapeHTML(
            item.user || "Unknown"
          )}</div>
          <div class="grid grid-cols-2 gap-2 mb-2">
            <div>
              <span class="text-sm text-gray-500">Tasks</span>
              <p class="font-medium">${item.tasks || 0}</p>
            </div>
            <div>
              <span class="text-sm text-gray-500">Completion</span>
              <p class="font-medium">${item.completion || 0}%</p>
            </div>
          </div>
          <div>
            <span class="text-sm text-gray-500">Hours Worked</span>
            <p class="font-medium">${item.hours || 0} hrs</p>
          </div>
        `;

        cardContainer.appendChild(card);
      });

      // Replace table with cards
      const oldCards = document.getElementById("user-tasks-cards-container");
      if (oldCards) oldCards.remove();

      tableContainer.parentNode.insertBefore(cardContainer, tableContainer);
      tableContainer.classList.add("hidden", "md:block");
    }
  } else {
    // Desktop table view
    const tableContainer = userTasksTable.closest(".overflow-x-auto");
    const cardContainer = document.getElementById("user-tasks-cards-container");

    if (tableContainer) tableContainer.classList.remove("hidden", "md:block");
    if (cardContainer) cardContainer.remove();

    data.forEach((item) => {
      const row = document.createElement("tr");

      row.innerHTML = `
        <td class="px-6 py-4">${escapeHTML(item.user || "Unknown")}</td>
        <td class="px-6 py-4">${item.tasks || 0}</td>
        <td class="px-6 py-4">${item.completion || 0}%</td>
        <td class="px-6 py-4">${item.hours || 0} hrs</td>
      `;

      userTasksTable.appendChild(row);
    });
  }
}

window.addEventListener("resize", function () {
  // Debounce the resize event
  clearTimeout(window.resizeTimer);
  window.resizeTimer = setTimeout(function () {
    loadActivityLog();
    loadUserTaskAnalysis();
  }, 250);
});

// Add refresh functionality
const refreshButton = document.getElementById("refresh-reports");
if (refreshButton) {
  refreshButton.addEventListener("click", async () => {
    try {
      // Show loading indicator
      refreshButton.disabled = true;
      refreshButton.innerHTML =
        '<i class="fas fa-spinner fa-spin"></i> Refreshing...';

      // Attempt to refresh all data with individual try/catch blocks
      try {
        await loadSummary();
      } catch (e) {
        console.error("Error refreshing summary:", e);
      }
      try {
        await loadDashboardStats();
      } catch (e) {
        console.error("Error refreshing dashboard stats:", e);
      }
      try {
        await renderTaskSummary();
      } catch (e) {
        console.error("Error refreshing task summary:", e);
      }
      try {
        await renderDailyTasks();
      } catch (e) {
        console.error("Error refreshing daily tasks:", e);
      }
      try {
        await renderMostActiveUsers();
      } catch (e) {
        console.error("Error refreshing active users:", e);
      }
      try {
        await loadActivityLog();
      } catch (e) {
        console.error("Error refreshing activity log:", e);
      }

      const period = encodeURIComponent(
        document.getElementById("growth-period")?.value || "monthly"
      );

      try {
        await renderUserGrowth(period);
      } catch (e) {
        console.error("Error refreshing user growth:", e);
      }
      try {
        await renderActivityHeatmap();
      } catch (e) {
        console.error("Error refreshing activity heatmap:", e);
      }
      try {
        await renderProductivityScore();
      } catch (e) {
        console.error("Error refreshing productivity score:", e);
      }
      try {
        await renderProductiveHours();
      } catch (e) {
        console.error("Error refreshing productive hours:", e);
      }
      try {
        await loadUserTaskAnalysis();
      } catch (e) {
        console.error("Error refreshing user task analysis:", e);
      }
    } catch (error) {
      console.error("Error refreshing data:", error);
    } finally {
      // Reset button state
      refreshButton.disabled = false;
      refreshButton.innerHTML =
        '<i class="fas fa-sync-alt mr-2"></i> Refresh';
    }
  });
}
