const authView = document.querySelector("#auth-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginPanel = document.querySelector("#login-panel");
const registerPanel = document.querySelector("#register-panel");
const forgotPanel = document.querySelector("#forgot-panel");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const forgotRequestForm = document.querySelector("#forgot-request-form");
const forgotResetForm = document.querySelector("#forgot-reset-form");
const resetCodeSection = document.querySelector("#reset-code-section");
const tradeForm = document.querySelector("#trade-form");
const tradeList = document.querySelector("#trade-list");
const tradeEmpty = document.querySelector("#trade-empty");
const tradeMessage = document.querySelector("#trade-message");
const langSelect = document.querySelector("#language-select");
const themeToggle = document.querySelector("#theme-toggle");

let csrfToken = "";
let profile = null;
let trades = [];
let selectedTradeIds = new Set();
let currentEditId = "";
let editingAttachments = [];

const accountErrorMessages = {
    tr: {
        unavailable: "Hesap servisine ulaşılamıyor. Sayfayı http://localhost:3000/pages/account.html adresinden açtığını ve sunucunun çalıştığını kontrol et. Gerekirse yeni bir sekmede http://localhost:3000/api/health adresini aç; yanıt gelmiyorsa terminalde proje klasöründe npm start komutunu çalıştır.",
        timedOut: "İstek zaman aşımına uğradı. Sunucunun çalıştığını kontrol edip tekrar dene.",
        invalidResponse: "Sunucudan beklenmeyen bir yanıt geldi. Sayfayı yenileyip tekrar dene; sorun sürerse biraz sonra yeniden dene.",
        wrongCredentials: "E-posta veya şifre doğru değil. Bilgilerini kontrol et ya da “Şifremi unuttum?” bağlantısıyla güvenli sıfırlama iste.",
        duplicateEmail: "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene veya şifreni unuttuysan güvenli sıfırlama bağlantısı iste.",
        invalidRegistration: "Hesap oluşturmak için tüm zorunlu alanları doldur, en az bir piyasa seç, en az 12 karakterli şifre belirle ve koşul/gizlilik onaylarını işaretle.",
        invalidReset: "Sıfırlama bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı iste; yeni şifren en az 12 karakter olmalı.",
        tooManyAttempts: "Çok fazla deneme yapıldı. Güvenliğin için bir süre bekleyip tekrar dene.",
        origin: "Güvenli bağlantı doğrulanamadı. Hesap sayfasını http://localhost:3000/pages/account.html adresinden aç; Live Server veya başka bir port kullanma.",
        serverError: "Hesap işlemi şu anda tamamlanamadı. Birkaç saniye sonra tekrar dene. Sorun sürerse http://localhost:3000/api/health adresinin yanıt verdiğini kontrol et.",
        requestRejected: "İstek tamamlanamadı. Form bilgilerini kontrol edip tekrar dene."
    },
    en: {
        unavailable: "The account service cannot be reached. Open http://localhost:3000/pages/account.html and make sure the server is running. You can check http://localhost:3000/api/health in a new tab; if it does not respond, run npm start from the project folder in Terminal.",
        timedOut: "The request timed out. Check that the server is running, then try again.",
        invalidResponse: "The server returned an unexpected response. Refresh the page and try again; if the issue continues, try again shortly.",
        wrongCredentials: "The email or password is incorrect. Check your details or use “Forgot password?” to request a secure reset link.",
        duplicateEmail: "An account already uses this email. Sign in, or request a secure password-reset link if you forgot your password.",
        invalidRegistration: "To create an account, complete all required fields, select at least one market, use a password of 12 or more characters, and accept the terms and privacy notice.",
        invalidReset: "The reset link is invalid or expired. Request a new link; your new password must be at least 12 characters.",
        tooManyAttempts: "There have been too many attempts. For your security, wait a while and try again.",
        origin: "The secure connection could not be verified. Open the account page at http://localhost:3000/pages/account.html; do not use Live Server or a different port.",
        serverError: "The account request could not be completed right now. Try again in a few seconds. If the problem continues, check that http://localhost:3000/api/health responds.",
        requestRejected: "The request could not be completed. Check the form and try again."
    },
    fr: {
        unavailable: "Le service de compte est inaccessible. Ouvrez http://localhost:3000/pages/account.html et vérifiez que le serveur fonctionne. Consultez http://localhost:3000/api/health dans un nouvel onglet ; si aucune réponse n'arrive, lancez npm start dans le dossier du projet.",
        timedOut: "La demande a expiré. Vérifiez que le serveur fonctionne, puis réessayez.",
        invalidResponse: "Le serveur a renvoyé une réponse inattendue. Actualisez la page et réessayez ; si le problème persiste, réessayez plus tard.",
        wrongCredentials: "L'adresse e-mail ou le mot de passe est incorrect. Vérifiez vos informations ou utilisez « Mot de passe oublié ? » pour recevoir un lien sécurisé.",
        duplicateEmail: "Un compte utilise déjà cette adresse e-mail. Connectez-vous ou demandez un lien sécurisé si vous avez oublié votre mot de passe.",
        invalidRegistration: "Pour créer un compte, remplissez tous les champs obligatoires, choisissez au moins un marché, utilisez un mot de passe d'au moins 12 caractères et acceptez les conditions et l'avis de confidentialité.",
        invalidReset: "Le lien de réinitialisation est invalide ou expiré. Demandez-en un nouveau ; le mot de passe doit comporter au moins 12 caractères.",
        tooManyAttempts: "Il y a eu trop de tentatives. Pour votre sécurité, attendez un peu avant de réessayer.",
        origin: "La connexion sécurisée n'a pas pu être vérifiée. Ouvrez la page via http://localhost:3000/pages/account.html, sans Live Server ni autre port.",
        serverError: "La demande n'a pas pu aboutir. Réessayez dans quelques secondes. Si le problème persiste, vérifiez que http://localhost:3000/api/health répond.",
        requestRejected: "La demande n'a pas pu aboutir. Vérifiez le formulaire et réessayez."
    },
    es: {
        unavailable: "No se puede acceder al servicio de cuenta. Abre http://localhost:3000/pages/account.html y comprueba que el servidor esté activo. Consulta http://localhost:3000/api/health en otra pestaña; si no responde, ejecuta npm start desde la carpeta del proyecto.",
        timedOut: "La solicitud ha agotado el tiempo de espera. Comprueba que el servidor esté activo e inténtalo de nuevo.",
        invalidResponse: "El servidor ha enviado una respuesta inesperada. Actualiza la página e inténtalo de nuevo; si continúa el problema, vuelve a intentarlo más tarde.",
        wrongCredentials: "El correo o la contraseña no son correctos. Comprueba los datos o usa «¿Olvidaste tu contraseña?» para solicitar un enlace seguro.",
        duplicateEmail: "Ya existe una cuenta con este correo. Inicia sesión o solicita un enlace seguro si olvidaste la contraseña.",
        invalidRegistration: "Para crear una cuenta, completa los campos obligatorios, selecciona al menos un mercado, usa una contraseña de 12 caracteres o más y acepta las condiciones y el aviso de privacidad.",
        invalidReset: "El enlace para restablecer la contraseña no es válido o ha caducado. Solicita otro; la nueva contraseña debe tener al menos 12 caracteres.",
        tooManyAttempts: "Se han realizado demasiados intentos. Por seguridad, espera un poco antes de volver a intentarlo.",
        origin: "No se pudo verificar la conexión segura. Abre la página en http://localhost:3000/pages/account.html; no uses Live Server ni otro puerto.",
        serverError: "No se pudo completar la solicitud. Inténtalo de nuevo en unos segundos. Si continúa, comprueba que http://localhost:3000/api/health responda.",
        requestRejected: "No se pudo completar la solicitud. Revisa el formulario e inténtalo de nuevo."
    },
    de: {
        unavailable: "Der Kontodienst ist nicht erreichbar. Öffne http://localhost:3000/pages/account.html und prüfe, ob der Server läuft. Rufe http://localhost:3000/api/health in einem neuen Tab auf; falls keine Antwort kommt, starte npm start im Projektordner.",
        timedOut: "Die Anfrage hat zu lange gedauert. Prüfe, ob der Server läuft, und versuche es erneut.",
        invalidResponse: "Der Server hat eine unerwartete Antwort gesendet. Aktualisiere die Seite und versuche es erneut; falls das Problem bleibt, probiere es später noch einmal.",
        wrongCredentials: "E-Mail-Adresse oder Passwort ist falsch. Prüfe deine Angaben oder nutze „Passwort vergessen?“, um einen sicheren Link anzufordern.",
        duplicateEmail: "Für diese E-Mail-Adresse gibt es bereits ein Konto. Melde dich an oder fordere einen sicheren Link an, falls du dein Passwort vergessen hast.",
        invalidRegistration: "Fülle zum Erstellen eines Kontos alle Pflichtfelder aus, wähle mindestens einen Markt, nutze ein Passwort mit mindestens 12 Zeichen und akzeptiere die Bedingungen und Datenschutzhinweise.",
        invalidReset: "Der Link zum Zurücksetzen ist ungültig oder abgelaufen. Fordere einen neuen an; das neue Passwort muss mindestens 12 Zeichen lang sein.",
        tooManyAttempts: "Es gab zu viele Versuche. Warte zu deiner Sicherheit kurz und versuche es erneut.",
        origin: "Die sichere Verbindung konnte nicht bestätigt werden. Öffne die Seite unter http://localhost:3000/pages/account.html, nicht über Live Server oder einen anderen Port.",
        serverError: "Die Anfrage konnte gerade nicht abgeschlossen werden. Versuche es in einigen Sekunden erneut. Prüfe bei anhaltenden Problemen, ob http://localhost:3000/api/health antwortet.",
        requestRejected: "Die Anfrage konnte nicht abgeschlossen werden. Prüfe das Formular und versuche es erneut."
    }
};

function currentAccountLanguage() {
    const selected = langSelect?.value || localStorage.getItem("ledgerly-language") || "tr";
    return accountErrorMessages[selected] ? selected : "tr";
}

async function apiRequest(path, options = {}) {
    const language = currentAccountLanguage();
    const messages = accountErrorMessages[language];
    if (location.protocol === "file:") {
        throw new Error(messages.unavailable);
    }
    const method = (options.method || "GET").toUpperCase();
    const headers = { "content-type": "application/json", ...options.headers };
    if (csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method)) {
        headers["x-csrf-token"] = csrfToken;
    }
    if (["POST", "PUT", "PATCH"].includes(method) && typeof options.body === "string") {
        try {
            const body = JSON.parse(options.body);
            if (!body.lang) {
                body.lang = language;
                options = { ...options, body: JSON.stringify(body) };
            }
        } catch {
            // Preserve a non-JSON request body for the server to handle.
        }
    }
    const requestUrl = new URL(path, location.href);
    let response;
    try {
        response = await fetch(requestUrl, { credentials: "same-origin", ...options, headers });
    } catch (error) {
        console.error("Account API network failure", { method, path: requestUrl.pathname, name: error.name, message: error.message });
        throw new Error(error.name === "AbortError" ? messages.timedOut : messages.unavailable);
    }
    const responseText = await response.text();
    let result = {};
    if (responseText) {
        try {
            result = JSON.parse(responseText);
        } catch {
            if (response.ok) {
                console.error("Account API returned a non-JSON success response", { method, path: requestUrl.pathname, status: response.status, contentType: response.headers.get("content-type") });
                throw new Error(messages.invalidResponse);
            }
        }
    }
    if (!response.ok) {
        console.error("Account API request rejected", { method, path: requestUrl.pathname, status: response.status, code: result.code, requestId: result.requestId, error: result.error });
        if (response.status === 401 && requestUrl.pathname.endsWith("/login")) throw new Error(messages.wrongCredentials);
        if (response.status === 409 && requestUrl.pathname.endsWith("/register")) throw new Error(messages.duplicateEmail);
        if (response.status === 400 && requestUrl.pathname.endsWith("/register")) throw new Error(messages.invalidRegistration);
        if (response.status === 400 && requestUrl.pathname.endsWith("/reset-password")) throw new Error(messages.invalidReset);
        if (response.status === 403) throw new Error(messages.origin);
        if (response.status === 429) throw new Error(messages.tooManyAttempts);
        if (response.status >= 500) throw new Error(messages.serverError);
        throw new Error(messages.requestRejected);
    }
    return result;
}

