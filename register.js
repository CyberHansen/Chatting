document.addEventListener('DOMContentLoaded', async () => {
    // Initialize secure config first
    try {
        await window.AppConfig.initialize();
        window.AppConfig.validate();
    } catch (error) {
        console.error('Config error:', error);
        document.body.innerHTML = '<div style="color: red; padding: 20px; text-align: center;"><h2>Configuration Error</h2><p>Unable to load app settings. Please check your setup.</p></div>';
        return;
    }

    const supabaseClient = supabase.createClient(
        window.AppConfig.getSupabaseUrl(),
        window.AppConfig.getSupabaseAnonKey()
    );
    
    const signupBtn = document.getElementById('signupBtn');

    // Handle auth state changes
    supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
            localStorage.setItem('currentUser', JSON.stringify(session.user));
            window.location.href = 'username.html';
        }
    });

    signupBtn.addEventListener('click', async () => {
        const email = document.getElementById('signupEmail').value.trim();
        const password = document.getElementById('signupPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (!email || !password || !confirmPassword) {
            showError('Please fill in all fields');
            return;
        }

        if (password.length < 6) {
            showError('Password must be at least 6 characters long');
            return;
        }

        if (password !== confirmPassword) {
            showError('Passwords do not match');
            return;
        }

        signupBtn.disabled = true;
        signupBtn.innerHTML = '<span class="loading"></span> Creating account...';
        hideMessages();

        try {
            const { data, error } = await supabaseClient.auth.signUp({
                email, password
            });

            if (error) throw error;

            if (data?.user) {
                showSuccess('Account created! Redirecting to username selection...');
            } else {
                showError('Account creation failed unexpectedly');
            }

        } catch (error) {
            showError(error.message || 'An unexpected error occurred');
        } finally {
            signupBtn.disabled = false;
            signupBtn.innerHTML = 'Create Account';
        }
    });

    function showError(message) {
        const errorEl = document.getElementById('errorMessage');
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    function showSuccess(message) {
        const successEl = document.getElementById('successMessage');
        if (successEl) {
            successEl.textContent = message;
            successEl.classList.remove('hidden');
        }
    }

    function hideMessages() {
        const errorEl = document.getElementById('errorMessage');
        const successEl = document.getElementById('successMessage');
        if (errorEl) errorEl.classList.add('hidden');
        if (successEl) successEl.classList.add('hidden');
    }
});