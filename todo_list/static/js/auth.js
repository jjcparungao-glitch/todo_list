import { Post } from "./api.js";
import { showToast } from "./toast.js";
// Elements
const loginSection = document.getElementById("login-section");
const signupSection = document.getElementById("signup-section");
const showSignupBtn = document.getElementById("show-signup");
const showLoginBtn = document.getElementById("show-login");
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");

// Toggle
showSignupBtn?.addEventListener("click", () => {
  loginSection.classList.add("hidden");
  signupSection.classList.remove("hidden");
});

showLoginBtn?.addEventListener("click", () => {
  signupSection.classList.add("hidden");
  loginSection.classList.remove("hidden");
});

document.addEventListener("DOMContentLoaded", () => {
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
});

// Login form handler
function handleLogin(e) {
  e.preventDefault();
  const formData = new FormData(loginForm);
  const email = (formData.get("email") || "").trim().toLowerCase();
  const password = formData.get("password") || "";
  const userData = { email, password };
  if (!userData.email || !userData.password) {
    return showToast("All fields are required", "error");
  }
  if (!isEmail(userData.email)) {
    return showToast("Invalid email", "error");
  }
  submitLogin(userData);
}
// Simple email check
function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// handle signup form submit
function handleSignup(e) {
  e.preventDefault();
  const formData = new FormData(signupForm);
  const userData = {
    full_name: (formData.get("full_name") || "").trim(),
    email: (formData.get("email") || "").trim().toLowerCase(),
    password: formData.get("password") || "",
    confirm_password: formData.get("confirm_password") || "",
    role: "user",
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
    console.log(res);
    if (res.success) {
      showToast(res.message || "Signed up successfully", "success");
      signupForm.reset();
      signupSection.classList.add("hidden");
      loginSection.classList.remove("hidden");
    } else {
      showToast(res.message || "Signup failed", "error");
      console.log(res);
    }
  } catch (error) {
    console.log("Signup error:", error);
    console.log("Signup error payload:", error?.response?.data);
    const msg = error?.response?.data?.message || "Signup failed";
    showToast(msg, "error");
  }
}

async function submitLogin(userData) {
  try {
    const res = await Post("/auth/login", userData);
    if (res.success) {
      showToast(res.message || "Logged in successfully", "success");
      loginForm.reset();

      //redirect to home
      window.location.href = "/";
    } else {
      showToast(res.message || "Login failed", "error");
      console.log(res);
    }
  } catch (error) {
    showToast(error.response.data.message || "Login failed", "error");
  }
}
//add event listener to signup form and login form
loginForm?.addEventListener("submit", handleLogin);
signupForm?.addEventListener("submit", handleSignup);