const marketNames = {
    forex: "Forex",
    crypto_spot: "Kripto spot",
    crypto_futures: "Kripto vadeli",
    bist: "BIST",
    viop: "VİOP",
    us_stocks: "ABD hisseleri",
    commodities: "Emtia",
    indices: "Endeks",
    options: "Opsiyon",
    other: "Diğer"
};

// Comprehensive i18n Dictionary
const accountTranslations = {
    tr: {
        plansAndSupport: "Planlar ve destek",
        authEyebrow: "KİŞİSEL TRADING ALANIN",
        authMainTitle: "İşlemlerin<br><em>sana özel.</em>",
        authDescription: "Her kaydın hesabında şifreli saklanır. Piyasalarını ve işlem alışkanlıklarını belirle, profesyonel trade günlüğünü hemen kullanmaya başla.",
        authVaultNotice: "Trade ve hesap verilerin sana özel AES-256-GCM şifreli kasada korunur.",
        tabLogin: "Giriş yap",
        tabRegister: "Hesap oluştur",
        registerPrompt: "Hesabın yok mu?",
        loginPrompt: "Zaten hesabın var mı?",
        loginTitle: "Tekrar hoş geldin",
        loginSubtitle: "Kişisel trade günlüğüne güvenli giriş yap.",
        labelEmail: "E-posta",
        labelPassword: "Şifre",
        labelPasswordHint: "(En az 12 karakter)",
        linkForgot: "Şifremi unuttum?",
        btnLogin: "Giriş yap",
        registerTitle: "Hesabını oluştur",
        registerSubtitle: "Günlüğünü trading tarzına göre 1 dakikada hazırla.",
        registerExtrasSummary: "Profil ve işlem tercihlerin",
        labelFullName: "Ad soyad",
        labelPhone: "Telefon",
        legendMarkets: "İşlem yaptığın piyasalar (Hızlı Seçim)",
        labelIntensity: "İşlem yoğunluğun",
        intensityOccasional: "Ara sıra",
        intensityWeekly: "Haftada birkaç",
        intensityDaily: "Günde birkaç",
        intensityActive: "Günde çok sayıda (Scalp)",
        labelCurrency: "Rapor para birimi",
        labelSymbols: "Takip ettiğin pariteler / semboller",
        labelSymbolsHint: "(Virgülle ayırabilirsin)",
        consentText: "Gizlilik bildirimini ve verilerimin AES-256-GCM ile şifrelenmesini onaylıyorum. ",
        termsAcceptanceText: 'Kullanım koşullarını kabul ediyorum. <a href="legal.html#terms" target="_blank" rel="noopener noreferrer">Kullanım Koşulları</a>',
        privacyAcknowledgementText: 'Gizlilik ve KVKK aydınlatma metnini okudum. <a href="legal.html#privacy" target="_blank" rel="noopener noreferrer">Aydınlatma Metni</a>',
        btnRegister: "Güvenli Hesap Oluştur",
        forgotTitle: "Şifremi Unuttum",
        forgotSubtitle: "Kayıtlı e-posta adresini girerek şifreni güvenle sıfırla.",
        btnSendResetCode: "Sıfırlama Bağlantısı Gönder",
        resetNewPwdTitle: "Yeni Şifre Belirle",
        labelResetToken: "E-postadaki Sıfırlama Kodu",
        labelNewPassword: "Yeni Şifreniz",
        btnApplyNewPassword: "Şifremi Güncelle ve Giriş Yap",
        dashEyebrow: "KİŞİSEL ALAN",
        dashGreeting: "Merhaba",
        dashSubtitle: "Trade günlüğün sadece senin hesabında şifreli olarak saklanır.",
        btnExportCsv: "Tümünü CSV İndir",
        btnExportJson: "JSON Yedeği",
        btnLogout: "Çıkış Yap ↗",
        vaultTitle: "Şifreli Kişisel Kasa",
        vaultDesc: "Profilin, işlemlerin ve grafiklerin AES-256-GCM ile diskte şifreli tutulur; parolan scrypt özeti olarak saklanır. Şifreleme anahtarı uygulama sunucusunda bulunduğundan bu uçtan uca şifreleme değildir. Dışa aktarımlar şifresizdir.",
        journalEyebrow: "YENİ KAYIT",
        journalHeading: "Trade Günlüğüne Ekle",
        journalStep: "01 / KAYIT",
        tradeBasics: "Temel bilgiler",
        tradeRiskDetails: "Pozisyon ve risk detayları",
        tradeReviewDetails: "Notlar ve değerlendirme",
        tradeMediaDetails: "Grafik ve ekran görüntüleri",
        tradeMarket: "Piyasa",
        tradeSelect: "Piyasa seç",
        tradeSymbol: "Parite / Sembol",
        tradeSide: "Yön",
        tradeLong: "Long / Alış",
        tradeShort: "Short / Satış",
        orderMarket: "Piyasa",
        orderLimit: "Limit",
        orderStop: "Stop",
        tradeOpenedAt: "Açılış Tarihi",
        tradeClosedAt: "Kapanış Tarihi",
        tradeOrderType: "İşlem Tipi",
        tradeTimeframe: "Zaman Dilimi",
        tradeEntryPrice: "Giriş Fiyatı",
        tradeExitPrice: "Çıkış Fiyatı",
        tradeOutcome: "İşlem sonucu",
        outcomeOpen: "Açık",
        outcomeWin: "Kâr",
        outcomeLoss: "Zarar",
        outcomeBreakeven: "Başabaş",
        outcomePartial: "Kısmi kapandı",
        tradeExitReason: "Çıkış nedeni",
        exitReasonSelect: "Seç",
        exitReasonTakeProfit: "Take profit çalıştı",
        exitReasonStopLoss: "Stop loss çalıştı",
        exitReasonBreakeven: "Başabaşta kapandı",
        exitReasonManual: "Elle kapattım",
        exitReasonLiquidation: "Likide oldu",
        exitReasonPartial: "Kısmi çıkış",
        tradeQuantity: "Miktar / Kontrat",
        tradeLeverage: "Kaldıraç",
        tradeStopLoss: "Stop Loss",
        tradeTakeProfit: "Take Profit",
        tradeBreakEvenPrice: "Başabaş seviyesine çekilen stop",
        tradeBreakEvenMoved: "Stop'u işlem sırasında başabaş seviyesine çektim",
        tradeRiskPercent: "Planlanan Risk (%)",
        tradeFees: "Komisyon / Ücret",
        tradeFunding: "Fonlama / Swap",
        tradeStrategy: "Strateji / Kurallar (5N1K)",
        tradeSetupType: "Kurulum / Setup",
        tradeSession: "Seans",
        tradeMoodBefore: "İşlem Öncesi Duygu",
        tradeMoodAfter: "İşlem Sonrası Duygu",
        tradeCurrency: "Rapor Para Birimi",
        tradeNotes: "İşlem Notları & 5N1K Analizi",
        tradeEntryReason: "İşleme giriş gerekçem",
        tradeConfluences: "Giriş teyitleri / confluence",
        tradeMarketContext: "Piyasa koşulları",
        tradeExitNotes: "Çıkış değerlendirmesi",
        tradeAttachments: "Grafik ekran görüntüleri",
        tradeAttachmentsHint: "En fazla 4 adet PNG, JPEG veya WebP; her biri en fazla 2 MB.",
        tradeFollowedPlan: "İşlem planıma ve kurallarıma sadık kaldım",
        btnSaveTrade: "Trade Kaydet",
        btnCancel: "Vazgeç",
        archiveEyebrow: "KİŞİSEL ARŞİV",
        archiveHeading: "Trade Geçmişin",
        searchPlaceholder: "Sembol / strateji ara",
        filterAllMarkets: "Tüm piyasalar",
        btnExportSelectedCsv: "Seçileni CSV İndir",
        btnExportSelectedJson: "Seçileni JSON İndir",
        emptyTrades: "Henüz trade kaydetmedin.",
        footerTagline: "Kişisel trading günlüğü",
        footerPrivacy: "Gizlilik ve kullanım"
    },
    en: {
        plansAndSupport: "Plans & Support",
        authEyebrow: "YOUR PRIVATE TRADING SPACE",
        authMainTitle: "Your trades,<br><em>private to you.</em>",
        authDescription: "Every record is stored encrypted in your vault. Set your markets and habits, and start keeping your edge today.",
        authVaultNotice: "Trades and account records are protected with client-isolated AES-256-GCM encryption.",
        tabLogin: "Sign in",
        tabRegister: "Create account",
        registerPrompt: "Don't have an account?",
        loginPrompt: "Already have an account?",
        loginTitle: "Welcome back",
        loginSubtitle: "Sign in securely to your personal trading journal.",
        labelEmail: "Email",
        labelPassword: "Password",
        labelPasswordHint: "(At least 12 characters)",
        linkForgot: "Forgot password?",
        btnLogin: "Sign in",
        registerTitle: "Create your account",
        registerSubtitle: "Set up your journal in 1 minute to match your style.",
        registerExtrasSummary: "Your profile and trading preferences",
        labelFullName: "Full name",
        labelPhone: "Phone",
        legendMarkets: "Active Markets (Quick Pick)",
        labelIntensity: "Trading intensity",
        intensityOccasional: "Occasional",
        intensityWeekly: "A few times a week",
        intensityDaily: "A few times a day",
        intensityActive: "Very active (Scalp)",
        labelCurrency: "Report currency",
        labelSymbols: "Tracked pairs / symbols",
        labelSymbolsHint: "(Comma separated)",
        consentText: "I agree to the privacy policy and AES-256-GCM vault encryption. ",
        termsAcceptanceText: 'I accept the <a href="legal.html#terms" target="_blank" rel="noopener noreferrer">Terms of Use</a>.',
        privacyAcknowledgementText: 'I have read the <a href="legal.html#privacy" target="_blank" rel="noopener noreferrer">Privacy and KVKK Notice</a>.',
        btnRegister: "Create Secure Account",
        forgotTitle: "Forgot Password",
        forgotSubtitle: "Enter your registered email to reset your password safely.",
        btnSendResetCode: "Email Reset Link",
        resetNewPwdTitle: "Set New Password",
        labelResetToken: "Reset Code from Email",
        labelNewPassword: "New Password",
        btnApplyNewPassword: "Update Password & Sign In",
        dashEyebrow: "PRIVATE VAULT",
        dashGreeting: "Welcome",
        dashSubtitle: "Your trading journal is encrypted and strictly accessible by you.",
        btnExportCsv: "Export All CSV",
        btnExportJson: "JSON Backup",
        btnLogout: "Sign Out ↗",
        vaultTitle: "Encrypted Private Vault",
        vaultDesc: "Your profile, trades, and charts are encrypted at rest with AES-256-GCM; your password is stored as a scrypt hash. The application server holds the encryption key, so this is not end-to-end encryption. Exports are unencrypted.",
        journalEyebrow: "NEW ENTRY",
        journalHeading: "Log New Trade",
        journalStep: "01 / LOG",
        tradeBasics: "Trade basics",
        tradeRiskDetails: "Position & risk details",
        tradeReviewDetails: "Notes & review",
        tradeMediaDetails: "Charts & screenshots",
        tradeMarket: "Market",
        tradeSelect: "Select market",
        tradeSymbol: "Pair / Symbol",
        tradeSide: "Side",
        tradeLong: "Long / Buy",
        tradeShort: "Short / Sell",
        orderMarket: "Market",
        orderLimit: "Limit",
        orderStop: "Stop",
        tradeOpenedAt: "Open Date",
        tradeClosedAt: "Close Date",
        tradeOrderType: "Order Type",
        tradeTimeframe: "Timeframe",
        tradeEntryPrice: "Entry Price",
        tradeExitPrice: "Exit Price",
        tradeOutcome: "Trade outcome",
        outcomeOpen: "Open",
        outcomeWin: "Profit",
        outcomeLoss: "Loss",
        outcomeBreakeven: "Breakeven",
        outcomePartial: "Partially closed",
        tradeExitReason: "Exit reason",
        exitReasonSelect: "Select",
        exitReasonTakeProfit: "Take profit hit",
        exitReasonStopLoss: "Stop loss hit",
        exitReasonBreakeven: "Closed at breakeven",
        exitReasonManual: "Closed manually",
        exitReasonLiquidation: "Liquidated",
        exitReasonPartial: "Partial exit",
        tradeQuantity: "Quantity / Contracts",
        tradeLeverage: "Leverage",
        tradeStopLoss: "Stop Loss",
        tradeTakeProfit: "Take Profit",
        tradeBreakEvenPrice: "Stop moved to breakeven",
        tradeBreakEvenMoved: "I moved my stop to breakeven during the trade",
        tradeRiskPercent: "Planned Risk (%)",
        tradeFees: "Fees & Commissions",
        tradeFunding: "Funding / Swap",
        tradeStrategy: "Strategy & Rules (5W1H)",
        tradeSetupType: "Setup",
        tradeSession: "Session",
        tradeMoodBefore: "Mood Before",
        tradeMoodAfter: "Mood After",
        tradeCurrency: "Reporting Currency",
        tradeNotes: "Trade Notes & Analysis",
        tradeEntryReason: "Why I entered this trade",
        tradeConfluences: "Entry confirmations / confluences",
        tradeMarketContext: "Market conditions",
        tradeExitNotes: "Exit review",
        tradeAttachments: "Chart screenshots",
        tradeAttachmentsHint: "Up to 4 PNG, JPEG, or WebP images; 2 MB each.",
        tradeFollowedPlan: "I adhered strictly to my trade plan",
        btnSaveTrade: "Save Trade",
        btnCancel: "Cancel",
        archiveEyebrow: "PERSONAL ARCHIVE",
        archiveHeading: "Trade History",
        searchPlaceholder: "Search symbol / strategy",
        filterAllMarkets: "All markets",
        btnExportSelectedCsv: "Export Selected CSV",
        btnExportSelectedJson: "Export Selected JSON",
        emptyTrades: "No trades logged yet.",
        footerTagline: "Personal trading journal",
        footerPrivacy: "Privacy & Terms"
    },
    fr: {
        plansAndSupport: "Forfaits & Support",
        authEyebrow: "ESPACE DE TRADING PERSONNEL",
        authMainTitle: "Vos trades,<br><em>en toute intimité.</em>",
        authDescription: "Tous vos enregistrements sont chiffrés. Choisissez vos marchés et commencez à consigner vos décisions dès aujourd'hui.",
        authVaultNotice: "Vos données sont protégées par un coffre-fort chiffré AES-256-GCM dédié.",
        tabLogin: "Connexion",
        tabRegister: "Créer un compte",
        registerPrompt: "Vous n'avez pas de compte ?",
        loginPrompt: "Vous avez déjà un compte ?",
        loginTitle: "Bon retour",
        loginSubtitle: "Connectez-vous en sécurité à votre journal de trading.",
        labelEmail: "E-mail",
        labelPassword: "Mot de passe",
        labelPasswordHint: "(Au moins 12 caractères)",
        linkForgot: "Mot de passe oublié ?",
        btnLogin: "Se connecter",
        registerTitle: "Créer votre compte",
        registerSubtitle: "Configurez votre journal en 1 minute selon vos habitudes.",
        registerExtrasSummary: "Votre profil et vos préférences de trading",
        labelFullName: "Nom et prénom",
        labelPhone: "Téléphone",
        legendMarkets: "Marchés actifs (Sélection rapide)",
        labelIntensity: "Intensité de trading",
        intensityOccasional: "Occasionnel",
        intensityWeekly: "Quelques fois par semaine",
        intensityDaily: "Quelques fois par jour",
        intensityActive: "Très actif (Scalp)",
        labelCurrency: "Devise du rapport",
        labelSymbols: "Paires / symboles suivis",
        labelSymbolsHint: "(Séparés par des virgules)",
        consentText: "J'accepte la politique de confidentialité et le chiffrement AES-256-GCM. ",
        termsAcceptanceText: 'J’accepte les <a href="legal.html#terms" target="_blank" rel="noopener noreferrer">Conditions d’utilisation</a>.',
        privacyAcknowledgementText: 'J’ai lu la <a href="legal.html#privacy" target="_blank" rel="noopener noreferrer">Politique de confidentialité</a>.',
        btnRegister: "Créer un compte sécurisé",
        forgotTitle: "Mot de passe oublié",
        forgotSubtitle: "Indiquez votre adresse e-mail pour réinitialiser votre mot de passe.",
        btnSendResetCode: "Envoyer le lien de réinitialisation",
        resetNewPwdTitle: "Nouveau mot de passe",
        labelResetToken: "Code de réinitialisation reçu par e-mail",
        labelNewPassword: "Nouveau mot de passe",
        btnApplyNewPassword: "Mettre à jour & Se connecter",
        dashEyebrow: "ESPACE PERSONNEL",
        dashGreeting: "Bienvenue",
        dashSubtitle: "Votre journal de trading est chiffré et strictement accessible par vous.",
        btnExportCsv: "Exporter tout en CSV",
        btnExportJson: "Sauvegarde JSON",
        btnLogout: "Déconnexion ↗",
        vaultTitle: "Coffre personnel chiffré",
        vaultDesc: "Votre profil, vos trades et vos graphiques sont chiffrés au repos avec AES-256-GCM ; votre mot de passe est stocké sous forme de hachage scrypt. Le serveur détient la clé de chiffrement : ce n'est donc pas un chiffrement de bout en bout. Les exports ne sont pas chiffrés.",
        journalEyebrow: "NOUVELLE ENTRÉE",
        journalHeading: "Ajouter au journal",
        journalStep: "01 / ENREGISTRER",
        tradeBasics: "Informations principales",
        tradeRiskDetails: "Position et risque",
        tradeReviewDetails: "Notes et analyse",
        tradeMediaDetails: "Graphiques et captures",
        tradeMarket: "Marché",
        tradeSelect: "Choisir un marché",
        tradeSymbol: "Paire / Symbole",
        tradeSide: "Sens",
        tradeLong: "Long / Achat",
        tradeShort: "Short / Vente",
        orderMarket: "Marché",
        orderLimit: "Limite",
        orderStop: "Stop",
        tradeOpenedAt: "Date d'ouverture",
        tradeClosedAt: "Date de fermeture",
        tradeOrderType: "Type d'ordre",
        tradeTimeframe: "Unité de temps",
        tradeEntryPrice: "Prix d'entrée",
        tradeExitPrice: "Prix de sortie",
        tradeOutcome: "Résultat du trade",
        outcomeOpen: "Ouvert",
        outcomeWin: "Gain",
        outcomeLoss: "Perte",
        outcomeBreakeven: "À l'équilibre",
        outcomePartial: "Partiellement clôturé",
        tradeExitReason: "Motif de sortie",
        exitReasonSelect: "Choisir",
        exitReasonTakeProfit: "Take profit atteint",
        exitReasonStopLoss: "Stop loss atteint",
        exitReasonBreakeven: "Clôturé à l'équilibre",
        exitReasonManual: "Clôture manuelle",
        exitReasonLiquidation: "Liquidation",
        exitReasonPartial: "Sortie partielle",
        tradeQuantity: "Quantité / Contrats",
        tradeLeverage: "Effet de levier",
        tradeStopLoss: "Stop Loss",
        tradeTakeProfit: "Take Profit",
        tradeBreakEvenPrice: "Stop déplacé au seuil de rentabilité",
        tradeBreakEvenMoved: "J'ai déplacé le stop au seuil de rentabilité",
        tradeRiskPercent: "Risque prévu (%)",
        tradeFees: "Frais / Commissions",
        tradeFunding: "Financement / Swap",
        tradeStrategy: "Stratégie & Règles (5W1H)",
        tradeSetupType: "Configuration",
        tradeSession: "Session",
        tradeMoodBefore: "Émotion avant",
        tradeMoodAfter: "Émotion après",
        tradeCurrency: "Devise de compte",
        tradeNotes: "Notes et analyse du trade",
        tradeEntryReason: "Pourquoi je suis entré dans ce trade",
        tradeConfluences: "Confirmations d'entrée / confluences",
        tradeMarketContext: "Conditions du marché",
        tradeExitNotes: "Analyse de la sortie",
        tradeAttachments: "Captures des graphiques",
        tradeAttachmentsHint: "Jusqu'à 4 images PNG, JPEG ou WebP ; 2 Mo chacune.",
        tradeFollowedPlan: "J'ai suivi strictement mon plan de trading",
        btnSaveTrade: "Enregistrer le trade",
        btnCancel: "Annuler",
        archiveEyebrow: "ARCHIVES",
        archiveHeading: "Historique des trades",
        searchPlaceholder: "Rechercher symbole / stratégie",
        filterAllMarkets: "Tous les marchés",
        btnExportSelectedCsv: "Exporter la sélection en CSV",
        btnExportSelectedJson: "Exporter la sélection en JSON",
        emptyTrades: "Aucun trade enregistré pour le moment.",
        footerTagline: "Journal de trading personnel",
        footerPrivacy: "Confidentialité et conditions"
    },
    es: {
        plansAndSupport: "Planes y apoyo",
        authEyebrow: "TU ESPACIO PERSONAL DE TRADING",
        authMainTitle: "Tus operaciones,<br><em>totalmente privadas.</em>",
        authDescription: "Cada registro se almacena cifrado en tu bóveda. Configura tus mercados y hábitos, y perfecciona tu método hoy mismo.",
        authVaultNotice: "Tus datos están protegidos en una bóveda cifrada con AES-256-GCM dedicada.",
        tabLogin: "Iniciar sesión",
        tabRegister: "Crear cuenta",
        registerPrompt: "¿No tienes una cuenta?",
        loginPrompt: "¿Ya tienes una cuenta?",
        loginTitle: "Bienvenido de nuevo",
        loginSubtitle: "Inicia sesión con seguridad en tu diario de trading.",
        labelEmail: "Correo electrónico",
        labelPassword: "Contraseña",
        labelPasswordHint: "(Mínimo 12 caracteres)",
        linkForgot: "¿Olvidaste tu contraseña?",
        btnLogin: "Iniciar sesión",
        registerTitle: "Crea tu cuenta",
        registerSubtitle: "Prepara tu diario en 1 minuto según tu estilo operativo.",
        registerExtrasSummary: "Tu perfil y tus preferencias de trading",
        labelFullName: "Nombre completo",
        labelPhone: "Teléfono",
        legendMarkets: "Mercados que operas (Selección rápida)",
        labelIntensity: "Frecuencia de operativa",
        intensityOccasional: "Ocasional",
        intensityWeekly: "Varias veces por semana",
        intensityDaily: "Varias veces al día",
        intensityActive: "Muy activo (Scalp)",
        labelCurrency: "Moneda del informe",
        labelSymbols: "Pares / símbolos seguidos",
        labelSymbolsHint: "(Separados por comas)",
        consentText: "Acepto la política de privacidad y el cifrado de datos con AES-256-GCM. ",
        termsAcceptanceText: 'Acepto las <a href="legal.html#terms" target="_blank" rel="noopener noreferrer">Condiciones de uso</a>.',
        privacyAcknowledgementText: 'He leído el <a href="legal.html#privacy" target="_blank" rel="noopener noreferrer">Aviso de privacidad</a>.',
        btnRegister: "Crear Cuenta Segura",
        forgotTitle: "Recuperar Contraseña",
        forgotSubtitle: "Introduce tu correo para restablecer tu contraseña con total seguridad.",
        btnSendResetCode: "Enviar enlace de restablecimiento",
        resetNewPwdTitle: "Establecer Nueva Contraseña",
        labelResetToken: "Código recibido por correo",
        labelNewPassword: "Nueva contraseña",
        btnApplyNewPassword: "Actualizar Contraseña e Iniciar Sesión",
        dashEyebrow: "ÁREA PRIVADA",
        dashGreeting: "Hola",
        dashSubtitle: "Tu diario de trading está cifrado y accesible solo por ti.",
        btnExportCsv: "Descargar todo en CSV",
        btnExportJson: "Copia de respaldo JSON",
        btnLogout: "Cerrar sesión ↗",
        vaultTitle: "Bóveda personal cifrada",
        vaultDesc: "Tu perfil, operaciones y gráficos se cifran en reposo con AES-256-GCM; tu contraseña se guarda como hash scrypt. El servidor de la aplicación tiene la clave, así que no es cifrado de extremo a extremo. Las exportaciones no están cifradas.",
        journalEyebrow: "NUEVA ENTRADA",
        journalHeading: "Registrar Operación",
        journalStep: "01 / REGISTRO",
        tradeBasics: "Datos principales",
        tradeRiskDetails: "Posición y riesgo",
        tradeReviewDetails: "Notas y análisis",
        tradeMediaDetails: "Gráficos e imágenes",
        tradeMarket: "Mercado",
        tradeSelect: "Seleccionar mercado",
        tradeSymbol: "Par / Símbolo",
        tradeSide: "Dirección",
        tradeLong: "Long / Compra",
        tradeShort: "Short / Venta",
        orderMarket: "Mercado",
        orderLimit: "Límite",
        orderStop: "Stop",
        tradeOpenedAt: "Fecha de apertura",
        tradeClosedAt: "Fecha de cierre",
        tradeOrderType: "Tipo de orden",
        tradeTimeframe: "Temporalidad",
        tradeEntryPrice: "Precio de entrada",
        tradeExitPrice: "Precio de salida",
        tradeOutcome: "Resultado de la operación",
        outcomeOpen: "Abierta",
        outcomeWin: "Ganancia",
        outcomeLoss: "Pérdida",
        outcomeBreakeven: "Sin pérdidas ni ganancias",
        outcomePartial: "Cierre parcial",
        tradeExitReason: "Motivo de salida",
        exitReasonSelect: "Seleccionar",
        exitReasonTakeProfit: "Se alcanzó el take profit",
        exitReasonStopLoss: "Se alcanzó el stop loss",
        exitReasonBreakeven: "Cierre en el punto de equilibrio",
        exitReasonManual: "Cierre manual",
        exitReasonLiquidation: "Liquidación",
        exitReasonPartial: "Salida parcial",
        tradeQuantity: "Cantidad / Contratos",
        tradeLeverage: "Apalancamiento",
        tradeStopLoss: "Stop Loss",
        tradeTakeProfit: "Take Profit",
        tradeBreakEvenPrice: "Stop movido al punto de equilibrio",
        tradeBreakEvenMoved: "Moví el stop al punto de equilibrio durante la operación",
        tradeRiskPercent: "Riesgo previsto (%)",
        tradeFees: "Comisiones / Tarifas",
        tradeFunding: "Financiación / Swap",
        tradeStrategy: "Estrategia y Reglas (5W1H)",
        tradeSetupType: "Configuración",
        tradeSession: "Sesión",
        tradeMoodBefore: "Estado antes",
        tradeMoodAfter: "Estado después",
        tradeCurrency: "Moneda",
        tradeNotes: "Notas y análisis de la operación",
        tradeEntryReason: "Por qué entré en esta operación",
        tradeConfluences: "Confirmaciones de entrada / confluencias",
        tradeMarketContext: "Condiciones del mercado",
        tradeExitNotes: "Análisis de salida",
        tradeAttachments: "Capturas de gráficos",
        tradeAttachmentsHint: "Hasta 4 imágenes PNG, JPEG o WebP; 2 MB cada una.",
        tradeFollowedPlan: "Seguí estrictamente mi plan de trading",
        btnSaveTrade: "Guardar Operación",
        btnCancel: "Cancelar",
        archiveEyebrow: "ARCHIVO PERSONAL",
        archiveHeading: "Historial de Operaciones",
        searchPlaceholder: "Buscar símbolo / estrategia",
        filterAllMarkets: "Todos los mercados",
        btnExportSelectedCsv: "Exportar selección CSV",
        btnExportSelectedJson: "Exportar selección JSON",
        emptyTrades: "Aún no has registrado ninguna operación.",
        footerTagline: "Diario personal de trading",
        footerPrivacy: "Privacidad y términos"
    },
    de: {
        plansAndSupport: "Tarife & Support",
        authEyebrow: "DEIN PRIVATER TRADING-BEREICH",
        authMainTitle: "Deine Trades,<br><em>vollständig privat.</em>",
        authDescription: "Jeder Datensatz wird verschlüsselt in deinem Tresor aufbewahrt. Wähle deine Märkte und starte noch heute.",
        authVaultNotice: "Deine Daten werden durch eine isolierte AES-256-GCM-Verschlüsselung geschützt.",
        tabLogin: "Anmelden",
        tabRegister: "Konto erstellen",
        registerPrompt: "Noch kein Konto?",
        loginPrompt: "Du hast bereits ein Konto?",
        loginTitle: "Willkommen zurück",
        loginSubtitle: "Sicher in dein persönliches Trading-Tagebuch einloggen.",
        labelEmail: "E-Mail",
        labelPassword: "Passwort",
        labelPasswordHint: "(Mindestens 12 Zeichen)",
        linkForgot: "Passwort vergessen?",
        btnLogin: "Anmelden",
        registerTitle: "Konto erstellen",
        registerSubtitle: "Richte dein Tagebuch in 1 Minute für deinen Trading-Stil ein.",
        registerExtrasSummary: "Dein Profil und deine Trading-Präferenzen",
        labelFullName: "Vollständiger Name",
        labelPhone: "Telefon",
        legendMarkets: "Aktive Märkte (Schnellauswahl)",
        labelIntensity: "Trading-Häufigkeit",
        intensityOccasional: "Gelegentlich",
        intensityWeekly: "Mehrmals pro Woche",
        intensityDaily: "Mehrmals täglich",
        intensityActive: "Sehr aktiv (Scalping)",
        labelCurrency: "Berichtswährung",
        labelSymbols: "Beobachtete Paare / Symbole",
        labelSymbolsHint: "(Mit Komma trennen)",
        consentText: "Ich stimme der Datenschutzerklärung und der AES-256-GCM-Verschlüsselung zu. ",
        termsAcceptanceText: 'Ich akzeptiere die <a href="legal.html#terms" target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a>.',
        privacyAcknowledgementText: 'Ich habe den <a href="legal.html#privacy" target="_blank" rel="noopener noreferrer">Datenschutzhinweis</a> gelesen.',
        btnRegister: "Sicheres Konto erstellen",
        forgotTitle: "Passwort vergessen",
        forgotSubtitle: "Gib deine registrierte E-Mail-Adresse ein, um dein Passwort sicher zurückzusetzen.",
        btnSendResetCode: "Reset-Link per E-Mail senden",
        resetNewPwdTitle: "Neues Passwort festlegen",
        labelResetToken: "Reset-Code aus der E-Mail",
        labelNewPassword: "Neues Passwort",
        btnApplyNewPassword: "Passwort aktualisieren & Anmelden",
        dashEyebrow: "PRIVATER BEREICH",
        dashGreeting: "Willkommen",
        dashSubtitle: "Dein Trading-Tagebuch ist verschlüsselt und nur für dich zugänglich.",
        btnExportCsv: "Alles als CSV exportieren",
        btnExportJson: "JSON-Sicherung",
        btnLogout: "Abmelden ↗",
        vaultTitle: "Verschlüsselter persönlicher Tresor",
        vaultDesc: "Dein Profil, deine Trades und Charts werden im Ruhezustand mit AES-256-GCM verschlüsselt; dein Passwort wird als scrypt-Hash gespeichert. Der Anwendungsserver besitzt den Schlüssel, daher ist dies keine Ende-zu-Ende-Verschlüsselung. Exporte sind unverschlüsselt.",
        journalEyebrow: "NEUER EINTRAG",
        journalHeading: "In das Tagebuch eintragen",
        journalStep: "01 / EINTRAG",
        tradeBasics: "Trade-Grunddaten",
        tradeRiskDetails: "Position und Risiko",
        tradeReviewDetails: "Notizen und Analyse",
        tradeMediaDetails: "Charts und Screenshots",
        tradeMarket: "Markt",
        tradeSelect: "Markt auswählen",
        tradeSymbol: "Paar / Symbol",
        tradeSide: "Richtung",
        tradeLong: "Long / Kaufen",
        tradeShort: "Short / Verkaufen",
        orderMarket: "Market",
        orderLimit: "Limit",
        orderStop: "Stop",
        tradeOpenedAt: "Eröffnungsdatum",
        tradeClosedAt: "Schlussdatum",
        tradeOrderType: "Ordertyp",
        tradeTimeframe: "Zeiteinheit",
        tradeEntryPrice: "Einstiegspreis",
        tradeExitPrice: "Ausstiegspreis",
        tradeOutcome: "Trade-Ergebnis",
        outcomeOpen: "Offen",
        outcomeWin: "Gewinn",
        outcomeLoss: "Verlust",
        outcomeBreakeven: "Break-even",
        outcomePartial: "Teilweise geschlossen",
        tradeExitReason: "Ausstiegsgrund",
        exitReasonSelect: "Auswählen",
        exitReasonTakeProfit: "Take-Profit erreicht",
        exitReasonStopLoss: "Stop-Loss erreicht",
        exitReasonBreakeven: "Zum Break-even geschlossen",
        exitReasonManual: "Manuell geschlossen",
        exitReasonLiquidation: "Liquidiert",
        exitReasonPartial: "Teilweiser Ausstieg",
        tradeQuantity: "Menge / Kontrakte",
        tradeLeverage: "Hebel",
        tradeStopLoss: "Stop Loss",
        tradeTakeProfit: "Take Profit",
        tradeBreakEvenPrice: "Stop auf Break-even verschoben",
        tradeBreakEvenMoved: "Stop während des Trades auf Break-even verschoben",
        tradeRiskPercent: "Geplantes Risiko (%)",
        tradeFees: "Gebühren / Provision",
        tradeFunding: "Finanzierung / Swap",
        tradeStrategy: "Strategie & Regeln (5W1H)",
        tradeSetupType: "Setup",
        tradeSession: "Handelszeit",
        tradeMoodBefore: "Gefühl vorher",
        tradeMoodAfter: "Gefühl nachher",
        tradeCurrency: "Berichtswährung",
        tradeNotes: "Notizen & Analyse",
        tradeEntryReason: "Warum ich in diesen Trade eingestiegen bin",
        tradeConfluences: "Einstiegsbestätigungen / Confluences",
        tradeMarketContext: "Marktbedingungen",
        tradeExitNotes: "Ausstiegsanalyse",
        tradeAttachments: "Chart-Screenshots",
        tradeAttachmentsHint: "Bis zu 4 PNG-, JPEG- oder WebP-Bilder; je 2 MB.",
        tradeFollowedPlan: "Ich habe mich strikt an meinen Trading-Plan gehalten",
        btnSaveTrade: "Trade speichern",
        btnCancel: "Abbrechen",
        archiveEyebrow: "PERSÖNLICHES ARCHIV",
        archiveHeading: "Trade-Historie",
        searchPlaceholder: "Symbol / Strategie suchen",
        filterAllMarkets: "Alle Märkte",
        btnExportSelectedCsv: "Auswahl als CSV exportieren",
        btnExportSelectedJson: "Auswahl als JSON exportieren",
        emptyTrades: "Bisher wurden keine Trades erfasst.",
        footerTagline: "Persönliches Trading-Tagebuch",
        footerPrivacy: "Datenschutz & Nutzungsbedingungen"
    }
};

