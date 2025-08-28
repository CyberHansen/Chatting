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
    
    const loginBtn = document.getElementById('loginBtn');

    // Handle auth state changes
    supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
            localStorage.setItem('currentUser', JSON.stringify(session.user));
            window.location.href = 'chat.html';
        }
    });

    loginBtn.addEventListener('click', async () => {
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!email || !password) {
            showError('Please fill in all fields');
            return;
        }

        loginBtn.disabled = true;
        loginBtn.innerHTML = '<span class="loading"></span> Signing in...';
        hideMessages();

        try {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email, password
            });

            if (error) throw error;

            showSuccess('Login successful! Redirecting to chat...');

        } catch (error) {
            showError(error.message || 'An unexpected error occurred');
        } finally {
            loginBtn.disabled = false;
            loginBtn.innerHTML = 'Sign In';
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