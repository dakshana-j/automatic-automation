/**
 * Visual Testing Configuration
 *
 * Defines per-screen thresholds and DOM-based mask selectors for all
 * visual checkpoints in the sanity suite.
 *
 * maskSelectors: CSS/data-pw selectors whose bounding boxes are resolved
 * at runtime via Playwright and painted grey before pixelmatch runs.
 * This lets us strictly validate layout/structure while ignoring live
 * data values (₹ numbers, % changes, dates, usernames etc.).
 *
 * Threshold guide:
 *   failureThreshold - max allowed mismatch % (lower = stricter)
 *   threshold        - pixelmatch per-pixel sensitivity 0–1 (lower = stricter)
 *
 * Screens with no dynamic content (login, demo landing) use the tightest
 * thresholds. Screens with masked dynamic regions use slightly wider
 * thresholds to absorb sub-pixel rendering differences in surrounding text.
 */

export interface VisualThreshold {
  /** Max allowed mismatch percentage 0–100. Default: 0.5 */
  failureThreshold?: number;
  /** pixelmatch per-pixel colour sensitivity 0–1. Default: 0.1 */
  threshold?: number;
  /** Set false to skip this checkpoint entirely */
  enabled?: boolean;
  /**
   * CSS/data-pw selectors for elements whose bounding boxes will be
   * masked (painted grey) before pixel comparison.
   * Use for any element that shows live/dynamic data.
   */
  maskSelectors?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-screen configurations
// ─────────────────────────────────────────────────────────────────────────────

export const visualThresholds: Record<string, VisualThreshold> = {

  // ── 1. Demo mode landing screen (logged-out state) ───────────────────────
  // Layout is static but metric cards have animated number counters on first
  // render. Mask all value/metric elements so only structural layout is compared.
  'demo-mode-landing': {
    failureThreshold: 0.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Animated metric card values (count up on load)
      '[data-pw="Gross Sales-subtitle"]',
      '[data-pw="Gross Sales-ORDERS-value"]',
      '[data-pw="Gross Sales-ORDERS-metric"]',
      '[data-pw="Gross Sales-AOV-value"]',
      '[data-pw="Gross Sales-AOV-metric"]',
      '[data-pw="Conversion Rate-subtitle"]',
      '[data-pw="Conversion Rate-SESSIONS-value"]',
      '[data-pw="Conversion Rate-SESSIONS-metric"]',
      '[data-pw="Conversion Rate-TIME-value"]',
      '[data-pw="Conversion Rate-TIME-metric"]',
      '[data-pw="Ads spend - Meta Ads-subtitle"]',
      '[data-pw="Ads spend - Google Ads-subtitle"]',
      '[data-pw="Total Users-subtitle"]',
      // Merchant initial chip in header
      '[data-pw="v2-merchant-initial"]',
    ],
  },

  // ── 2. Login screen ───────────────────────────────────────────────────────
  // Breeze logo + phone input. Completely static UI.
  'login-screen': {
    failureThreshold: 0.3,
    threshold:        0.1,
    enabled:          true,
    maskSelectors:    [],
  },

  // ── 3. OTP entry screen ───────────────────────────────────────────────────
  // OTP sent message + 4 digit inputs. Static layout, no live values.
  'otp-screen': {
    failureThreshold: 0.3,
    threshold:        0.1,
    enabled:          true,
    maskSelectors:    [],
  },