// Universal Language Controller
function applyAccountLanguage(lang) {
    const dict = accountTranslations[lang] || accountTranslations.tr;
    document.documentElement.lang = lang;
    localStorage.setItem("ledgerly-language", lang);
    document.cookie = `ledgerly-language=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;

    if (langSelect && langSelect.value !== lang) {
        langSelect.value = lang;
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (dict[key]) {
            if (dict[key].includes("<br>") || dict[key].includes("<em>") || dict[key].includes("<span>") || dict[key].includes("<a ")) {
                el.innerHTML = dict[key];
            } else {
                el.textContent = dict[key];
            }
        }
    });

    if (profile) renderTrades();
}

// Theme Controller
function initAccountTheme() {
    const savedTheme = localStorage.getItem("ledgerly-theme") || "light";
    document.documentElement.dataset.theme = savedTheme;
    if (themeToggle) {
        themeToggle.addEventListener("click", () => {
            const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
            document.documentElement.dataset.theme = nextTheme;
            localStorage.setItem("ledgerly-theme", nextTheme);
            document.cookie = `ledgerly-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`;
        });
    }
}

// Ambient Cursor Glow Spotlight
function initCursorGlow() {
    let ticking = false;
    window.addEventListener("pointermove", (e) => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                document.documentElement.style.setProperty("--mouse-x", `${e.clientX}px`);
                document.documentElement.style.setProperty("--mouse-y", `${e.clientY}px`);
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });
}

// Password Visibility Toggles
function initPasswordToggles() {
    document.querySelectorAll(".pwd-visibility-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-target");
            const input = document.getElementById(targetId);
            if (!input) return;
            const isPassword = input.type === "password";
            input.type = isPassword ? "text" : "password";
            btn.textContent = isPassword ? "🙈" : "👁️";
        });
    });
}


function showAuthTab(tab) {
    const isLogin = tab === "login";
    const isRegister = tab === "register";

    loginPanel.hidden = !isLogin;
    registerPanel.hidden = !isRegister;
    forgotPanel.hidden = tab !== "forgot";
}

function showError(id, message) {
    const target = document.querySelector(id);
    if (!target) return;
    target.textContent = message;
    target.hidden = !message;
}

function showMessage(id, message) {
    const target = document.querySelector(id);
    if (!target) return;
    target.textContent = message;
    target.hidden = !message;
}

function showUserDashboard(user) {
    profile = user;
    authView.hidden = true;
    dashboardView.hidden = false;
    document.querySelector("#user-name").textContent = user.name;
    const currencySelect = tradeForm.elements.currency;
    if (user.preferences?.currency && [...currencySelect.options].some((option) => option.value === user.preferences.currency)) {
        currencySelect.value = user.preferences.currency;
    }
}

function calculatePnl(trade) {
    if (trade.exitPrice === null || trade.exitPrice === undefined || trade.exitPrice === "") return null;
    const direction = trade.side === "short" ? -1 : 1;
    const gross = (Number(trade.exitPrice) - Number(trade.entryPrice)) * Number(trade.quantity) * direction;
    return gross - (Number(trade.fees) || 0) - (Number(trade.funding) || 0);
}

function formatNumber(value, currency) {
    if (value === null || value === undefined || value === "") return "—";
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    return new Intl.NumberFormat(curLang, { maximumFractionDigits: 6 }).format(Number(value)) + (currency ? ` ${currency}` : "");
}

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const options = value.includes("T") ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" };
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(curLang, options).format(date);
}

function addMetric(container, label, value) {
    const metric = document.createElement("div");
    metric.className = "trade-metric";
    const title = document.createElement("small");
    title.textContent = label;
    const content = document.createElement("strong");
    content.textContent = value;
    metric.append(title, content);
    container.append(metric);
}

function renderTrades() {
    const query = document.querySelector("#trade-search").value.trim().toLowerCase();
    const market = document.querySelector("#market-filter").value;
    const filtered = trades.filter((trade) => (!market || trade.market === market) && (!query || `${trade.symbol} ${trade.strategy} ${trade.setupType} ${trade.entryReason} ${trade.notes}`.toLowerCase().includes(query)));
    tradeList.replaceChildren();
    tradeEmpty.hidden = filtered.length !== 0;

    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const dict = accountTranslations[curLang] || accountTranslations.tr;

    filtered.forEach((trade) => {
        const card = document.createElement("article");
        card.className = "trade-card";
        const header = document.createElement("div");
        header.className = "trade-card-head";
        const titleGroup = document.createElement("div");

        const symbol = document.createElement("h3");
        symbol.className = "trade-symbol";
        symbol.textContent = trade.symbol;
        const meta = document.createElement("p");
        meta.className = "trade-meta";
        meta.textContent = `${marketNames[trade.market] || trade.market} · ${trade.side === "short" ? "Short" : "Long"} · ${trade.timeframe || "Zaman dilimi yok"} · ${formatDate(trade.openedAt)}`;
        titleGroup.append(symbol, meta);
        const pnl = calculatePnl(trade);
        const pnlLabel = document.createElement("strong");
        pnlLabel.className = `trade-pnl${pnl === null ? "" : pnl >= 0 ? " positive" : " negative"}`;
        pnlLabel.textContent = pnl === null ? (curLang === "en" ? "Open Position" : "Açık İşlem") : new Intl.NumberFormat(curLang, { style: "currency", currency: trade.currency || "TRY" }).format(pnl);
        header.append(titleGroup, pnlLabel);

        const grid = document.createElement("div");
        grid.className = "trade-card-grid";
        addMetric(grid, curLang === "en" ? "Entry" : "Giriş", formatNumber(trade.entryPrice));
        addMetric(grid, curLang === "en" ? "Exit" : "Çıkış", formatNumber(trade.exitPrice));
        addMetric(grid, curLang === "en" ? "Qty" : "Miktar", formatNumber(trade.quantity));
        addMetric(grid, curLang === "en" ? "SL / TP" : "Stop / Hedef", `${formatNumber(trade.stopLoss)} / ${formatNumber(trade.takeProfit)}`);
        addMetric(grid, curLang === "en" ? "Strategy" : "Strateji", trade.strategy || "—");
        addMetric(grid, dict.tradeOutcome, dict[`outcome${trade.outcome?.[0]?.toUpperCase()}${trade.outcome?.slice(1)}`] || dict.outcomeOpen);
        addMetric(grid, dict.tradeExitReason, dict[{ take_profit: "exitReasonTakeProfit", stop_loss: "exitReasonStopLoss", breakeven: "exitReasonBreakeven", manual: "exitReasonManual", liquidation: "exitReasonLiquidation", partial: "exitReasonPartial" }[trade.exitReason]] || "—");
        addMetric(grid, curLang === "en" ? "Break-even stop" : "Başabaş stopu", trade.breakEvenMoved ? formatNumber(trade.breakEvenAt) : "—");
        addMetric(grid, curLang === "en" ? "Risk" : "Risk", trade.riskPercent === null ? "—" : `%${formatNumber(trade.riskPercent)}`);
        addMetric(grid, curLang === "en" ? "Session" : "Seans", trade.session || "—");
        addMetric(grid, curLang === "en" ? "Fees" : "Komisyon", formatNumber(trade.fees, trade.currency));
        addMetric(grid, curLang === "en" ? "Funding" : "Fonlama", formatNumber(trade.funding, trade.currency));
        addMetric(grid, curLang === "en" ? "Plan Met" : "Plana Uyum", trade.followedPlan ? (curLang === "en" ? "Yes" : "Evet") : (curLang === "en" ? "No" : "Hayır"));

        const actions = document.createElement("div");
        actions.className = "trade-card-actions";
        const select = document.createElement("input");
        select.type = "checkbox";
        select.checked = selectedTradeIds.has(trade.id);
        select.setAttribute("aria-label", `${trade.symbol} export selection`);
        select.addEventListener("change", () => {
            if (select.checked) selectedTradeIds.add(trade.id);
            else selectedTradeIds.delete(trade.id);
        });
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = curLang === "en" ? "Edit" : "Düzenle";
        edit.addEventListener("click", () => beginEdit(trade));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = curLang === "en" ? "Delete" : "Sil";
        remove.addEventListener("click", () => removeTrade(trade.id));
        actions.append(select, edit, remove);
        card.append(header, grid, actions);
        for (const [label, value] of [
            [dict.tradeSetupType, trade.setupType],
            [dict.tradeEntryReason, trade.entryReason],
            [dict.tradeConfluences, trade.confluences],
            [dict.tradeMarketContext, trade.marketContext],
            [dict.tradeExitNotes, trade.exitNotes],
            [dict.tradeNotes, trade.notes]
        ]) {
            if (!value) continue;
            const notes = document.createElement("p");
            notes.className = "trade-notes";
            const heading = document.createElement("strong");
            heading.textContent = `${label}: `;
            const content = document.createElement("span");
            content.textContent = value;
            notes.append(heading, content);
            card.append(notes);
        }
        if (trade.attachments?.length) {
            const gallery = document.createElement("div");
            gallery.className = "trade-attachments";
            for (const attachment of trade.attachments) {
                const link = document.createElement("a");
                link.href = attachment.url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                const image = document.createElement("img");
                image.src = attachment.url;
                image.alt = attachment.name;
                image.loading = "lazy";
                link.append(image);
                gallery.append(link);
            }
            card.append(gallery);
        }
        tradeList.append(card);
    });
}

async function loadTrades() {
    const result = await apiRequest("/api/trades");
    trades = result.trades || [];
    renderTrades();
}

function beginEdit(trade) {
    currentEditId = trade.id;
    document.querySelectorAll(".trade-form-details").forEach((section) => { section.open = true; });
    Object.entries(trade).forEach(([key, value]) => {
        const field = tradeForm.elements.namedItem(key);
        if (!field || key === "attachments") return;
        if (field.type === "checkbox") field.checked = Boolean(value);
        else field.value = value ?? "";
    });
    editingAttachments = trade.attachments || [];
    renderAttachmentPreview();
    document.querySelector("#cancel-edit").hidden = false;
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    document.querySelector("#journal-heading").textContent = curLang === "en" ? "Edit Trade Record" : "Trade kaydını düzenle";
    tradeForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetTradeForm() {
    tradeForm.reset();
    document.querySelectorAll(".trade-form-details").forEach((section) => { section.open = false; });
    editingAttachments = [];
    renderAttachmentPreview();
    tradeForm.elements.tradeId.value = "";
    currentEditId = "";
    tradeForm.elements.fees.value = "0";
    tradeForm.elements.funding.value = "0";
    document.querySelector("#cancel-edit").hidden = true;
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    document.querySelector("#journal-heading").textContent = curLang === "en" ? "Log New Trade" : "Trade günlüğüne ekle";
}

function renderAttachmentPreview() {
    const preview = document.querySelector("#trade-attachment-preview");
    preview.replaceChildren();
    for (const attachment of editingAttachments) {
        const image = document.createElement("img");
        image.src = attachment.url;
        image.alt = attachment.name;
        image.loading = "lazy";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = localStorage.getItem("ledgerly-language") === "en" ? "Remove" : "Kaldır";
        remove.setAttribute("aria-label", `${attachment.name} — ${remove.textContent}`);
        remove.addEventListener("click", () => {
            editingAttachments = editingAttachments.filter((item) => item.id !== attachment.id);
            renderAttachmentPreview();
        });
        preview.append(image, remove);
    }
    const selectedFiles = document.querySelector("#trade-attachments").files;
    if (selectedFiles.length) {
        const names = document.createElement("p");
        names.textContent = [...selectedFiles].map((file) => file.name).join(", ");
        preview.append(names);
    }
}

function readAttachment(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("error", () => reject(new Error("Ekran görüntüsü okunamadı.")), { once: true });
        reader.addEventListener("load", () => {
            if (typeof reader.result !== "string") {
                reject(new Error("Ekran görüntüsü okunamadı."));
                return;
            }
            resolve({ name: file.name, mimeType: file.type, data: reader.result.slice(reader.result.indexOf(",") + 1) });
        }, { once: true });
        reader.readAsDataURL(file);
    });
}

async function removeTrade(id) {
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const confirmPrompt = curLang === "en" ? "Are you sure you want to delete this trade record?" : "Bu trade kaydını silmek istiyor musun?";
    if (!window.confirm(confirmPrompt)) return;
    try {
        await apiRequest(`/api/trades/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
        selectedTradeIds.delete(id);
        await loadTrades();
    } catch (error) {
        tradeMessage.textContent = error.message;
        tradeMessage.classList.add("is-error");
    }
}

