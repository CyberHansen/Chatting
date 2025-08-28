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
    
    const saveUsernameBtn = document.getElementById('saveUsernameBtn');
    const logoutBtn = document.getElementById('logoutBtn');

    // Verify session on load
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
        if (!session) {
            console.log('🔍 No valid session, redirecting to login');
            window.location.href = 'login.html';
            return;
        }
        console.log('🔑 Session verified, user_id:', session.user.id, 'email:', session.user.email);
        localStorage.setItem('currentUser', JSON.stringify(session.user));
    }).catch(error => {
        console.error('💥 Error checking session:', error);
        showError('Failed to verify session');
    });

    saveUsernameBtn.addEventListener('click', async () => {
        const username = document.getElementById('usernameInput').value.trim();
        const { data: { session } } = await supabaseClient.auth.getSession();

        if (!session) {
            showError('Please log in again');
            return;
        }

        console.log('👤 Attempting to save username:', username, 'for user_id:', session.user.id);

        if (!username) {
            showError('Please enter a username');
            return;
        }

        if (username.length < 2) {
            showError('Username must be at least 2 characters long');
            return;
        }

        saveUsernameBtn.disabled = true;
        saveUsernameBtn.innerHTML = '<span class="loading"></span> Saving...';
        hideMessages();

        try {
            const { data: existing, error: checkError } = await supabaseClient
                .from('usernames')
                .select('user_id')
                .eq('username', username)
                .single();

            console.log('🔍 Check existing username result:', { existing, checkError });

            if (checkError && checkError.code !== 'PGRST116') {
                console.error('❌ Error checking username:', checkError);
                throw checkError;
            }
            if (existing) throw new Error('Username is already taken');

            const upsertData = {
                user_id: session.user.id,
                username
            };
            console.log('📝 Upsert data:', upsertData);

            const { error } = await supabaseClient
                .from('usernames')
                .upsert(upsertData, { onConflict: 'user_id' });

            if (error) {
                console.error('💥 Upsert error details:', error);
                throw error;
            }

            console.log('✅ Username saved successfully');
            localStorage.setItem('currentUsername', username);
            window.location.href = 'chat.html';

        } catch (error) {
            console.error('💥 Username upsert failed:', error);
            showError(error.message || 'Failed to save username');
        } finally {
            saveUsernameBtn.disabled = false;
            saveUsernameBtn.innerHTML = 'Continue to Chat';
        }
    });

    logoutBtn.addEventListener('click', async () => {
        try {
            await supabaseClient.auth.signOut();
            localStorage.removeItem('currentUser');
            window.location.href = 'login.html';
        } catch (error) {
            showError('Failed to sign out');
        }
    });

    function showError(message) {
        const errorEl = document.getElementById('usernameError');
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    function hideMessages() {
        const errorEl = document.getElementById('usernameError');
        if (errorEl) errorEl.classList.add('hidden');
    }
});