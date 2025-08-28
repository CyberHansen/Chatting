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
    
    const sendButton = document.getElementById('sendButton');
    const chatLogoutBtn = document.getElementById('chatLogoutBtn');
    let currentUser = JSON.parse(localStorage.getItem('currentUser'));
    let currentUsername = localStorage.getItem('currentUsername');
    
    // Polling configuration
    let pollingInterval = null;
    let lastMessageId = null;
    let isPolling = false;
    const POLL_FREQUENCY = 2000;
    const displayedMessages = new Set();

    // Check session on load
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
        if (!session && !currentUser) {
            console.log('🔍 No valid session or user in localStorage, redirecting to login');
            window.location.href = 'login.html';
            return;
        }
        if (session && session.user) {
            currentUser = session.user;
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            if (!currentUsername) {
                supabaseClient.from('usernames')
                    .select('username')
                    .eq('user_id', session.user.id)
                    .single()
                    .then(({ data, error }) => {
                        if (data) {
                            currentUsername = data.username;
                            localStorage.setItem('currentUsername', currentUsername);
                        } else if (error) {
                            console.error('💥 Error fetching username:', error);
                        }
                    });
            }
        }
        initializeChat();
    }).catch(error => {
        console.error('💥 Error checking session:', error);
        showError('Failed to verify session');
    });

    async function initializeChat() {
        updateStatus('Loading messages...', 'loading');
        await loadMessages();
        setupScrollTracking();
        startPolling();
        updateStatus('Connected (Polling Active)', 'connected');
    }

    async function loadMessages() {
        try {
            const { data, error } = await supabaseClient
                .from('messages')
                .select('*')
                .order('created_at', { ascending: true })
                .limit(50);

            if (error) {
                console.error('💥 Error loading messages:', error);
                showError('Failed to load messages');
                return;
            }

            const messagesContainer = document.getElementById('messagesContainer');
            messagesContainer.innerHTML = data.length ? '' : '<div class="empty-state">No messages yet. Be the first to say hello! 👋</div>';
            
            displayedMessages.clear();
            data.forEach(addMessage);
            
            if (data.length > 0) {
                lastMessageId = Math.max(...data.map(msg => msg.id));
            }
            
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        } catch (error) {
            console.error('💥 Error in loadMessages:', error);
            showError('Failed to load messages');
        }
    }

    function startPolling() {
        if (isPolling) return;
        
        isPolling = true;
        console.log('📡 Starting message polling...');
        
        pollingInterval = setInterval(async () => {
            await pollForNewMessages();
        }, POLL_FREQUENCY);
        
        document.addEventListener('visibilitychange', () => {
            if (pollingInterval) {
                clearInterval(pollingInterval);
                const frequency = document.hidden ? 10000 : POLL_FREQUENCY;
                pollingInterval = setInterval(pollForNewMessages, frequency);
            }
        });
    }

    let userHasScrolled = false;
    let autoScrollEnabled = true;

    async function pollForNewMessages() {
        if (!currentUser) return;
        
        try {
            let query = supabaseClient
                .from('messages')
                .select('*')
                .order('created_at', { ascending: true });
            
            if (lastMessageId) {
                query = query.gt('id', lastMessageId);
            }
            
            const { data: newMessages, error } = await query;
            
            if (error) {
                console.error('💥 Polling error:', error);
                return;
            }
            
            if (newMessages && newMessages.length > 0) {
                console.log(`📩 Found ${newMessages.length} new messages`);
                
                const messagesContainer = document.getElementById('messagesContainer');
                const wasAtBottom = isUserAtBottom(messagesContainer);
                
                newMessages.forEach(message => {
                    addMessage(message);
                    lastMessageId = Math.max(lastMessageId || 0, message.id);
                });
                
                if (wasAtBottom || autoScrollEnabled) {
                    messagesContainer.scrollTop = messagesContainer.scrollHeight;
                }
            }
            
        } catch (error) {
            console.error('💥 Polling failed:', error);
        }
    }

    function isUserAtBottom(container) {
        const threshold = 50;
        return container.scrollTop + container.clientHeight >= container.scrollHeight - threshold;
    }

    function setupScrollTracking() {
        const messagesContainer = document.getElementById('messagesContainer');
        let scrollTimeout;

        messagesContainer.addEventListener('scroll', () => {
            clearTimeout(scrollTimeout);
            
            scrollTimeout = setTimeout(() => {
                const isAtBottom = isUserAtBottom(messagesContainer);
                
                if (isAtBottom) {
                    autoScrollEnabled = true;
                    userHasScrolled = false;
                } else {
                    autoScrollEnabled = false;
                    userHasScrolled = true;
                }
            }, 100);
        });
    }

    function addMessage(message) {
        if (!message || displayedMessages.has(message.id)) {
            return;
        }
        
        displayedMessages.add(message.id);

        const messagesContainer = document.getElementById('messagesContainer');
        const emptyState = messagesContainer.querySelector('.empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        const messageDiv = document.createElement('div');
        messageDiv.className = 'message';
        if (message.user_id === currentUser?.id) {
            messageDiv.classList.add('own-message');
        }
        messageDiv.setAttribute('data-message-id', message.id);
        messageDiv.innerHTML = `
            <div class="message-username">${escapeHtml(message.username)}</div>
            <div class="message-text">${escapeHtml(message.content)}</div>
            <div class="message-time">${new Date(message.created_at).toLocaleTimeString()}</div>
        `;
        
        messagesContainer.appendChild(messageDiv);
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    sendButton.addEventListener('click', async () => {
        const messageInput = document.getElementById('messageInput');
        const message = messageInput.value.trim();

        if (!message) {
            showError('Please enter a message');
            return;
        }

        if (!currentUsername || !currentUser) {
            showError('User data missing, please log in again');
            return;
        }

        sendButton.disabled = true;
        updateStatus('Sending...', 'sending');

        try {
            const { data: inserted, error } = await supabaseClient
                .from('messages')
                .insert({
                    user_id: currentUser.id,
                    username: currentUsername,
                    content: message
                })
                .select();

            if (error) {
                console.error('💥 Send message error:', error);
                throw error;
            }

            console.log('✅ Message sent successfully:', inserted[0]);
            
            addMessage(inserted[0]);
            lastMessageId = Math.max(lastMessageId || 0, inserted[0].id);
            
            const messagesContainer = document.getElementById('messagesContainer');
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
            
            autoScrollEnabled = true;
            userHasScrolled = false;
            
            messageInput.value = '';
            updateStatus('Connected (Polling Active)', 'connected');

        } catch (error) {
            console.error('💥 Failed to send message:', error);
            showError('Failed to send message');
        } finally {
            sendButton.disabled = false;
        }
    });

    document.getElementById('messageInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendButton.click();
        }
    });

    chatLogoutBtn.addEventListener('click', async () => {
        try {
            if (pollingInterval) {
                clearInterval(pollingInterval);
                isPolling = false;
            }
            
            await supabaseClient.auth.signOut();
            localStorage.removeItem('currentUser');
            localStorage.removeItem('currentUsername');
            window.location.href = 'login.html';
        } catch (error) {
            showError('Failed to sign out');
        }
    });

    window.addEventListener('beforeunload', () => {
        if (pollingInterval) {
            clearInterval(pollingInterval);
        }
    });

    function showError(message) {
        const statusEl = document.getElementById('status');
        if (statusEl) {
            statusEl.textContent = message;
            statusEl.className = `status error`;
        }
    }

    function updateStatus(message, type = '') {
        const statusEl = document.getElementById('status');
        if (statusEl) {
            statusEl.textContent = message;
            statusEl.className = `status ${type}`;
        }
    }
});