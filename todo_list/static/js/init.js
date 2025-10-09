import { Post } from "./api.js";
import { showToast } from "./toast.js";

// Elements
const signupForm = document.getElementById("signup-form");

// handle signup form submit
signupForm.addEventListener("submit", handleSignup);

document.addEventListener("DOMContentLoaded", () => {
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
});

function handleSignup(e) {
  e.preventDefault();

  const formData = new FormData(signupForm);
  const userData = {
    full_name: (formData.get("full_name") || "").trim(),
    email: (formData.get("email") || "").trim().toLowerCase(),
    password: formData.get("password") || "",
    confirm_password: formData.get("confirm_password") || "",
    role: "admin",
  };

  if (
    !userData.full_name ||
    !userData.email ||
    !userData.password ||
    !userData.confirm_password
  ) {
    return showToast("All fields are required", "error");
  }

  if (!isEmail(userData.email)) {
    return showToast("Invalid email", "error");
  }

  if (userData.password.length < 8) {
    return showToast("Password must be at least 8 characters", "error");
  }

  if (userData.password !== userData.confirm_password) {
    return showToast("Passwords do not match", "error");
  }

  submitSignup(userData);
}

async function submitSignup(userData) {
  try {
    const res = await Post("/auth/signup", userData);

    if (res.success) {
      showToast(res.message || "Admin created successfully", "success");
      signupForm.reset();

      // Redirect to login page
      window.location.href = "/login";
    } else {
      showToast(res.message || "Signup failed", "error");
      console.log(res);
    }
  } catch (error) {
    console.log("Signup error:", error);
    const msg = error?.response?.data?.message || "Signup failed";
    showToast(msg, "error");
  }
}

// helper: simple email regex
function isEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}