  // ── 4. Home screen with real merchant data ────────────────────────────────
  // Card structure/labels/layout must be pixel-perfect.
  // Mask: all numeric values, % change indicators, and the date display
  // since those change every run.
  'home-screen-data': {
    failureThreshold: 1.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Date display
      '[data-pw="main-date"]',
      // Total sales card values
      '[data-pw="Total sales-subtitle"]',
      '[data-pw="Total sales-PREPAID-value"]',
      '[data-pw="Total sales-PREPAID-metric"]',
      '[data-pw="Total sales-COD-value"]',
      '[data-pw="Total sales-COD-metric"]',
      '[data-pw="Total sales-PREPAID(%)-value"]',
      '[data-pw="Total sales-PREPAID(%)-metric"]',
      // Total orders card values
      '[data-pw="Total orders-subtitle"]',
      '[data-pw="Total orders-PREPAID-value"]',
      '[data-pw="Total orders-PREPAID-metric"]',
      '[data-pw="Total orders-COD-value"]',
      '[data-pw="Total orders-COD-metric"]',
      '[data-pw="Total orders-PREPAID(%)-value"]',
      '[data-pw="Total orders-PREPAID(%)-metric"]',
      // Conversion rate card values
      '[data-pw="Conversion rate-subtitle"]',
      '[data-pw="Conversion rate-SESSIONS-value"]',
      '[data-pw="Conversion rate-SESSIONS-metric"]',
      '[data-pw="Conversion rate-ORDERS-value"]',
      '[data-pw="Conversion rate-ORDERS-metric"]',
      '[data-pw="Conversion rate-TIME TAKEN-value"]',
      '[data-pw="Conversion rate-TIME TAKEN-metric"]',
      // Simple cards — value + metric
      '[data-pw="Checkout started-undefined-value"]',
      '[data-pw="Checkout started-undefined-metric"]',
      '[data-pw="Payment success rate-undefined-value"]',
      '[data-pw="Payment success rate-undefined-metric"]',
      '[data-pw="Average order value-undefined-value"]',
      '[data-pw="Average order value-undefined-metric"]',
      '[data-pw="Median checkout time-undefined-value"]',
      '[data-pw="Median checkout time-undefined-metric"]',
      '[data-pw="Median checkout time-additional-metric-new-customer"]',
      '[data-pw="Median checkout time-additional-metric-repeat-customer"]',
      // Merchant initial (may vary per account)
      '[data-pw="v2-merchant-initial"]',
    ],
  },

  // ── 5. Sidebar open ───────────────────────────────────────────────────────
  // Sidebar panel layout and nav items must be stable.
  // Mask: merchant name/initials and user info — varies per test account.
  'sidebar-open': {
    failureThreshold: 0.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      '[data-pw="v2-merchant-initial"]',
      '[data-pw="sidebar-v2-footer"]',
      // Chat history entries are dynamic
      '[data-pw="chat-history-list"]',
    ],
  },

  // ── 6. Settings screen ────────────────────────────────────────────────────
  // Settings panel structure. Mask account-specific values.
  'settings-screen': {
    failureThreshold: 0.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Profile section — email and phone vary per test account
      '[data-pw="profile-email-value"]',
      '[data-pw="profile-mobile-value"]',
      // Merchant and store info vary per config
      '[data-pw="merchant-info-value"]',
      '[data-pw="store-info-value"]',
      '[data-pw="sidebar-v2-footer"]',
    ],
  },

  // ── 7. Chat mode with AI response visible ─────────────────────────────────
  // Validates that the chat UI chrome (input bar, header, message bubbles)
  // renders correctly. AI response text is masked — it's non-deterministic.
  'chat-mode-active': {
    failureThreshold: 2.0,
    threshold:        0.15,
    enabled:          true,
    maskSelectors: [
      // Mask entire assistant message content — text is non-deterministic
      '[data-pw="ai-chat-message-assistant"]',
      // User message bubble — contains the sent prompt text
      '[data-pw="ai-chat-message-user"]',
      // Thinking/tool-call panel
      '[data-testid="thinking-panel"]',
      '[data-pw="status-text"]',
    ],
  },

  // ── 8. Suggestion chips below chat input ──────────────────────────────────
  // 3 chips must be present. Chip text is dynamic (AI-generated).
  'suggestion-chips': {
    failureThreshold: 0.8,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Mask chip text — content changes per session
      '[data-pw="suggestion-chip-0"]',
      '[data-pw="suggestion-chip-1"]',
      '[data-pw="suggestion-chip-2"]',
      // Also mask any chip container that may hold text
      '[data-pw="suggestion-chips-container"]',
    ],
  },

  // ── 9. Chat history in sidebar ────────────────────────────────────────────
  // Sidebar with history entries visible. Entry text is dynamic.
  'chat-history-sidebar': {
    failureThreshold: 1.0,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      '[data-pw="chat-history-list"]',
      '[data-pw="chat-history-item"]',
      '[data-pw="v2-merchant-initial"]',
      '[data-pw="sidebar-v2-footer"]',
    ],
  },

  // ── 10. Acme store dashboard (demo mode, logged in) ───────────────────────
  // Acme is a fixed demo dataset — values are always the same.
  // Still mask numeric values as a safety net for minor data updates.
  'acme-store-dashboard': {
    failureThreshold: 0.8,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Gross Sales card
      '[data-pw="Gross Sales-subtitle"]',
      '[data-pw="Gross Sales-ORDERS-value"]',
      '[data-pw="Gross Sales-ORDERS-metric"]',
      '[data-pw="Gross Sales-AOV-value"]',
      '[data-pw="Gross Sales-AOV-metric"]',
      // Conversion Rate card
      '[data-pw="Conversion Rate-subtitle"]',
      '[data-pw="Conversion Rate-SESSIONS-value"]',
      '[data-pw="Conversion Rate-SESSIONS-metric"]',
      '[data-pw="Conversion Rate-TIME-value"]',
      '[data-pw="Conversion Rate-TIME-metric"]',
      // Ads cards
      '[data-pw="Ads spend - Meta Ads-subtitle"]',
      '[data-pw="Ads spend - Google Ads-subtitle"]',
      // Total Users card
      '[data-pw="Total Users-subtitle"]',
      // Merchant initial
      '[data-pw="v2-merchant-initial"]',
    ],
  },

  // ── 11. Data sources list screen ─────────────────────────────────────────
  // Static list of source icons (Shopify, Google, Meta) and connection states.
  // No live values — minimal masking needed.
  'data-sources-screen': {
    failureThreshold: 0.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors: [
      // Connection status badges may vary (connected/disconnected)
      '[data-pw="source-connection-status"]',
      '[testid="source-connection-badge"]',
    ],
  },

  // ── Fallback default ──────────────────────────────────────────────────────
  'default': {
    failureThreshold: 0.5,
    threshold:        0.1,
    enabled:          true,
    maskSelectors:    [],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get visual threshold config for a baseline name.
 * Falls back to 'default' if the name is not registered.
 */
export function getVisualThreshold(baselineName: string): VisualThreshold {
  return visualThresholds[baselineName] ?? visualThresholds['default'];
}

/**
 * Returns true if visual testing is enabled for this baseline.
 */
export function isVisualTestingEnabled(baselineName: string): boolean {
  return getVisualThreshold(baselineName).enabled ?? true;
}