function exportTrades(format, selectedOnly = false) {
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const records = selectedOnly ? trades.filter((trade) => selectedTradeIds.has(trade.id)) : trades;
    if (!records.length) {
        tradeMessage.textContent = selectedOnly
            ? (curLang === "en" ? "Select trades to export first." : "Önce dışa aktarmak için trade seç.")
            : (curLang === "en" ? "No trades to export." : "Dışa aktarılacak trade yok.");
        tradeMessage.classList.add("is-error");
        return;
    }
    const fields = ["id", "market", "symbol", "side", "openedAt", "closedAt", "orderType", "timeframe", "entryPrice", "exitPrice", "quantity", "leverage", "stopLoss", "takeProfit", "breakEvenAt", "breakEvenMoved", "outcome", "exitReason", "riskPercent", "fees", "funding", "strategy", "setupType", "entryReason", "confluences", "marketContext", "exitNotes", "session", "moodBefore", "moodAfter", "followedPlan", "currency", "notes", "attachments", "createdAt", "updatedAt"];
    const csvEscape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const content = format === "json"
        ? JSON.stringify(records, null, 2)
        : [fields.map(csvEscape).join(","), ...records.map((record) => fields.map((field) => csvEscape(record[field])).join(","))].join("\r\n");
    const blob = new Blob(["\ufeff", content], { type: format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `ledgerly-trades-${new Date().toISOString().slice(0, 10)}.${format === "json" ? "json" : "csv"}`;
    link.click();
    URL.revokeObjectURL(link.href);
}

// Event Listeners
document.querySelector("#goto-register-btn").addEventListener("click", () => showAuthTab("register"));
document.querySelector("#goto-login-from-register").addEventListener("click", () => showAuthTab("login"));
document.querySelector("#goto-login-from-forgot").addEventListener("click", () => showAuthTab("login"));
document.querySelector("#goto-forgot-btn")?.addEventListener("click", () => showAuthTab("forgot"));

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#login-error", "");
    try {
        const result = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(loginForm))) });
        csrfToken = result.csrfToken;
        showUserDashboard(result.profile);
        await loadTrades();
    } catch (error) {
        showError("#login-error", error.message);
    }
});

registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#register-error", "");
    const formData = new FormData(registerForm);
    const data = Object.fromEntries(formData);
    data.markets = formData.getAll("markets");
    data.symbols = String(data.symbols || "").split(",").map((item) => item.trim()).filter(Boolean);
    data.termsAccepted = formData.has("termsAccepted");
    data.termsVersion = registerForm.elements.termsAccepted.dataset.legalVersion;
    data.privacyNoticeRead = formData.has("privacyAccepted");
    data.privacyVersion = registerForm.elements.privacyAccepted.dataset.legalVersion;
    data.privacyAccepted = data.privacyNoticeRead;
    if (!data.markets.length) {
        showError("#register-error", "Hesap tercihlerin için en az bir işlem piyasası seç.");
        return;
    }
    try {
        const result = await apiRequest("/api/auth/register", { method: "POST", body: JSON.stringify(data) });
        csrfToken = result.csrfToken;
        showUserDashboard(result.profile);
        await loadTrades();
    } catch (error) {
        showError("#register-error", error.message);
    }
});

// Forgot Password Request
forgotRequestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#forgot-error", "");
    showMessage("#forgot-message", "");
    const email = document.querySelector("#forgot-email").value.trim();
    try {
        const result = await apiRequest("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
        showMessage("#forgot-message", result.message || "E-posta adresin kayıtlıysa sıfırlama bağlantısı gönderilir.");
    } catch (error) {
        showError("#forgot-error", error.message);
    }
});

