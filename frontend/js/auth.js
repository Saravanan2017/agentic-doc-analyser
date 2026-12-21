/**
 * Authentication Page Handlers (Login & Registration)
 */
(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const forgotBtn = document.getElementById('forgotPasswordLink');

    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const submitBtn = loginForm.querySelector('button[type="submit"]');

        if (!email || !password) {
          window.ADIA_UI.showToast('Please enter both email and password.', 'error');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';

        try {
          await window.ADIA_API.auth.login({ email, password });
          window.ADIA_UI.showToast('Welcome back! Redirecting to dashboard...', 'success');
          setTimeout(() => {
            window.location.href = 'dashboard.html';
          }, 500);
        } catch (err) {
          window.ADIA_UI.showToast(err.message || 'Login failed.', 'error');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In';
        }
      });
    }

    if (forgotBtn) {
      forgotBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail')?.value.trim();
        window.ADIA_UI.showToast(
          email
            ? `Password reset instructions sent to ${email} (demo mode).`
            : 'Enter your email address first to receive a reset link.',
          email ? 'info' : 'warning'
        );
      });
    }

    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('regName').value.trim();
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirmPassword = document.getElementById('regConfirmPassword').value;
        const submitBtn = registerForm.querySelector('button[type="submit"]');

        if (!name || !email || !password) {
          window.ADIA_UI.showToast('Please complete all required fields.', 'error');
          return;
        }
        if (password.length < 6) {
          window.ADIA_UI.showToast('Password must be at least 6 characters.', 'error');
          return;
        }
        if (password !== confirmPassword) {
          window.ADIA_UI.showToast('Passwords do not match.', 'error');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating account...';

        try {
          await window.ADIA_API.auth.register({ name, email, password });
          window.ADIA_UI.showToast('Account created! Launching workspace...', 'success');
          setTimeout(() => {
            window.location.href = 'dashboard.html';
          }, 500);
        } catch (err) {
          window.ADIA_UI.showToast(err.message || 'Registration failed.', 'error');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Create Account';
        }
      });
    }
  });
})(window, document);

