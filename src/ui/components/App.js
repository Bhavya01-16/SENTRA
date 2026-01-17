// Import Spectrum Web Components
import "@spectrum-web-components/button/sp-button.js";
import "@spectrum-web-components/theme/sp-theme.js";

import { LitElement, html, css } from "lit";
import { customElement, property, state } from "lit/decorators.js";

import { RuntimeType } from "https://new.express.adobe.com/static/add-on-sdk/sdk.js";

@customElement("add-on-app")
export class App extends LitElement {
    @property({ type: Object })
    addOnUISdk;

    @state()
    _sandboxProxy;

    @state()
    _brandScore = null;

    @state()
    _violations = [];

    @state()
    _loading = false;

    @state()
    _designJson = "";

    @state()
    _originalJson = null;  // RAW OCR/DOCUMENT JSON
    @state()
    _fixedJson = null;     // AFTER AUTO FIX
    @state()
    _outputHtml = "";
    @state()
    _finalImageUrl = null;
    @state()
    _showOutput = false;

    @state()
    _viewMode = "checker"; // "checker" or "dashboard"

    @state()
    _darkMode = true; // Default dark mode

    @state()
    _currentViolations = []; // Store violations for suggestion clicks

    static get styles() {
        return css`
            :root {
                --bg: #0B0F19;
                --card: #020617;
                --border: #1F2937;
                --text: #E5E7EB;
                --muted: #9CA3AF;
                --primary: #FA0F00;
                --success: #00F5A0;
                --trail: #FA0F00;
            }

            body.light {
                --bg: #F8FAFC;
                --card: #FFFFFF;
                --border: #E5E7EB;
                --text: #020617;
                --muted: #475569;
            }

            * {
                box-sizing: border-box;
            }

            .container {
                font-family: 'Inter', sans-serif;
                padding: 20px;
                max-width: 600px;
                margin: 0 auto;
                background: var(--bg);
                color: var(--text);
                transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
                position: relative;
                animation: fadeIn 0.5s ease-in;
            }

            @keyframes fadeIn {
                from {
                    opacity: 0;
                    transform: translateY(10px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }

            @keyframes slideIn {
                from {
                    opacity: 0;
                    transform: translateX(-20px);
                }
                to {
                    opacity: 1;
                    transform: translateX(0);
                }
            }

            @keyframes pulse {
                0%, 100% {
                    opacity: 1;
                }
                50% {
                    opacity: 0.7;
                }
            }

            @keyframes glow {
                0%, 100% {
                    box-shadow: 0 0 5px var(--primary);
                }
                50% {
                    box-shadow: 0 0 20px var(--primary), 0 0 30px var(--primary);
                }
            }

            h2 {
                margin: 0 0 20px 0;
                font-size: 24px;
                font-weight: 600;
                animation: slideIn 0.6s ease-out;
                transition: transform 0.3s ease;
            }

            h2:hover {
                transform: translateX(5px);
            }

            h3 {
                margin: 20px 0 10px 0;
                font-size: 16px;
                font-weight: 600;
            }

            textarea {
                width: 100%;
                height: 240px;
                background: var(--card);
                border: 1px solid var(--border);
                border-radius: 14px;
                padding: 16px;
                color: var(--text);
                font-family: monospace;
                font-size: 13px;
                resize: vertical;
                box-sizing: border-box;
                transition: all 0.3s ease;
            }

            textarea:focus {
                outline: none;
                border-color: var(--primary);
                box-shadow: 0 0 0 3px rgba(250, 15, 0, 0.1);
                transform: translateY(-2px);
            }

            .button-container {
                display: flex;
                gap: 10px;
                margin: 14px 0;
                flex-wrap: wrap;
            }

            sp-button {
                flex: 1;
                min-width: 150px;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                position: relative;
                overflow: hidden;
                animation: buttonEntrance 0.6s ease-out;
                animation-fill-mode: both;
            }

            @keyframes buttonEntrance {
                from {
                    opacity: 0;
                    transform: translateY(20px) scale(0.9);
                }
                to {
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }

            .button-container sp-button:nth-child(1) {
                animation-delay: 0.1s;
            }

            .button-container sp-button:nth-child(2) {
                animation-delay: 0.2s;
            }

            sp-button::before {
                content: '';
                position: absolute;
                top: 50%;
                left: 50%;
                width: 0;
                height: 0;
                border-radius: 50%;
                background: rgba(255, 255, 255, 0.3);
                transform: translate(-50%, -50%);
                transition: width 0.6s ease, height 0.6s ease;
                pointer-events: none;
            }

            sp-button:hover {
                transform: translateY(-3px) scale(1.05);
                box-shadow: 0 6px 20px rgba(250, 15, 0, 0.4);
            }

            sp-button:active {
                transform: translateY(-1px) scale(1.02);
            }

            sp-button:hover::before {
                width: 300px;
                height: 300px;
            }

            sp-button[variant="accent"]:hover {
                box-shadow: 0 6px 20px rgba(0, 245, 160, 0.4);
            }

            sp-button:disabled {
                opacity: 0.5;
                cursor: not-allowed;
                animation: none;
            }

            sp-button:disabled:hover {
                transform: none !important;
                box-shadow: none !important;
            }

            .secondary {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
                border: none !important;
                color: white !important;
            }

            .secondary:hover {
                background: linear-gradient(135deg, #764ba2 0%, #667eea 100%) !important;
                transform: translateY(-2px) scale(1.02) !important;
                box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4) !important;
            }

            #output {
                margin-top: 26px;
                background: var(--card);
                border: 1px solid var(--border);
                border-radius: 18px;
                padding: 20px;
                animation: fadeIn 0.5s ease-in;
                transition: all 0.3s ease;
            }

            #output:hover {
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
            }

            #output ul {
                margin: 10px 0;
                padding-left: 20px;
            }

            #output li {
                margin: 5px 0;
                color: var(--text);
                animation: slideIn 0.5s ease-out;
                animation-fill-mode: both;
            }

            #output li:nth-child(1) { animation-delay: 0.1s; }
            #output li:nth-child(2) { animation-delay: 0.2s; }
            #output li:nth-child(3) { animation-delay: 0.3s; }
            #output li:nth-child(4) { animation-delay: 0.4s; }
            #output li:nth-child(5) { animation-delay: 0.5s; }

            .error {
                color: #ef4444;
            }

            .score {
                font-size: 24px;
                margin-top: 16px;
                font-weight: 600;
                animation: pulse 2s ease-in-out infinite;
            }

            #finalImage {
                max-width: 100%;
                display: none;
                border-radius: 14px;
                border: 1px solid var(--border);
                margin-top: 16px;
            }

            .extract-section {
                margin: 16px 0;
            }

            .view-toggle {
                display: flex;
                gap: 8px;
                margin-bottom: 20px;
                padding: 4px;
                background: var(--card);
                border: 1px solid var(--border);
                border-radius: 12px;
            }

            .view-toggle-btn {
                flex: 1;
                padding: 8px 16px;
                border: none;
                border-radius: 8px;
                background: transparent;
                color: var(--text);
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                position: relative;
            }

            .view-toggle-btn:hover {
                transform: scale(1.05);
                background: rgba(250, 15, 0, 0.1);
            }

            .view-toggle-btn.active {
                background: var(--primary);
                color: white;
                animation: glow 2s ease-in-out infinite;
            }

            .dashboard-card {
                background: var(--card);
                border: 1px solid var(--border);
                border-radius: 18px;
                padding: 22px;
                margin-bottom: 24px;
                animation: fadeIn 0.6s ease-out;
                animation-fill-mode: both;
                transition: all 0.3s ease;
            }

            .dashboard-card:hover {
                transform: translateY(-4px);
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
            }

            .dashboard-card:nth-child(1) { animation-delay: 0.1s; }
            .dashboard-card:nth-child(2) { animation-delay: 0.2s; }
            .dashboard-card:nth-child(3) { animation-delay: 0.3s; }

            .dashboard-score {
                font-size: 58px;
                font-weight: 700;
                margin-top: 6px;
                animation: pulse 2s ease-in-out infinite;
                transition: transform 0.3s ease;
            }

            .dashboard-score:hover {
                transform: scale(1.1);
            }

            .dashboard-score.good {
                color: var(--success);
            }

            .dashboard-score.warn {
                color: #FFB800;
            }

            .dashboard-score.bad {
                color: #FA0F00;
            }

            .dashboard-status {
                font-size: 18px;
                margin-top: 8px;
                color: var(--muted);
            }

            .metric-item {
                display: flex;
                justify-content: space-between;
                padding: 10px 0;
                border-bottom: 1px solid var(--border);
                transition: all 0.3s ease;
                animation: slideIn 0.5s ease-out;
                animation-fill-mode: both;
            }

            .metric-item:hover {
                background: rgba(250, 15, 0, 0.05);
                padding-left: 10px;
                border-radius: 6px;
            }

            .metric-item:nth-child(1) { animation-delay: 0.1s; }
            .metric-item:nth-child(2) { animation-delay: 0.2s; }
            .metric-item:nth-child(3) { animation-delay: 0.3s; }
            .metric-item:nth-child(4) { animation-delay: 0.4s; }

            .metric-item:last-child {
                border-bottom: none;
            }

            .violation-item {
                padding: 14px 0;
                border-bottom: 1px solid var(--border);
                animation: slideIn 0.5s ease-out;
                animation-fill-mode: both;
                transition: all 0.3s ease;
            }

            .violation-item:hover {
                background: rgba(250, 15, 0, 0.05);
                padding-left: 10px;
                border-radius: 6px;
            }

            .violation-item:last-child {
                border-bottom: none;
            }

            .violation-header {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                gap: 12px;
                flex-wrap: wrap;
            }

            .violation-explain {
                margin-top: 8px;
                font-size: 13px;
                color: var(--muted);
                line-height: 1.5;
            }

            .suggestion-buttons {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
            }

            .suggestion-btn {
                padding: 6px 12px;
                border: 1px solid var(--border);
                border-radius: 8px;
                background: var(--card);
                color: var(--text);
                font-size: 12px;
                cursor: pointer;
                transition: all 0.3s ease;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-weight: 500;
                white-space: nowrap;
            }

            .suggestion-btn:hover {
                background: var(--primary);
                color: white;
                border-color: var(--primary);
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(250, 15, 0, 0.3);
            }

            .suggestion-btn:active {
                transform: translateY(0);
            }

            .suggestion-btn.suggested {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                border-color: transparent;
                color: white;
            }

            .suggestion-btn.suggested:hover {
                background: linear-gradient(135deg, #764ba2 0%, #667eea 100%);
                box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
            }

            .suggestion-icon {
                font-size: 14px;
                display: inline-block;
                transition: transform 0.3s ease;
            }

            .suggestion-btn:hover .suggestion-icon {
                transform: scale(1.2) rotate(10deg);
            }

            .badge {
                background: var(--border);
                padding: 4px 8px;
                border-radius: 6px;
                font-size: 12px;
                margin-left: 6px;
                transition: all 0.3s ease;
            }

            .badge:hover {
                background: var(--primary);
                transform: scale(1.1);
            }

            .loading {
                display: inline-block;
                width: 16px;
                height: 16px;
                border: 3px solid rgba(250, 15, 0, 0.3);
                border-top-color: var(--primary);
                border-radius: 50%;
                animation: spin 0.8s linear infinite;
            }

            @keyframes spin {
                to { transform: rotate(360deg); }
            }

            .mouse-trail-dot {
                pointer-events: none;
            }

            .extract-section {
                animation: fadeIn 0.7s ease-out;
            }

            .theme-toggle {
                position: fixed;
                bottom: 20px;
                right: 20px;
                width: 50px;
                height: 50px;
                border-radius: 50%;
                border: 2px solid var(--border);
                background: var(--card);
                color: var(--text);
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 24px;
                transition: all 0.3s ease;
                z-index: 10000;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
            }

            .theme-toggle:hover {
                transform: rotate(180deg) scale(1.15);
                box-shadow: 0 6px 20px rgba(250, 15, 0, 0.4);
                border-color: var(--primary);
            }

            #mouse-trail-container {
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 9999;
                overflow: hidden;
            }

            .animated-button {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 8px;
                position: relative;
            }

            .button-icon {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 18px;
                transition: transform 0.3s ease;
            }

            .button-text {
                display: inline-block;
            }

            .icon-check {
                display: inline-block;
                animation: checkPulse 2s ease-in-out infinite;
                font-weight: bold;
                font-size: 20px;
                color: var(--success);
            }

            @keyframes checkPulse {
                0%, 100% {
                    transform: scale(1);
                    opacity: 1;
                }
                50% {
                    transform: scale(1.2);
                    opacity: 0.8;
                }
            }

            .icon-fix {
                display: inline-block;
                animation: fixRotate 2s ease-in-out infinite;
                font-size: 18px;
            }

            @keyframes fixRotate {
                0%, 100% {
                    transform: rotate(0deg) scale(1);
                }
                25% {
                    transform: rotate(-15deg) scale(1.1);
                }
                75% {
                    transform: rotate(15deg) scale(1.1);
                }
            }

            .check-button:hover .icon-check {
                animation: checkSpin 0.6s ease;
            }

            @keyframes checkSpin {
                0% { transform: rotate(0deg) scale(1); }
                50% { transform: rotate(180deg) scale(1.3); }
                100% { transform: rotate(360deg) scale(1); }
            }

            .fix-button:hover .icon-fix {
                animation: fixSpin 0.8s ease infinite;
            }

            @keyframes fixSpin {
                0% { transform: rotate(0deg) scale(1); }
                100% { transform: rotate(360deg) scale(1.2); }
            }

            .animated-button:hover .button-icon {
                transform: scale(1.2);
            }

            .animated-button:active .button-icon {
                transform: scale(0.95);
            }
        `;
    }

