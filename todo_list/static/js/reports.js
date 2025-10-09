import { Get } from "./api.js";

// Store chart instances
const chartInstances = {
  taskStatus: null,
  tasksPerDay: null,
  mostActive: null,
};

document.addEventListener("DOMContentLoaded", async () => {
  try {
    // Add to chartInstances
    chartInstances.userGrowth = null;
    chartInstances.productivity = null;
    chartInstances.productiveHours = null;

    // Initialize all charts and data
    await loadSummary();
    await loadDashboardStats(); // New dashboard stats
    await renderTaskSummary();
    await renderDailyTasks();
    await renderMostActiveUsers();
    await loadActivityLog();

    // Initialize new charts
    await renderUserGrowth();
    await renderActivityHeatmap();
    await renderProductivityScore();
    await renderProductiveHours();
    await loadUserTaskAnalysis();

    // Set up event listeners
    const growthPeriod = document.getElementById("growth-period");
    if (growthPeriod) {
      growthPeriod.addEventListener("change", () => {
        renderUserGrowth(growthPeriod.value);
      });
    }

    const filterBtn = document.getElementById("filter-tasks");
    if (filterBtn) {
      filterBtn.addEventListener("click", () => {
        const startDate = document.getElementById("task-start-date").value;
        const endDate = document.getElementById("task-end-date").value;
        loadUserTaskAnalysis(startDate, endDate);
      });
    }
  } catch (error) {
    console.error("Error initializing reports:", error);
  }
});

async function loadSummary() {
  try {
    const res = await Get("/admin/reports/totals");
    console.log("Summary data:", res);
    if (res.success) {
      document.getElementById("dashboard-total-users").textContent =
        res.total_users;
      document.getElementById("total-users").textContent = res.total_users;
      document.getElementById("active-users").textContent = res.active_users;
      document.getElementById("total-tasks").textContent = res.total_tasks;
      document.getElementById("total-logs").textContent = res.total_logs;
    }
  } catch (error) {
    console.error("Error loading summary data:", error);
  }
}