// Forgot Password Reset
forgotResetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#reset-error", "");
    showMessage("#reset-success-message", "");
    const token = document.querySelector("#reset-token").value.trim();
    const password = document.querySelector("#reset-new-password").value;
    try {
        const result = await apiRequest("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
        showMessage("#reset-success-message", result.message || "Şifreniz güncellendi. Giriş ekranına yönlendiriliyorsunuz...");
        setTimeout(() => {
            showAuthTab("login");
            const emailInput = document.querySelector("#login-email");
            const forgotEmail = document.querySelector("#forgot-email").value;
            if (forgotEmail) emailInput.value = forgotEmail;
        }, 1500);
    } catch (error) {
        showError("#reset-error", error.message);
    }
});

tradeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    tradeMessage.textContent = "";
    tradeMessage.classList.remove("is-error");
    const data = Object.fromEntries(new FormData(tradeForm));
    data.followedPlan = tradeForm.elements.followedPlan.checked;
    try {
        data.attachments = await Promise.all([...document.querySelector("#trade-attachments").files].map(readAttachment));
        data.keepAttachments = editingAttachments.map((attachment) => attachment.id);
        await apiRequest(currentEditId ? `/api/trades/${encodeURIComponent(currentEditId)}` : "/api/trades", { method: currentEditId ? "PUT" : "POST", body: JSON.stringify(data) });
        resetTradeForm();
        tradeMessage.textContent = "Trade kaydedildi.";
        await loadTrades();
    } catch (error) {
        tradeMessage.textContent = error.message;
        tradeMessage.classList.add("is-error");
    }
});