    async firstUpdated() {
        const { runtime } = this.addOnUISdk.instance;
        this._sandboxProxy = await runtime.apiProxy(RuntimeType.documentSandbox);
        
        // Initialize mouse trail effect
        this._initMouseTrail();
        
        // Apply initial theme
        this._applyTheme();
    }

    _applyTheme() {
        const container = this.shadowRoot?.querySelector('.container');
        if (container) {
            if (this._darkMode) {
                container.style.setProperty('--bg', '#0B0F19');
                container.style.setProperty('--card', '#020617');
                container.style.setProperty('--border', '#1F2937');
                container.style.setProperty('--text', '#E5E7EB');
                container.style.setProperty('--muted', '#9CA3AF');
            } else {
                container.style.setProperty('--bg', '#F8FAFC');
                container.style.setProperty('--card', '#FFFFFF');
                container.style.setProperty('--border', '#E5E7EB');
                container.style.setProperty('--text', '#020617');
                container.style.setProperty('--muted', '#475569');
            }
        }
    }

    _toggleTheme() {
        this._darkMode = !this._darkMode;
        this._applyTheme();
        this.requestUpdate();
    }

    _initMouseTrail() {
        const container = this.shadowRoot?.querySelector('.container');
        if (!container) {
            setTimeout(() => this._initMouseTrail(), 100);
            return;
        }

        // Remove old trail container if exists
        const oldTrailContainer = container.querySelector('#mouse-trail-container');
        if (oldTrailContainer) {
            oldTrailContainer.remove();
        }

        // Create trail container
        const trailContainer = document.createElement('div');
        trailContainer.id = 'mouse-trail-container';
        trailContainer.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 9999;
            overflow: hidden;
        `;
        
        container.style.position = 'relative';
        container.appendChild(trailContainer);

        const trail = [];
        const maxTrailLength = 12;

        const handleMouseMove = (e) => {
            if (!trailContainer || !container) return;
            
            const rect = container.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            // Only add if inside container
            if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
                trail.push({ x, y, time: Date.now() });
                if (trail.length > maxTrailLength) {
                    const removed = trail.shift();
                    const dotToRemove = trailContainer.querySelector(`[data-trail-id="${removed.time}"]`);
                    if (dotToRemove) dotToRemove.remove();
                }
                
                // Create new trail dot
                const dot = document.createElement('div');
                dot.setAttribute('data-trail-id', trail[trail.length - 1].time);
                const index = trail.length - 1;
                const opacity = (index / trail.length) * 0.8;
                const size = 6 + (index / trail.length) * 4;
                
                dot.style.cssText = `
                    position: absolute;
                    left: ${x}px;
                    top: ${y}px;
                    width: ${size}px;
                    height: ${size}px;
                    background: radial-gradient(circle, rgba(250, 15, 0, ${opacity}) 0%, rgba(250, 15, 0, 0) 70%);
                    border-radius: 50%;
                    pointer-events: none;
                    transform: translate(-50%, -50%);
                    transition: opacity 0.3s ease, transform 0.3s ease;
                `;
                
                trailContainer.appendChild(dot);
                
                // Fade out after a delay
                setTimeout(() => {
                    if (dot.parentNode) {
                        dot.style.opacity = '0';
                        dot.style.transform = 'translate(-50%, -50%) scale(0.5)';
                        setTimeout(() => dot.remove(), 300);
                    }
                }, 200);
            }
        };
        
        // Store handler for cleanup
        if (this._mouseTrailHandler) {
            container.removeEventListener('mousemove', this._mouseTrailHandler);
        }
        this._mouseTrailHandler = handleMouseMove;
        container.addEventListener('mousemove', handleMouseMove);
    }

    async _handleExtractFromDocument() {
        try {
            this._loading = true;
            
            // Extract design data from Adobe Express document
            const designData = await this._sandboxProxy.extractDesignData();
            
            // Reset state
            this._originalJson = designData;
            this._fixedJson = null;
            this._designJson = JSON.stringify(designData, null, 2);
            this._finalImageUrl = null;
            this._outputHtml = "<p>Design extracted from document. Run compliance check.</p>";
            this._showOutput = true;
            
            this.requestUpdate();
        } catch (error) {
            console.error("Error extracting design:", error);
            this._outputHtml = `<p class="error">Error: ${error.message}</p>`;
            this.requestUpdate();
        } finally {
            this._loading = false;
        }
    }

    async _handleCheckCompliance() {
        try {
            this._loading = true;
            
            // Parse JSON from textarea
            let payload;
            try {
                if (this._designJson && this._designJson.trim()) {
                    payload = JSON.parse(this._designJson);
                } else if (this._originalJson) {
                    payload = this._originalJson;
                } else {
                    this._outputHtml = "<p class='error'>Please provide design JSON in the textarea</p>";
                    this.requestUpdate();
                    return;
                }
            } catch (e) {
                this._outputHtml = "<p class='error'>Invalid JSON format</p>";
                this.requestUpdate();
                return;
            }

            // Use fixed JSON if available, otherwise use current payload
            const checkPayload = this._fixedJson || payload;

            // Run compliance check
            const result = await this._sandboxProxy.checkCompliance(checkPayload);

            // Build output HTML (matching ind.html format)
            let html = "<h3>Visual Violations</h3>";

            if (!result.violations || result.violations.length === 0) {
                html += "<p>No visual violations 🎉</p>";
            } else {
                result.violations.forEach((v, idx) => {
                    html += `<div class="violation-item">
                        <div class="violation-header">
                            <div>
                                <p class="error">❌ <b>${v.type.toUpperCase().replace(/_/g, ' ')}</b>: ${v.message}</p>
                            </div>
                            <div class="suggestion-buttons">
                                ${this._getSuggestionButtonsHTML(v, idx)}
                            </div>
                        </div>
                        ${v.explain ? `<div class="violation-explain">${v.explain}</div>` : ''}
                    </div>`;
                });
            }

            html += `<div class="score">Brand Score: <b>${result.brand_score}</b></div>`;

            html += this._fixedJson
                ? "<p style='color:#00F5A0'>✔ Checked on FIXED design</p>"
                : "<p style='color:#FFB800'>⚠ Checked on ORIGINAL design</p>";

            this._outputHtml = html;
            this._brandScore = result.brand_score;
            this._violations = result.violations || [];
            this._currentViolations = result.violations || []; // Store for suggestion clicks
            this._showOutput = true;
            
            this.requestUpdate();
        } catch (error) {
            console.error("Error checking compliance:", error);
            this._outputHtml = `<p class="error">Error: ${error.message}</p>`;
            this.requestUpdate();
        } finally {
            this._loading = false;
        }
    }

    async _handleFixDesign() {
        try {
            this._loading = true;
            
            // Always extract current design from document first to ensure we're working with actual document
            let designData;
            try {
                // First try to extract from document (this ensures we're fixing the actual document)
                designData = await this._sandboxProxy.extractDesignData();
                this._originalJson = designData;
                this._designJson = JSON.stringify(designData, null, 2);
            } catch (e) {
                // If extraction fails, fall back to textarea JSON
                console.warn("Could not extract from document, using textarea JSON:", e);
                if (this._designJson && this._designJson.trim()) {
                    designData = JSON.parse(this._designJson);
                } else if (this._originalJson) {
                    designData = this._originalJson;
                } else {
                    this._outputHtml = "<p class='error'>Please extract design from document first or provide design JSON</p>";
                    this.requestUpdate();
                    return;
                }
            }

            // Call fix function in sandbox (this will fix data AND apply to document)
            console.log("Calling fixDesign with:", designData);
            const result = await this._sandboxProxy.fixDesign(designData);

            if (result.fixed) {
                this._fixedJson = result.fixed_design;
                this._designJson = JSON.stringify(this._fixedJson, null, 2);
                
                // Show changes
                let html = "<h3>Fixes Applied:</h3><ul>";
                if (result.changes && result.changes.length > 0) {
                    result.changes.forEach(change => {
                        html += `<li>${change}</li>`;
                    });
                } else {
                    html += "<li>Design fixed</li>";
                }
                html += "</ul>";

                // Automatically re-run compliance check on fixed design
                const complianceResult = await this._sandboxProxy.checkCompliance(this._fixedJson);
                
                html += "<h3>Visual Violations</h3>";
                if (!complianceResult.violations || complianceResult.violations.length === 0) {
                    html += "<p>No visual violations 🎉</p>";
                } else {
                    complianceResult.violations.forEach((v, idx) => {
                        html += `<div class="violation-item">
                            <div class="violation-header">
                                <div>
                                    <p class="error">❌ <b>${v.type.toUpperCase().replace(/_/g, ' ')}</b>: ${v.message}</p>
                                </div>
                                <div class="suggestion-buttons">
                                    ${this._getSuggestionButtonsHTML(v, idx)}
                                </div>
                            </div>
                            ${v.explain ? `<div class="violation-explain">${v.explain}</div>` : ''}
                        </div>`;
                    });
                }

                html += `<div class="score">Brand Score: <b>${complianceResult.brand_score}</b></div>`;
                html += "<p style='color:#00F5A0'>✔ Checked on FIXED design</p>";

                this._outputHtml = html;
                this._brandScore = complianceResult.brand_score;
                this._violations = complianceResult.violations || [];
                this._currentViolations = complianceResult.violations || []; // Store for suggestion clicks
            } else {
                this._outputHtml = "<p>No fixes needed 🎉</p>";
            }
            this._showOutput = true;
            
            this.requestUpdate();
        } catch (error) {
            console.error("Error fixing design:", error);
            this._outputHtml = `<p class="error">Error: ${error.message}</p>`;
            this.requestUpdate();
        } finally {
            this._loading = false;
        }
    }

    _handleJsonChange(e) {
        this._designJson = e.target.value;
    }

    _getSuggestionButtonsHTML(violation, index) {
        // This version returns HTML string for use in innerHTML
        const suggestions = [];
        
        switch (violation.type) {
            case "low_contrast":
            case "missing_text_color":
            case "text_color":
                if (violation.suggestedColor) {
                    suggestions.push({
                        icon: "🎨",
                        label: `Use ${violation.suggestedColor}`,
                        action: "fix_text_color",
                        color: violation.suggestedColor
                    });
                }
                suggestions.push({
                    icon: "⚫",
                    label: "Use Black",
                    action: "fix_text_color",
                    color: "#000000"
                });
                suggestions.push({
                    icon: "⚪",
                    label: "Use White",
                    action: "fix_text_color",
                    color: "#FFFFFF"
                });
                break;
                
            case "color":
                // Unapproved color - suggest approved brand colors
                suggestions.push({
                    icon: "🎨",
                    label: "Use Approved Color",
                    action: "fix_color"
                });
                break;
                
            case "font":
                // Unapproved font - suggest approved fonts
                suggestions.push({
                    icon: "🔤",
                    label: "Use Approved Font",
                    action: "fix_font"
                });
                break;
                
            case "background_color":
                if (violation.suggestedColor) {
                    suggestions.push({
                        icon: "🎨",
                        label: `Change to ${violation.suggestedColor}`,
                        action: "fix_background",
                        color: violation.suggestedColor
                    });
                }
                break;
                
            case "text_position":
                suggestions.push({
                    icon: "📍",
                    label: "Move Away from Edge",
                    action: "fix_position"
                });
                break;
                
            case "text_overlap":
            case "element_overlap":
                suggestions.push({
                    icon: "📏",
                    label: "Fix Overlapping",
                    action: "fix_overlap"
                });
                break;
                
            case "unbalanced_composition":
            case "clustered_elements":
                suggestions.push({
                    icon: "⚖️",
                    label: "Redistribute Elements",
                    action: "fix_balance"
                });
                break;
                
            case "text_only_design":
            case "monochrome_design":
                suggestions.push({
                    icon: "🖼️",
                    label: "Add Visual Elements",
                    action: "add_elements"
                });
                break;
                
            default:
                suggestions.push({
                    icon: "🔧",
                    label: "Auto Fix",
                    action: "auto_fix"
                });
        }
        
        // Escape HTML for safety
        const escapeHtml = (str) => {
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML;
        };
        
        return suggestions.map(sug => 
            `<button 
                class="suggestion-btn ${sug.action === 'auto_fix' ? 'suggested' : ''}" 
                data-violation-index="${index}"
                data-action="${sug.action}"
                data-color="${sug.color || ''}"
                title="${escapeHtml(sug.label)}">
                <span class="suggestion-icon">${sug.icon}</span>
                <span>${escapeHtml(sug.label)}</span>
            </button>`
        ).join('');
    }

    _getSuggestionButtons(violation, index) {
        const suggestions = [];
        
        switch (violation.type) {
            case "low_contrast":
            case "missing_text_color":
            case "text_color":
                // Suggest fixing text color
                if (violation.suggestedColor) {
                    suggestions.push({
                        icon: "🎨",
                        label: `Use ${violation.suggestedColor}`,
                        action: "fix_text_color",
                        color: violation.suggestedColor
                    });
                }
                suggestions.push({
                    icon: "⚫",
                    label: "Use Black",
                    action: "fix_text_color",
                    color: "#000000"
                });
                suggestions.push({
                    icon: "⚪",
                    label: "Use White",
                    action: "fix_text_color",
                    color: "#FFFFFF"
                });
                break;
                
            case "color":
                // Unapproved color - suggest approved brand colors
                suggestions.push({
                    icon: "🎨",
                    label: "Use Approved Color",
                    action: "fix_color"
                });
                break;
                
            case "font":
                // Unapproved font - suggest approved fonts
                suggestions.push({
                    icon: "🔤",
                    label: "Use Approved Font",
                    action: "fix_font"
                });
                break;
                
            case "background_color":
                if (violation.suggestedColor) {
                    suggestions.push({
                        icon: "🎨",
                        label: `Change to ${violation.suggestedColor}`,
                        action: "fix_background",
                        color: violation.suggestedColor
                    });
                }
                break;
                
            case "text_position":
                suggestions.push({
                    icon: "📍",
                    label: "Move Away from Edge",
                    action: "fix_position"
                });
                break;
                
            case "text_overlap":
            case "element_overlap":
                suggestions.push({
                    icon: "📏",
                    label: "Fix Overlapping",
                    action: "fix_overlap"
                });
                break;
                
            case "unbalanced_composition":
            case "clustered_elements":
                suggestions.push({
                    icon: "⚖️",
                    label: "Redistribute Elements",
                    action: "fix_balance"
                });
                break;
                
            case "text_only_design":
            case "monochrome_design":
                suggestions.push({
                    icon: "🖼️",
                    label: "Add Visual Elements",
                    action: "add_elements"
                });
                break;
                
            default:
                suggestions.push({
                    icon: "🔧",
                    label: "Auto Fix",
                    action: "auto_fix"
                });
        }
        
        return html`
            ${suggestions.map(sug => html`
                <button 
                    class="suggestion-btn ${sug.action === 'auto_fix' ? 'suggested' : ''}"
                    @click=${() => this._handleApplySuggestion(violation, sug)}
                    title="${sug.label}">
                    <span class="suggestion-icon">${sug.icon}</span>
                    <span>${sug.label}</span>
                </button>
            `)}
        `;
    }

    _handleSuggestionClick(e) {
        // Handle clicks on suggestion buttons in output HTML
        const btn = e.target.closest('.suggestion-btn');
        if (!btn) return;
        
        const violationIndex = parseInt(btn.dataset.violationIndex || '0');
        const action = btn.dataset.action || '';
        const color = btn.dataset.color || '';
        
        if (this._currentViolations && this._currentViolations[violationIndex]) {
            const violation = this._currentViolations[violationIndex];
            const suggestion = {
                action: action,
                color: color,
                label: btn.textContent.trim(),
                icon: btn.querySelector('.suggestion-icon')?.textContent || '🔧'
            };
            this._handleApplySuggestion(violation, suggestion);
        }
    }

    async _handleApplySuggestion(violation, suggestion) {
        try {
            this._loading = true;
            
            // Extract current design from document
            let designData;
            try {
                designData = await this._sandboxProxy.extractDesignData();
                this._originalJson = designData;
                this._designJson = JSON.stringify(designData, null, 2);
            } catch (e) {
                if (this._designJson && this._designJson.trim()) {
                    designData = JSON.parse(this._designJson);
                } else if (this._originalJson) {
                    designData = this._originalJson;
                } else {
                    this._outputHtml = "<p class='error'>Please extract design from document first</p>";
                    this.requestUpdate();
                    return;
                }
            }
            
            // Update violation with suggestion data if needed
            const updatedViolation = { ...violation };
            if (suggestion.color) {
                updatedViolation.suggestedColor = suggestion.color;
            }
            
            // Apply individual fix
            const result = await this._sandboxProxy.applyIndividualFix(designData, updatedViolation);
            
            console.log("[UI] applyIndividualFix result:", {
                fixed: result.fixed,
                changesCount: result.changes?.length || 0,
                changes: result.changes
            });
            
            // Always show result if we have changes or if fixed is true
            if (result.fixed || (result.changes && result.changes.length > 0)) {
                // Show success message
                const changesList = result.changes && result.changes.length > 0 
                    ? `<ul>${result.changes.map(c => `<li>${c}</li>`).join('')}</ul>`
                    : `<p>Fix applied successfully. Check the document for changes.</p>`;
                
                this._outputHtml = `<h3>✅ Fix Applied</h3>${changesList}`;
                this._showOutput = true;
                
                // Re-extract to get updated design
                try {
                    const updatedDesign = await this._sandboxProxy.extractDesignData();
                    this._originalJson = updatedDesign;
                    this._designJson = JSON.stringify(updatedDesign, null, 2);
                    
                    // Re-run compliance check
                    const complianceResult = await this._sandboxProxy.checkCompliance(updatedDesign);
                    this._brandScore = complianceResult.brand_score;
                    this._violations = complianceResult.violations || [];
                    
                    // Update output with new violations
                    let html = this._outputHtml + "<h3>Visual Violations</h3>";
                    if (!complianceResult.violations || complianceResult.violations.length === 0) {
                        html += "<p>No visual violations 🎉</p>";
                    } else {
                        complianceResult.violations.forEach((v, idx) => {
                            html += `<div class="violation-item">
                                <div class="violation-header">
                                    <div>
                                        <p class="error">❌ <b>${v.type.toUpperCase().replace(/_/g, ' ')}</b>: ${v.message}</p>
                                    </div>
                                    <div class="suggestion-buttons">
                                        ${this._getSuggestionButtonsHTML(v, idx)}
                                    </div>
                                </div>
                                ${v.explain ? `<div class="violation-explain">${v.explain}</div>` : ''}
                            </div>`;
                        });
                    }
                    html += `<div class="score">Brand Score: <b>${complianceResult.brand_score}</b></div>`;
                    this._outputHtml = html;
                    this._currentViolations = complianceResult.violations || []; // Store for suggestion clicks
                } catch (e) {
                    console.warn("Error re-extracting or checking compliance:", e);
                    // Continue with what we have
                }
            } else {
                // Fix was not applied - show error
                this._outputHtml = `<p class="error">❌ Fix could not be applied. Error: ${result.error || 'Unknown error'}</p>`;
                this._showOutput = true;
            }
            
            this.requestUpdate();
        } catch (error) {
            console.error("Error applying suggestion:", error);
            this._outputHtml = `<p class="error">Error: ${error.message}</p>`;
            this.requestUpdate();
        } finally {
            this._loading = false;
        }
    }

    _toggleView(mode) {
        this._viewMode = mode;
        // Reinitialize mouse trail after view change
        setTimeout(() => {
            this._initMouseTrail();
        }, 100);
        this.requestUpdate();
    }

    render() {
        // Dashboard view
        if (this._viewMode === "dashboard") {
            return this._renderDashboard();
        }

        // Checker view (default)
        return this._renderChecker();
    }

    _renderChecker() {
        return html`
            <sp-theme system="express" color="light" scale="medium">
                <div class="container">
                    <button class="theme-toggle" @click=${this._toggleTheme} title="Toggle Dark/Light Mode">
                        ${this._darkMode ? '🌙' : '☀️'}
                    </button>
                    <div class="view-toggle">
                        <button 
                            class="view-toggle-btn active"
                            @click=${() => this._toggleView("checker")}>
                            🔍 Checker
                        </button>
                        <button 
                            class="view-toggle-btn"
                            @click=${() => this._toggleView("dashboard")}>
                            📊 Dashboard
                        </button>
                    </div>

                    <h2>🛡️ SENTRA – Brand Compliance Checker</h2>

                    <div class="extract-section">
                        <h3>Extract Design from Document</h3>
                        <sp-button 
                            size="m" 
                            variant="primary"
                            @click=${this._handleExtractFromDocument}
                            ?disabled=${this._loading}>
                            ${this._loading ? html`<span class="loading"></span> ` : ''}📥 Extract from Adobe Express Document
                        </sp-button>
                    </div>

                    <h3>Design JSON</h3>
                    <textarea 
                        .value=${this._designJson}
                        @input=${this._handleJsonChange}
                        placeholder='{"elements": [], "canvas": {}}'
                    ></textarea>

                    <div class="button-container">
                        <sp-button 
                            size="m" 
                            variant="accent" 
                            @click=${this._handleCheckCompliance}
                            ?disabled=${this._loading || !this._designJson}
                            class="animated-button check-button">
                            <span class="button-icon">${this._loading ? html`<span class="loading"></span>` : html`<span class="icon-check">✓</span>`}</span>
                            <span class="button-text">Check Brand Compliance</span>
                        </sp-button>
                        <sp-button 
                            size="m" 
                            variant="secondary"
                            class="secondary animated-button fix-button"
                            @click=${this._handleFixDesign}
                            ?disabled=${this._loading || !this._designJson}>
                            <span class="button-icon">${this._loading ? html`<span class="loading"></span>` : html`<span class="icon-fix">🔧</span>`}</span>
                            <span class="button-text">Fix All Issues</span>
                        </sp-button>
                    </div>

                    ${this._showOutput && this._outputHtml ? html`
                        <div id="output" @click=${this._handleSuggestionClick} .innerHTML=${this._outputHtml}></div>
                    ` : ""}

                    ${this._finalImageUrl ? html`
                        <h3>Final Corrected Image</h3>
                        <img 
                            id="finalImage" 
                            src=${this._finalImageUrl}
                            style="display: block;"
                        />
                    ` : ""}
                </div>
            </sp-theme>
        `;
    }

    _renderDashboard() {
        const score = this._brandScore || "--";
        const scoreClass = score === "--" ? "" : 
            score >= 90 ? "good" : 
            score >= 70 ? "warn" : "bad";
        const statusText = score === "--" ? "No checks yet" :
            score >= 90 ? "✅ Brand Safe" :
            score >= 70 ? "⚠️ Minor Brand Drift" :
            "❌ High Brand Risk";

        const violations = this._violations || [];
        const visualViolations = violations.filter(v => 
            v.type !== "restricted_word" && v.type !== "tone_mismatch"
        );
        const toneViolations = violations.filter(v => 
            v.type === "restricted_word" || v.type === "tone_mismatch"
        );

        return html`
            <sp-theme system="express" color="light" scale="medium">
            <div class="container">
                    <button class="theme-toggle" @click=${this._toggleTheme} title="Toggle Dark/Light Mode">
                        ${this._darkMode ? '🌙' : '☀️'}
                    </button>
                    <div class="view-toggle">
                        <button 
                            class="view-toggle-btn"
                            @click=${() => this._toggleView("checker")}>
                            🔍 Checker
                        </button>
                        <button 
                            class="view-toggle-btn active"
                            @click=${() => this._toggleView("dashboard")}>
                            📊 Dashboard
                        </button>
                    </div>

                    <h2>📊 SENTRA – Brand Compliance Dashboard</h2>

                    <div class="dashboard-card">
                        <h3>📈 Metrics</h3>
                        <div class="metric-item">
                            <span>Total Checks:</span>
                            <span><b>${this._violations.length > 0 || this._brandScore ? "1" : "0"}</b></span>
                        </div>
                        <div class="metric-item">
                            <span>Visual Violations:</span>
                            <span><b>${visualViolations.length}</b></span>
                        </div>
                        <div class="metric-item">
                            <span>Tone Violations:</span>
                            <span><b>${toneViolations.length}</b></span>
                        </div>
                        <div class="metric-item">
                            <span>Average Brand Score:</span>
                            <span><b>${score}</b></span>
                        </div>
                    </div>

                    <div class="dashboard-card">
                        <h3>🔥 Live Brand Health</h3>
                        <div class="dashboard-score ${scoreClass}">${score}</div>
                        <div class="dashboard-status">${statusText}</div>
                    </div>

                    ${violations.length > 0 ? html`
                        <div class="dashboard-card">
                            <h3>⚠️ Current Violations</h3>
                            ${violations.map((v, idx) => html`
                                <div class="violation-item">
                                    <div class="violation-header">
                                        <div>
                                            <b>${v.type.toUpperCase().replace(/_/g, ' ')}</b>
                                            <span class="badge">${v.message}</span>
                                        </div>
                                        <div class="suggestion-buttons">
                                            ${this._getSuggestionButtons(v, idx)}
                                        </div>
                                    </div>
                                    ${v.explain ? html`<div class="violation-explain">${v.explain}</div>` : ''}
                                </div>
                            `)}
                        </div>
                    ` : html`
                        <div class="dashboard-card">
                            <h3>✅ All Clear</h3>
                            <p>No violations detected. Your design is brand compliant! 🎉</p>
                        </div>
                    `}

                    <div class="button-container" style="margin-top: 20px;">
                        <sp-button 
                            size="m" 
                            variant="primary"
                            @click=${this._handleExtractFromDocument}
                            ?disabled=${this._loading}
                            class="animated-button">
                            <span class="button-icon">${this._loading ? html`<span class="loading"></span>` : html`<span>📥</span>`}</span>
                            <span class="button-text">Extract from Document</span>
                        </sp-button>
                        <sp-button 
                            size="m" 
                            variant="accent" 
                            @click=${this._handleCheckCompliance}
                            ?disabled=${this._loading || !this._designJson}
                            class="animated-button check-button">
                            <span class="button-icon">${this._loading ? html`<span class="loading"></span>` : html`<span class="icon-check">✓</span>`}</span>
                            <span class="button-text">Check Brand Compliance</span>
                        </sp-button>
                        <sp-button 
                            size="m" 
                            variant="secondary"
                            class="secondary animated-button fix-button"
                            @click=${this._handleFixDesign}
                            ?disabled=${this._loading || !this._designJson}>
                            <span class="button-icon">${this._loading ? html`<span class="loading"></span>` : html`<span class="icon-fix">🔧</span>`}</span>
                            <span class="button-text">Fix All Issues</span>
                        </sp-button>
                    </div>
            </div>
            </sp-theme>
        `;
    }
}