async function renderTaskSummary() {
  try {
    const res = await Get("/admin/reports/task-summary");
    if (!res.success) return;

    const canvas = document.getElementById("taskStatusChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
    if (chartInstances.taskStatus) {
      chartInstances.taskStatus.destroy();
    }

    // Create new chart
    chartInstances.taskStatus = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: res.labels,
        datasets: [
          {
            data: res.data,
            backgroundColor: [
              "#4f46e5", // Pending (Blue)
              "#f59e0b", // In-progress (Amber)
              "#d97706", // Paused (Yellow-Orange)
              "#16a34a", // Completed (Green)
            ],
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: "bottom" },
          title: {
            display: true,
            text: "Task Status Distribution",
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering task summary chart:", error);
  }
}

async function renderDailyTasks() {
  try {
    const res = await Get("/admin/reports/daily-tasks");
    if (!res.success) return;

    const canvas = document.getElementById("tasksPerDayChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
    if (chartInstances.tasksPerDay) {
      chartInstances.tasksPerDay.destroy();
    }

    // Create new chart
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
        plugins: {
          title: {
            display: true,
            text: "Tasks Created Per Day",
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering daily tasks chart:", error);
  }
}

async function renderMostActiveUsers() {
  try {
    const res = await Get("/admin/reports/most-active-users");
    if (!res.success) return;

    const canvas = document.getElementById("mostActiveChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
    if (chartInstances.mostActive) {
      chartInstances.mostActive.destroy();
    }

    // Create new chart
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
          title: {
            display: true,
            text: "Most Active Users",
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering most active users chart:", error);
  }
}

async function loadActivityLog() {
  try {
    const res = await Get("/admin/reports/recent-activity");
    if (!res.success) return;

    const table = document.getElementById("activity-table");
    if (!table) return;

    // Format timestamp to be more readable
    const formatTimestamp = (timestamp) => {
      const date = new Date(timestamp);
      return date.toLocaleString();
    };

    table.innerHTML = res.activity
      .map(
        (a) => `
        <tr class="border-b hover:bg-gray-50">
          <td class="px-4 py-2 font-medium">${escapeHTML(
            a.user || "System"
          )}</td>
          <td class="px-4 py-2">${escapeHTML(a.action)}</td>
          <td class="px-4 py-2 text-gray-600">${formatTimestamp(
            a.timestamp
          )}</td>
        </tr>`
      )
      .join("");
  } catch (error) {
    console.error("Error loading activity log:", error);
  }
}

async function loadDashboardStats() {
  try {
    // Load avg tasks per user
    const tasksRes = await Get("/admin/reports/avg-tasks-per-user");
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
    const res = await Get(`/admin/reports/user-growth?period=${period}`);
    if (!res.success) return;

    const canvas = document.getElementById("userGrowthChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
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
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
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
    const res = await Get("/admin/reports/activity-heatmap");
    if (!res.success) return;

    const container = document.getElementById("activityHeatmap");
    container.innerHTML = "";

    // Create heatmap grid with explicit width control
    const grid = document.createElement("div");
    grid.className = "grid-cols-25 gap-1";

    // Add header (hours)
    grid.appendChild(createCell("", "header"));
    for (let hour of res.xLabels) {
      // Only show every other hour on smaller screens
      const hourCell = createCell(hour, "header-hour");
      grid.appendChild(hourCell);
    }

    // Add rows with responsive layout
    const maxValue = Math.max(...res.data.flat(), 1); // Ensure non-zero max

    res.data.forEach((dayData, dayIndex) => {
      // Add day label
      grid.appendChild(createCell(res.yLabels[dayIndex], "header-day"));

      // Add hour cells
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
      "h-6 w-full hover:ring-1 hover:ring-gray-400 transition-all";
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
    const res = await Get("/admin/reports/productivity-score");
    if (!res.success) return;

    document.getElementById(
      "overall-productivity"
    ).textContent = `${res.overall_score}%`;

    const canvas = document.getElementById("productivityChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
    if (chartInstances.productivity) {
      chartInstances.productivity.destroy();
    }

    // Only display top 5 users for readability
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
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering productivity chart:", error);
  }
}

// Productive Hours Chart
async function renderProductiveHours() {
  try {
    const res = await Get("/admin/reports/productive-hours");
    if (!res.success) return;

    document.getElementById(
      "total-productive-hours"
    ).textContent = `${escapeHTML(res.total_hours)} hrs`;

    const canvas = document.getElementById("productiveHoursChart");
    const ctx = canvas.getContext("2d");

    // Destroy existing chart if it exists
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
          legend: {
            position: "right",
            labels: {
              boxWidth: 12,
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("Error rendering productive hours chart:", error);
  }
}

// User Task Analysis Table
async function loadUserTaskAnalysis(startDate = null, endDate = null) {
  try {
    const url = buildUrlWithParams("/admin/reports/avg-tasks-per-user", {
      start_date: startDate,
      end_date: endDate,
    });

    const taskRes = await Get(url);
    const prodRes = await Get("/admin/reports/productivity-score");
    const hoursRes = await Get("/admin/reports/productive-hours");

    if (!taskRes.success) return;

    const table = document.getElementById("user-tasks-table");
    if (!table) return;

    // Combine data from all responses
    const userData = {};

    // Add task counts
    taskRes.user_data.forEach((user) => {
      userData[user.name] = {
        name: user.name,
        tasks: user.tasks,
        completion: 0,
        hours: 0,
      };
    });

    // Add completion rates
    if (prodRes.success) {
      prodRes.users.forEach((user) => {
        if (userData[user.name]) {
          userData[user.name].completion = user.score;
        }
      });
    }

    // Add hours worked
    if (hoursRes.success) {
      hoursRes.labels.forEach((name, i) => {
        if (userData[name]) {
          userData[name].hours = hoursRes.data[i];
        }
      });
    }

    // Convert to array and sort by task count
    const sortedUsers = Object.values(userData).sort(
      (a, b) => b.tasks - a.tasks
    );

    table.innerHTML = "";

    sortedUsers.forEach((user) => {
      const tr = document.createElement("tr");
      tr.className = "hover:bg-gray-50";

      const tdName = document.createElement("td");
      tdName.className = "px-6 py-3";
      tdName.textContent = user.name;

      const tdTasks = document.createElement("td");
      tdTasks.className = "px-6 py-3";
      tdTasks.textContent = user.tasks;

      const tdCompletion = document.createElement("td");
      tdCompletion.className = "px-6 py-3";
      tdCompletion.textContent = `${user.completion.toFixed(1)}%`;

      const tdHours = document.createElement("td");
      tdHours.className = "px-6 py-3";
      tdHours.textContent = `${user.hours.toFixed(1)} hrs`;

      tr.append(tdName, tdTasks, tdCompletion, tdHours);
      table.appendChild(tr);
    });
  } catch (error) {
    console.error("Error loading user task analysis:", error);
  }
}

// Add refresh functionality
const refreshButton = document.getElementById("refresh-reports");
if (refreshButton) {
  refreshButton.addEventListener("click", async () => {
    try {
      await loadSummary();
      await loadDashboardStats();
      await renderTaskSummary();
      await renderDailyTasks();
      await renderMostActiveUsers();
      await loadActivityLog();
      const period = encodeURIComponent(
        document.getElementById("growth-period")?.value || "monthly"
      );
      renderUserGrowth(period);
      await renderActivityHeatmap();
      await renderProductivityScore();
      await renderProductiveHours();
      await loadUserTaskAnalysis();
    } catch (error) {
      console.error("Error refreshing data:", error);
    }
  });
}