document.querySelector("#trade-attachments").addEventListener("change", (event) => {
    const files = [...event.currentTarget.files];
    const totalBytes = files.reduce((total, file) => total + file.size, 0);
    if (
        files.length + editingAttachments.length > 4
        || files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024)
        || totalBytes > 5 * 1024 * 1024
    ) {
        event.currentTarget.value = "";
        showError("#trade-message", "En fazla 4 adet PNG, JPEG veya WebP görsel seçebilirsin. Her görsel en fazla 2 MB, toplam görsel boyutu en fazla 5 MB olmalı.");
    } else {
        tradeMessage.textContent = "";
        tradeMessage.classList.remove("is-error");
    }
    renderAttachmentPreview();
});

document.querySelector("#cancel-edit").addEventListener("click", resetTradeForm);
document.querySelector("#trade-search").addEventListener("input", renderTrades);
document.querySelector("#market-filter").addEventListener("change", renderTrades);
document.querySelector("#export-all-csv").addEventListener("click", () => exportTrades("csv"));
document.querySelector("#export-all-json").addEventListener("click", () => exportTrades("json"));
document.querySelector("#export-selected-csv").addEventListener("click", () => exportTrades("csv", true));
document.querySelector("#export-selected-json").addEventListener("click", () => exportTrades("json", true));

