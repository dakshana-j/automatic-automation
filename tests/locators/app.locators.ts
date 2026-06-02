/**
 * Centralized Locators for Lighthouse iOS App
 *
 * Usage:
 *   import { AppLocators } from '../locators/app.locators';
 *   await driver.$(AppLocators.login.loginButton).click();
 *
 * All selectors use data-pw attribute for WebView elements.
 * These are identical across Android and iOS (same hybrid WebView app).
 */

// Helper to build data-pw CSS selector
const pw = (testId: string) => `[data-pw="${testId}"]`;

// Helper to build testid CSS selector
const tid = (testId: string) => `[testid="${testId}"]`;

export const AppLocators = {
  // ═══════════════════════════════════════════════════════════════════════════
  // LOGIN FLOW
  // ═══════════════════════════════════════════════════════════════════════════
  login: {
    // Login button - first instance (header)
    loginButtonFirst: pw('login-button'),
    // Login button - second instance (body/main)
    loginButton: pw('login-button'),
    // Login title & subtitle
    loginTitle: pw('login-title'),
    loginSubtitle: pw('login-subtitle'),

    // Login popup
    loginToProceedText: pw('login-to-proceed'),

    // Phone input
    mobileInput: pw('mobile-label'),
    phoneInputField: 'input[name="telephone"]',

    // OTP screen
    otpSentMessage: pw('otp-sent-message'),
    otpSentMessageTestId: tid('otp-sent-message'),
    otpInput: pw('one-time-otp'), // 4 inputs with same data-pw

    // Continue/Proceed button
    continueButton: 'div.button-text',

    // Sample data indicator (should be hidden after login)
    sampleDataText: pw('sample-data-text'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // HOME SCREEN / DASHBOARD
  // ═══════════════════════════════════════════════════════════════════════════
  home: {
    // Merchant initial (opens sidebar)
    merchantInitial: pw('v2-merchant-initial'),
    merchantInitialButton: 'button[data-pw="v2-merchant-initial"]',

    // Ask AI input
    askFollowUp: pw('ask-follow-up-questions'),
    askFollowUpTestId: tid('ask-follow-up-questions'),
    askAiInput: pw('ask-ai-input'),
    askAiPlaceholder: 'input[placeholder="Ask AI..."]',

    // Upload image button
    uploadImage: pw('upload-image'),

    // Use microphone button
    useMicrophone: pw('use-microphone'),

    // Interactive Voice button
    interactiveVoice: pw('Interactive Voice'),

    // Dashboard elements
    dashboardContainer: pw('dashboard-container'),

    // Get started button
    getStartedButton: pw('get-started-button'),

    // Date & reload
    mainDate: pw('main-date'),
    mainDateTestId: tid('main-date'),
    reloadButton: pw('reload-button'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DEMO MODE
  // ═══════════════════════════════════════════════════════════════════════════
  demo: {
    // Header elements
    automaticLogo: pw('automatic-logo-image'),
    automaticHeader: pw('automatic-header'),
    refreshButton: pw('app-header-refresh-button'),

    // Greeting
    greetHi: pw('greet-hi'),
    greetHiTestId: tid('greet-hi'),
    greetingWithShopName: pw('greeting-text-with-shop-name'),
    greetingTextTestId: tid('greeting-text'),

    // Sample data banner
    sampleDataText: pw('sample-data-text'),
    sampleDataTextSpan: pw('sample-data-text-span'),

    // Demo source logos
    shopifyDemoLogo: pw('shopify-demo-logo'),
    metaDemoLogo: pw('meta-demo-logo'),
    googleDemoLogo: pw('google-demo-logo'),
    juspayDemoLogo: pw('juspay-demo-logo'),

    // Source chart & attribution
    sourceChart: pw('source-chart'),
    viewAllButton: pw('view-all-button'),
    sourceAttribution: pw('source-attribution'),
    crossIcon: pw('cross-icon'),

    // Demo toggle
    demoToggle: pw('demo-toggle'),
    demoToggleSlider: `${pw('demo-toggle')} .slider`,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // METRIC CARDS
  // ═══════════════════════════════════════════════════════════════════════════
  cards: {
    // Card title selectors (template function)
    cardTitle: (title: string) => pw(`card-title-${title}`),

    // Card containers (template functions)
    mainContainer: (title: string) => pw(`${title}-main-container`),
    valueContainer: (title: string) => pw(`${title}-value-container`),
    comparisonContainer: (title: string) => pw(`${title}-comparison-container`),
    breakdownSection: (title: string) => pw(`${title}-breakdown-section`),
    subtitle: (title: string) => pw(`${title}-subtitle`),

    // Breakdown items (template functions)
    breakdown: (title: string, label: string) => pw(`${title}-${label}`),
    breakdownValue: (title: string, label: string) => pw(`${title}-${label}-value`),
    breakdownMetric: (title: string, label: string) => pw(`${title}-${label}-metric`),

    // Simple card value/metric (for cards without breakdown subtitles)
    simpleValue: (title: string) => pw(`${title}-undefined-value`),
    simpleMetric: (title: string) => pw(`${title}-undefined-metric`),

    // Stats day comparison
    statsDay: (title: string) => pw(`${title}-stats-day`),

    // Extended card elements (Median checkout time)
    forAllCustomers: pw('for-all-customers'),
    additionalMetric: (title: string, type: string) => pw(`${title}-additional-metric-${type}`),

    // Specific card selectors for theme detection
    totalSalesMainContainer: pw('Total sales-main-container'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // SIDEBAR
  // ═══════════════════════════════════════════════════════════════════════════
  sidebar: {
    // Toggle sidebar
    toggleSidebar: pw('toggle-sidebar'),

    // Close sidebar button
    closeSidebar: pw('sidebar-v2-toggle'),

    // Sidebar header
    sidebarHeader: tid('sidebar-header-text'),

    // User initials (opens settings)
    userInitials: pw('sidebar-v2-user-initials'),

    // Alternate: testid version
    userInitialsTestId: tid('sidebar-v2-user-initials'),

    // Chat history
    chatHistory: '.conversation-button',
    chatHistoryTestId: tid('conversation-item'),
    noChats: 'text=No chats to show',

    // Settings button (testid version)
    openSettings: tid('sidebar-v2-footer'),
    openSettingsDataPw: pw('sidebar-v2-footer'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // SETTINGS
  // ═══════════════════════════════════════════════════════════════════════════
  settings: {
    // Back button
    backButton: pw('settings-back-button'),
    backButtonTestId: tid('settings-back-button'),

    // Settings container
    settingsContainer: pw('settings'),

    // Settings sections (data-pw versions)
    demoModeSection: pw('demo-mode'),
    demoToggle: pw('demo-toggle'),
    demoToggleTestId: tid('demo-mode-toggle'),
    accountSection: pw('account'),
    accountSectionTestId: tid('account-section'),

    // Merchant & Store in settings
    merchantIcon: pw('merchant-icon'),
    merchantLabel: pw('merchant'),
    merchantValue: pw('merchant-value'),
    merchantNameDataPw: pw('merchant-name'),
    merchantNameTestId: tid('merchant-name'),
    storeIcon: pw('store-icon'),
    storeLabel: pw('stores'),
    storeValue: pw('store-value'),
    storeNameDataPw: pw('store-name'),
    storeNameTestId: tid('store-name'),
    merchantSectionTestId: tid('merchant-section'),
    storeSectionTestId: tid('store-section'),

    // Merchant list
    merchantList: pw('open-merchant-list'),
    storesList: pw('open-stores-list'),

    // Data sources in settings
    dataSourceIcon: pw('data-source-icon'),
    dataSourceLabel: pw('data-source'),
    sourcesSectionTestId: tid('sources-section'),

    // Profile section
    profileSection: pw('profile'),
    profileSectionTestId: tid('profile-section'),
    emailIcon: pw('email-icon'),
    emailId: pw('email-id'),

    // Vibe / Theme
    vibeLabel: pw('vibe-label'),

    // Logout
    logout: pw('logout'),
    logoutTestId: tid('logout'),

    // Logout confirmation dialog
    logoutConfirmButton: pw('confirm-logout-button'),
    logoutConfirmTestId: tid('confirm-logout'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // THEME / VIBE SELECTION
  // ═══════════════════════════════════════════════════════════════════════════
  theme: {
    vibeLabel: pw('vibe-label'),
    vibesList: pw('vibes-list'),
    vibeOptionClassy: pw('vibe-option-classy'),
    vibeOptionBreezy: pw('vibe-option-breezy'),
    selectVibeButton: pw('select-vibe-button'),

    // Theme detection
    totalSalesMainContainer: pw('Total sales-main-container'),
    dandelionWrapper: pw('v2-dandelion-wrapper'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CHAT MODE
  // ═══════════════════════════════════════════════════════════════════════════
  chat: {
    // Input & send
    chatInput: pw('chat-input'),
    askFollowUp: pw('ask-follow-up-questions'),
    askFollowUpTestId: tid('ask-follow-up-questions'),
    sendButton: pw('send-text'),

    // AI response
    aiResponse: pw('ai-chat-message-assistant'),
    aiResponseTestId: tid('ai-chat-message-assistant'),

    // Navigation
    backButton: pw('ai-chat-header-back-button'),

    // Processing indicators
    thinkingIndicator: pw('chat-thinking-indicator'),
    processingIndicator: pw('ai-chat-processing-indicator'),
    aiThinkingToggle: tid('ai-thinking-toggle'),

    // Tool calls
    toolCalls: pw('chat-tool-calls'),

    // Chat message wrapper
    chatMessage: pw('chat-message'),
    messageRowWrapper: '.message-row-wrapper',
    thinkingSteps: '.steps-list li',

    // AI chat response (alternative selector)
    aiChatResponse: pw('ai-chat-response'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // VOICE MODE
  // ═══════════════════════════════════════════════════════════════════════════
  voice: {
    interactiveVoice: pw('Interactive Voice'),
    speakerButton: pw('speaker-button'),
    micButton: pw('mic-button'),
    stopButton: pw('stop-button'),
    voiceAiTextResponse: pw('voice-ai-text-response'),
    voiceAudioMessage: 'audio[data-pw="ai-chat-message-audio"]',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MERCHANT / SHOP SWITCHING (Juspay Management Modal)
  // Flow: Settings -> Data Sources page -> Juspay card -> ManageJuspay modal
  // ═══════════════════════════════════════════════════════════════════════════
  merchantShop: {
    // Open sources list (within settings, navigates to /ai/settings/sources/data)
    openSourcesList: pw('open-sources-list'),

    // Data Sources page
    dataSourcesHeading: pw('data-sources'),
    sourceConnectedJuspay: pw('source-connected-Juspay'),
    viewJuspayDetails: pw('view-Juspay-details'),

    // Manage Juspay modal
    manageJuspayModal: pw('manage-juspay-modal'),
    manageJuspayModalContainer: pw('manage-juspay-modal-container'),
    manageJuspayClose: pw('close-manage-juspay'),

    // Merchant selection (ManageJuspay modal)
    merchantIdsLabel: pw('merchant-ids-label'),
    manageJuspayMerchant: pw('manage-juspay-merchant'),

    // Merchant selector sub-modal (MerchantShopSelectorModal type=merchant)
    merchantSelectorModal: pw('merchant-selector-modal'),
    merchantList: pw('merchant-list'),
    selectMerchantButton: pw('select-merchant-button'),
    closeMerchantSelector: pw('close-merchant-selector'),

    // Store selection (ManageJuspay modal)
    selectStoreLabel: pw('select-store-label'),
    manageJuspayStore: pw('manage-juspay-store'),

    // Shop selector sub-modal (MerchantShopSelectorModal type=shop)
    shopSelectorModal: pw('shop-selector-modal'),
    storesList: pw('stores-list'),
    storeSelector: (shopId: string) => pw(`store-${shopId}`),
    selectShopButton: pw('select-shop-button'),
    closeShopSelector: pw('close-shop-selector'),

    // Dynamic merchant selector
    merchantSelector: (merchantId: string) => pw(`mid-${merchantId}`),

    // Done button
    doneButton: pw('manage-juspay-done-button'),

    // Template for merchant/store radio labels
    merchantRadioLabel: (merchantId: string) => `label[for="merchant-${merchantId}"]`,
    storeRadioLabel: (storeId: string) => `label[for="shop-${storeId}"]`,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DATA SOURCES
  // ═══════════════════════════════════════════════════════════════════════════
  dataSources: {
    // Source count & list
    sourceCount: tid('source-count'),
    openSourcesList: tid('open-sources-list'),
    addNewSource: tid('add-new-source'),

    // Source connect buttons (data-pw="connect-{source.name}")
    googleButton: tid('connect-Google'),
    shopifyButton: tid('connect-Shopify'),
    metaButton: tid('connect-Facebook'),

    // Source cards
    shopifyCard: tid('Shopify'),

    // Connected source indicators (data-pw="source-name-{source.name}")
    sourceNameGoogle: tid('source-name-Google'),
    sourceNameShopify: tid('source-name-Shopify'),
    sourceNameMeta: tid('source-name-Facebook'),
    sourceNameJuspay: tid('source-name-Juspay'),

    // Delete source
    deleteSourceIcon: (type: string) => tid(`delete-source-icon-${type}`),
    removeSource: tid('remove-source'),

    // Shopify connection
    inputShopName: tid('input-shop-name'),
    shopifyConnectButton: tid('shopify-connect-button'),
    shopifyTfaCode: '#account_tfa_code',

    // Back button
    dataSourceBackButton: tid('data-source-back-button'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // GENERATED CONTENT (AI Image Generation)
  // ═══════════════════════════════════════════════════════════════════════════
  generatedContent: {
    // Image component container
    imageComponent: pw('generated-image-component'),
    // Copy button for image
    copyButton: pw('generated-image-copy-button'),
    // Download button for image
    downloadButton: pw('generated-image-download-button'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // GOOGLE AUTH
  // ═══════════════════════════════════════════════════════════════════════════
  googleLoginButton: pw('google-login-button'),

  // ═══════════════════════════════════════════════════════════════════════════
  // SHOPIFY MULTI-STORE
  // ═══════════════════════════════════════════════════════════════════════════
  shopifyMultiStore: {
    settingsHeader: pw('settings'),
    sourceCount: pw('source-count'),
    dataSourcesHeading: pw('data-sources'),
    dataSourceBackButton: pw('data-source-back-button'),
    connectedSources: pw('connected-sources'),
    connectShopify: pw('connect-Shopify'),
    shopifyConnectedCard: pw('source-connected-Shopify'),
    shopifySourceName: pw('source-name-Shopify'),
    viewShopifyDetails: pw('view-Shopify-details'),
    dataSourceModal: pw('data-source-modal'),
    closeModal: pw('close-data-source-modal'),
    activeStoreLabel: pw('active-store-label'),
    manageShopifyButton: pw('manage-shopify-stores-button'),
    disconnectButton: pw('disconnect-button'),
    manageModalContainer: pw('manage-shopify-modal-container'),
    manageModalHeader: pw('manage-shopify-modal'),
    manageModalClose: pw('close-manage-shopify'),
    shopifyStoresList: pw('shopify-stores-list'),
    shopListItem: '.selector-list-item',
    selectedShopWrapper: '.selector-button-wrapper.selected',
    unselectedShopWrapper: '.selector-button-wrapper:not(.selected)',
    shopNameText: '.button-text',
    addAnotherStore: pw('add-another-shopify-store-button'),
    confirmSelection: pw('confirm-shopify-selection-button'),
    manageModalBackImage: '[data-pw="manage-shopify-modal-container"] img.header-left-img',
    deleteConfirmModal: pw('delete-source-modal'),
    deleteModalTitle: pw('delete-source-title'),
    deleteModalMessage: pw('delete-source-message'),
    cancelDeleteButton: 'button[data-pw="cancel-delete-source"]',
    confirmDeleteButton: 'button[data-pw="remove-source"]',
    shopifyInputWrapper: pw('input-shop-name'),
    shopifyInputField: '[data-pw="input-shop-name"] input',
    shopifyConnectButton: pw('shopify-connect-button'),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // COMMON
  // ═══════════════════════════════════════════════════════════════════════════
  common: {
    backButton: pw('back-button'),
    backButtonTestId: tid('back-button'),
    closeButton: 'img[src*="cross"]',
    loadingSpinner: '.loading-spinner',
  },
};

/**
 * Helper to get nth element selector (for multiple matching elements)
 */
export function getNthSelector(selector: string, index: number): string {
  return `${selector}:nth-of-type(${index + 1})`;
}

export default AppLocators;
