// config.js - Secure configuration that hides keys from repository
class Config {
    constructor() {
        this.supabaseUrl = null;
        this.supabaseAnonKey = null;
        this.initialized = false;
    }

    async initialize() {
        if (this.initialized) return;

        try {
            // Try to load from external config file first
            await this.loadFromConfigFile();
            this.initialized = true;
        } catch (error) {
            console.error('Configuration error:', error);
            throw new Error('Failed to load configuration');
        }
    }

    async loadFromConfigFile() {
        try {
            // This will be gitignored, so keys stay out of repository
            const response = await fetch('./config.private.json');
            if (!response.ok) {
                throw new Error('Config file not found');
            }
            const config = await response.json();
            
            this.supabaseUrl = config.supabaseUrl;
            this.supabaseAnonKey = config.supabaseAnonKey;
        } catch (error) {
            // Fallback - but you should avoid this and use the config file
            console.error('Could not load config file, using fallback');
            throw new Error('Configuration file missing. Please create config.private.json');
        }
    }

    getSupabaseUrl() {
        if (!this.initialized) {
            throw new Error('Config not initialized');
        }
        return this.supabaseUrl;
    }

    getSupabaseAnonKey() {
        if (!this.initialized) {
            throw new Error('Config not initialized');
        }
        return this.supabaseAnonKey;
    }

    validate() {
        if (!this.supabaseUrl || !this.supabaseAnonKey) {
            throw new Error('Invalid configuration');
        }
        return true;
    }
}

// Export singleton
window.AppConfig = new Config();