document.querySelector("#logout-button").addEventListener("click", async () => {
    try { await apiRequest("/api/auth/logout", { method: "POST", body: "{}" }); } catch { /* Session cleared server-side */ }
    csrfToken = "";
    profile = null;
    trades = [];
    selectedTradeIds.clear();
    dashboardView.hidden = true;
    authView.hidden = false;
    loginForm.reset();
    showAuthTab("login");
});

// Initialization
document.addEventListener("DOMContentLoaded", () => {
    initAccountTheme();
    initCursorGlow();
    initPasswordToggles();

    const savedLanguage = localStorage.getItem("ledgerly-language") || "tr";
    if (langSelect) {
        langSelect.value = savedLanguage;
        langSelect.addEventListener("change", (e) => applyAccountLanguage(e.target.value));
    }
    applyAccountLanguage(savedLanguage);

    const resetToken = new URLSearchParams(location.hash.slice(1)).get("reset");
    if (resetToken) {
        document.querySelector("#reset-token").value = resetToken;
        resetCodeSection.hidden = false;
        showAuthTab("forgot");
        history.replaceState(null, "", `${location.pathname}${location.search}`);
        return;
    }

    apiRequest("/api/auth/me").then(async (result) => {
        csrfToken = result.csrfToken;
        showUserDashboard(result.profile);
        await loadTrades();
    }).catch(() => {});
});
