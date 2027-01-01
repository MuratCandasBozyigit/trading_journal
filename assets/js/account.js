import {checklist} from './checklist.js?v=1';
import { review } from "./review.js?v=journal3";
import { calculatePnl, calculateTradeMetrics, classifyTradeOutcome, isClosedTrade, sumClosedTradePnlByCurrency } from "./trade-calculations.js";
import { createStoredZip } from "./trade-export.js";

const authView = document.querySelector("#auth-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginPanel = document.querySelector("#login-panel");
const loginVerificationPanel = document.querySelector("#login-verification-panel");
const registerPanel = document.querySelector("#register-panel");
const forgotPanel = document.querySelector("#forgot-panel");
const loginForm = document.querySelector("#login-form");
const loginVerificationForm = document.querySelector("#login-verification-form");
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
const tradeDialog = document.querySelector("#trade-dialog");
const profileForm = document.querySelector("#profile-form");

let csrfToken = "";
let pendingLoginChallenge = "";
let profile = null;
let tradeChecks;
function mountChecks(saved){
    const host=document.querySelector('#strategy-checks');
    host.replaceChildren();
    const field=tradeForm.elements.strategy;
    tradeChecks=checklist(host,field,profile.id,currentAccountLanguage()==='en',saved,trades.map(t=>t.strategy));
    document.querySelector('#strategy-custom').setAttribute('list',field.getAttribute('list'));
}
let trades = [];
let selectedTradeIds = new Set();
let currentEditId = "";
let editingAttachments = [];
let tradeSaveInProgress = false;

const accountErrorMessages = {
    tr: {
        unavailable: "Hesap servisine ulaşılamıyor.",
        timedOut: "İstek zaman aşımına uğradı. Sunucunun çalıştığını kontrol edip tekrar dene.",
        invalidResponse: "Sunucudan beklenmeyen bir yanıt geldi. Sayfayı yenileyip tekrar dene; sorun sürerse biraz sonra yeniden dene.",
        wrongCredentials: "E-posta veya şifre doğru değil. Bilgilerini kontrol et ya da “Şifremi unuttum?” bağlantısıyla güvenli sıfırlama iste.",
        duplicateEmail: "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene veya şifreni unuttuysan güvenli sıfırlama bağlantısı iste.",
        invalidRegistration: "Hesap oluşturmak için tüm zorunlu alanları doldur, en az bir piyasa seç, en az 12 karakterli şifre belirle ve koşul/gizlilik onaylarını işaretle.",
        invalidReset: "Sıfırlama bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı iste; yeni şifren en az 12 karakter olmalı.",
        tooManyAttempts: "Çok fazla deneme yapıldı. Güvenliğin için bir süre bekleyip tekrar dene.",
        origin: "Güvenli bağlantı doğrulanamadı.",
        serverError: "Hesap işlemi şu anda tamamlanamadı.",
        requestRejected: "İstek tamamlanamadı. Form bilgilerini kontrol edip tekrar dene.",
        invalidVerification: "Kod geçersiz veya süresi dolmuş. Giriş ekranından yeni bir kod iste."
    },
    en: {
        unavailable: "The account service cannot be reached.",
        timedOut: "The request timed out. Check that the server is running, then try again.",
        invalidResponse: "The server returned an unexpected response. Refresh the page and try again; if the issue continues, try again shortly.",
        wrongCredentials: "The email or password is incorrect. Check your details or use “Forgot password?” to request a secure reset link.",
        duplicateEmail: "An account already uses this email. Sign in, or request a secure password-reset link if you forgot your password.",
        invalidRegistration: "To create an account, complete all required fields, select at least one market, use a password of 12 or more characters, and accept the terms and privacy notice.",
        invalidReset: "The reset link is invalid or expired. Request a new link; your new password must be at least 12 characters.",
        tooManyAttempts: "There have been too many attempts. For your security, wait a while and try again.",
        origin: "The secure connection could not be verified.",
        serverError: "The account request could not be completed right now.",
        requestRejected: "The request could not be completed. Check the form and try again.",
        invalidVerification: "That code is invalid or expired. Return to sign-in and request a new one."
    },
    fr: {
        unavailable: "Le service de compte est inaccessible.",
        timedOut: "La demande a expiré. Vérifiez que le serveur fonctionne, puis réessayez.",
        invalidResponse: "Le serveur a renvoyé une réponse inattendue. Actualisez la page et réessayez ; si le problème persiste, réessayez plus tard.",
        wrongCredentials: "L'adresse e-mail ou le mot de passe est incorrect. Vérifiez vos informations ou utilisez « Mot de passe oublié ? » pour recevoir un lien sécurisé.",
        duplicateEmail: "Un compte utilise déjà cette adresse e-mail. Connectez-vous ou demandez un lien sécurisé si vous avez oublié votre mot de passe.",
        invalidRegistration: "Pour créer un compte, remplissez tous les champs obligatoires, choisissez au moins un marché, utilisez un mot de passe d'au moins 12 caractères et acceptez les conditions et l'avis de confidentialité.",
        invalidReset: "Le lien de réinitialisation est invalide ou expiré. Demandez-en un nouveau ; le mot de passe doit comporter au moins 12 caractères.",
        tooManyAttempts: "Il y a eu trop de tentatives. Pour votre sécurité, attendez un peu avant de réessayer.",
        origin: "La connexion sécurisée n'a pas pu être vérifiée.",
        serverError: "La demande n'a pas pu aboutir.",
        requestRejected: "La demande n'a pas pu aboutir. Vérifiez le formulaire et réessayez.",
        invalidVerification: "Ce code est invalide ou expiré. Revenez à la connexion et demandez-en un nouveau."
    },
    es: {
        unavailable: "No se puede acceder al servicio de cuenta.",
        timedOut: "La solicitud ha agotado el tiempo de espera. Comprueba que el servidor esté activo e inténtalo de nuevo.",
        invalidResponse: "El servidor ha enviado una respuesta inesperada. Actualiza la página e inténtalo de nuevo; si continúa el problema, vuelve a intentarlo más tarde.",
        wrongCredentials: "El correo o la contraseña no son correctos. Comprueba los datos o usa «¿Olvidaste tu contraseña?» para solicitar un enlace seguro.",
        duplicateEmail: "Ya existe una cuenta con este correo. Inicia sesión o solicita un enlace seguro si olvidaste la contraseña.",
        invalidRegistration: "Para crear una cuenta, completa los campos obligatorios, selecciona al menos un mercado, usa una contraseña de 12 caracteres o más y acepta las condiciones y el aviso de privacidad.",
        invalidReset: "El enlace para restablecer la contraseña no es válido o ha caducado. Solicita otro; la nueva contraseña debe tener al menos 12 caracteres.",
        tooManyAttempts: "Se han realizado demasiados intentos. Por seguridad, espera un poco antes de volver a intentarlo.",
        origin: "No se pudo verificar la conexión segura.",
        serverError: "No se pudo completar la solicitud.",
        requestRejected: "No se pudo completar la solicitud. Revisa el formulario e inténtalo de nuevo.",
        invalidVerification: "El código no es válido o ha caducado. Vuelve al inicio de sesión y solicita uno nuevo."
    },
    de: {
        unavailable: "Der Kontodienst ist nicht erreichbar.",
        timedOut: "Die Anfrage hat zu lange gedauert. Prüfe, ob der Server läuft, und versuche es erneut.",
        invalidResponse: "Der Server hat eine unerwartete Antwort gesendet. Aktualisiere die Seite und versuche es erneut; falls das Problem bleibt, probiere es später noch einmal.",
        wrongCredentials: "E-Mail-Adresse oder Passwort ist falsch. Prüfe deine Angaben oder nutze „Passwort vergessen?“, um einen sicheren Link anzufordern.",
        duplicateEmail: "Für diese E-Mail-Adresse gibt es bereits ein Konto. Melde dich an oder fordere einen sicheren Link an, falls du dein Passwort vergessen hast.",
        invalidRegistration: "Fülle zum Erstellen eines Kontos alle Pflichtfelder aus, wähle mindestens einen Markt, nutze ein Passwort mit mindestens 12 Zeichen und akzeptiere die Bedingungen und Datenschutzhinweise.",
        invalidReset: "Der Link zum Zurücksetzen ist ungültig oder abgelaufen. Fordere einen neuen an; das neue Passwort muss mindestens 12 Zeichen lang sein.",
        tooManyAttempts: "Es gab zu viele Versuche. Warte zu deiner Sicherheit kurz und versuche es erneut.",
        origin: "Die sichere Verbindung konnte nicht bestätigt werden.",
        serverError: "Die Anfrage konnte gerade nicht abgeschlossen werden.",
        requestRejected: "Die Anfrage konnte nicht abgeschlossen werden. Prüfe das Formular und versuche es erneut.",
        invalidVerification: "Der Code ist ungültig oder abgelaufen. Kehre zur Anmeldung zurück und fordere einen neuen an."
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
    const auth = path.startsWith("/api/auth/") || path === "/api/health";
    const signal = auth && AbortSignal.timeout ? AbortSignal.timeout(path === "/api/health" ? 8000 : 45000) : undefined;
    let response;
    try {
        response = await fetch(requestUrl, { signal, credentials: "same-origin", ...options, headers });
    } catch (error) {
        console.error("Account API network failure", { method, path: requestUrl.pathname, name: error.name, message: error.message });
        throw new Error(["AbortError","TimeoutError"].includes(error.name) ? messages.timedOut : messages.unavailable);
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
        if (auth && response.status === 404) throw new Error(messages.unavailable);
        if (result.code === "EXPIRED") throw new Error(messages.invalidVerification);
        if (result.code === "REGISTRATION_MAIL_FAILED") throw new Error(copy("Hesabın oluşturuldu ancak kod gönderilemedi. Giriş yaparak tekrar kod iste.", "Account created, but the code could not be sent. Sign in to retry."));
        if (result.code === "MAIL_UNAVAILABLE") throw new Error(copy("E-posta gönderilemedi. Biraz sonra tekrar dene.", "Email could not be sent. Try again later."));
        if (response.status === 400 && requestUrl.pathname.endsWith("/profile") && typeof result.error === "string") {
            throw new Error(result.error);
        }
        if (response.status === 400 && requestUrl.pathname.endsWith("/verify-login")) throw new Error(messages.invalidVerification);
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
        dashboardAddTrade: "+ Yeni trade",
        dashboardOverview: "Genel bakış",
        dashboardTotalTrades: "Toplam trade",
        overviewDescription: "İşlem performansın ve son kayıtların.",
        dashboardChartNote: "Kaydedilen işlemlerin kümülatif sonucu",
        dashboardNoBalance: "Hesap bakiyesi yerine kayıtlı K/Z",
        dashboardOpenCount: "açık işlem",
        dashboardClosedCount: "kapanan işlem",
        dashboardCurrencyBreakdown: "Para birimine göre toplam",
        dashboardLifetime: "Tüm dönem",
        accountSettings: "Hesap bilgileri",
        profileEmailHelp: "E-posta adresi güvenlik nedeniyle bu ekrandan değiştirilemez.",
        profileLanguage: "Arayüz dili",
        profileMarketsRequired: "Devam etmek için en az bir piyasa seç.",
        profileSave: "Bilgileri kaydet",
        profileSaved: "Profil bilgilerin güncellendi.",
        statNet: "Net K/Z",
        statWinRate: "Kazanma oranı",
        recentTitle: "Son işlemler",
        chartTitle: "Performans",
        viewAll: "Tümünü gör ↗",
        dashboardNoClosed: "Henüz kapanan işlem yok",
        chartEmpty: "Kapattığın işlemler burada görünecek.",
        tradeSaved: "Trade kaydedildi.",
        tradeSaving: "Trade kaydediliyor…",
        tradeOptionCustom: "Diğer (kendim yazacağım)",
        tradeEdit: "Düzenle",
        tradeDelete: "Sil",
        tradeDeleteConfirm: "Bu trade kaydını silmek istiyor musun?",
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
        btnLogout: "Çıkış yap",
        vaultTitle: "Şifreli Kişisel Kasa",
        vaultDesc: "Profilin, işlemlerin ve grafiklerin AES-256-GCM ile diskte şifreli tutulur; parolan scrypt özeti olarak saklanır. Şifreleme anahtarı uygulama sunucusunda bulunduğundan bu uçtan uca şifreleme değildir. Dışa aktarımlar şifresizdir.",
        journalEyebrow: "YENİ KAYIT",
        journalHeading: "Trade Günlüğüne Ekle",
        journalStep: "01 / KAYIT",
        tradeBasics: "Temel bilgiler",
        tradeRiskDetails: "Pozisyon ve risk detayları",
        tradeMarginAmount: "Kullanılan teminat",
        tradeCalculationHint: "Forex'te lot büyüklüğünü seçerek 1 lotun kaç birim olduğunu belirle. P&L paritenin karşıt para birimindedir; diğer para birimlerine çevrilmez.",
        tradeCalcPnl: "Net K/Z",
        tradeCalcNotional: "Pozisyon büyüklüğü",
        tradeCalcMargin: "Tahmini teminat",
        tradeCalcRoe: "Teminat getirisi",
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
        outcomeWin: "Kârla kapandı",
        outcomeLoss: "Zararda kapandı",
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
        tradeForexLots: "Lot miktarı",
        tradeContractSize: "1 lot = birim (1:X)",
        tradeMicroLot: "Mikro 1.000",
        tradeMiniLot: "Mini 10.000",
        tradeStandardLot: "Standart 100.000",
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
        tradeCurrency: "K/Z Para Birimi",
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
        emptyTrades: "Henüz trade kaydetmedin.",
        footerTagline: "Kişisel trading günlüğü",
        footerPrivacy: "Gizlilik ve kullanım"
    },
    en: {
        plansAndSupport: "Plans & Support",
        dashboardAddTrade: "+ New trade",
        dashboardOverview: "Overview",
        dashboardTotalTrades: "Total trades",
        overviewDescription: "Your trading performance and recent entries.",
        dashboardChartNote: "Cumulative result from your recorded trades",
        dashboardNoBalance: "Recorded P&L, not account balance",
        dashboardOpenCount: "open trades",
        dashboardClosedCount: "closed trades",
        dashboardCurrencyBreakdown: "Totals by currency",
        dashboardLifetime: "All time",
        accountSettings: "Account details",
        profileEmailHelp: "For security, your email cannot be changed here.",
        profileLanguage: "Interface language",
        profileMarketsRequired: "Select at least one market to continue.",
        profileSave: "Save details",
        profileSaved: "Your profile details were updated.",
        statNet: "Net P&L",
        statWinRate: "Win rate",
        recentTitle: "Recent trades",
        chartTitle: "Performance",
        viewAll: "View all ↗",
        dashboardNoClosed: "No closed trades yet",
        chartEmpty: "Closed trades will appear here.",
        tradeSaved: "Trade saved.",
        tradeSaving: "Saving trade…",
        tradeOptionCustom: "Other (enter my own)",
        tradeEdit: "Edit",
        tradeDelete: "Delete",
        tradeDeleteConfirm: "Are you sure you want to delete this trade record?",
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
        btnLogout: "Sign out",
        vaultTitle: "Encrypted Private Vault",
        vaultDesc: "Your profile, trades, and charts are encrypted at rest with AES-256-GCM; your password is stored as a scrypt hash. The application server holds the encryption key, so this is not end-to-end encryption. Exports are unencrypted.",
        journalEyebrow: "NEW ENTRY",
        journalHeading: "Log New Trade",
        journalStep: "01 / LOG",
        tradeBasics: "Trade basics",
        tradeRiskDetails: "Position & risk details",
        tradeMarginAmount: "Margin used",
        tradeCalculationHint: "For Forex, choose units per lot. P&L is shown in the pair's quote currency and is not converted to other currencies.",
        tradeCalcPnl: "Net P&L",
        tradeCalcNotional: "Position size",
        tradeCalcMargin: "Estimated margin",
        tradeCalcRoe: "Margin return",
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
        outcomeWin: "Closed in profit",
        outcomeLoss: "Closed at a loss",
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
        tradeForexLots: "Lot quantity",
        tradeContractSize: "Units per lot (1:X)",
        tradeMicroLot: "Micro 1,000",
        tradeMiniLot: "Mini 10,000",
        tradeStandardLot: "Standard 100,000",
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
        tradeCurrency: "P&L Currency",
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
        emptyTrades: "No trades logged yet.",
        footerTagline: "Personal trading journal",
        footerPrivacy: "Privacy & Terms"
    },
    fr: {
        plansAndSupport: "Forfaits & Support",
        dashboardAddTrade: "+ Nouveau trade",
        dashboardOverview: "Vue d’ensemble",
        dashboardTotalTrades: "Trades au total",
        overviewDescription: "Vos performances et vos trades récents.",
        dashboardChartNote: "Résultat cumulé de vos trades enregistrés",
        dashboardNoBalance: "P&L enregistré, pas le solde du compte",
        dashboardOpenCount: "trades ouverts",
        dashboardClosedCount: "trades clôturés",
        dashboardCurrencyBreakdown: "Totaux par devise",
        dashboardLifetime: "Depuis le début",
        accountSettings: "Informations du compte",
        profileEmailHelp: "Pour votre sécurité, l’e-mail ne peut pas être modifié ici.",
        profileLanguage: "Langue de l’interface",
        profileMarketsRequired: "Sélectionnez au moins un marché pour continuer.",
        profileSave: "Enregistrer",
        profileSaved: "Vos informations ont été mises à jour.",
        statNet: "P&L net",
        statWinRate: "Taux de réussite",
        recentTitle: "Trades récents",
        chartTitle: "Performance",
        viewAll: "Tout voir ↗",
        dashboardNoClosed: "Aucun trade clôturé",
        chartEmpty: "Les trades clôturés apparaîtront ici.",
        tradeSaved: "Trade enregistré.",
        tradeSaving: "Enregistrement du trade…",
        tradeOptionCustom: "Autre (saisie libre)",
        tradeEdit: "Modifier",
        tradeDelete: "Supprimer",
        tradeDeleteConfirm: "Voulez-vous vraiment supprimer ce trade ?",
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
        btnLogout: "Déconnexion",
        vaultTitle: "Coffre personnel chiffré",
        vaultDesc: "Votre profil, vos trades et vos graphiques sont chiffrés au repos avec AES-256-GCM ; votre mot de passe est stocké sous forme de hachage scrypt. Le serveur détient la clé de chiffrement : ce n'est donc pas un chiffrement de bout en bout. Les exports ne sont pas chiffrés.",
        journalEyebrow: "NOUVELLE ENTRÉE",
        journalHeading: "Ajouter au journal",
        journalStep: "01 / ENREGISTRER",
        tradeBasics: "Informations principales",
        tradeRiskDetails: "Position et risque",
        tradeMarginAmount: "Marge utilisée",
        tradeCalculationHint: "Pour le Forex, choisissez le nombre d'unités par lot. Le P&L est affiché dans la devise de contrepartie et n'est pas converti.",
        tradeCalcPnl: "P&L net",
        tradeCalcNotional: "Taille de position",
        tradeCalcMargin: "Marge estimée",
        tradeCalcRoe: "Rendement de la marge",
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
        outcomeWin: "Clôturé en gain",
        outcomeLoss: "Clôturé en perte",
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
        tradeForexLots: "Quantité de lots",
        tradeContractSize: "Unités par lot (1:X)",
        tradeMicroLot: "Micro 1 000",
        tradeMiniLot: "Mini 10 000",
        tradeStandardLot: "Standard 100 000",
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
        tradeCurrency: "Devise du P&L",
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
        emptyTrades: "Aucun trade enregistré pour le moment.",
        footerTagline: "Journal de trading personnel",
        footerPrivacy: "Confidentialité et conditions"
    },
    es: {
        plansAndSupport: "Planes y apoyo",
        dashboardAddTrade: "+ Nuevo trade",
        dashboardOverview: "Resumen",
        dashboardTotalTrades: "Trades totales",
        overviewDescription: "Tu rendimiento y tus operaciones recientes.",
        dashboardChartNote: "Resultado acumulado de tus trades registrados",
        dashboardNoBalance: "P/G registrado, no saldo de la cuenta",
        dashboardOpenCount: "trades abiertos",
        dashboardClosedCount: "trades cerrados",
        dashboardCurrencyBreakdown: "Totales por moneda",
        dashboardLifetime: "Todo el período",
        accountSettings: "Datos de la cuenta",
        profileEmailHelp: "Por seguridad, el correo no se puede cambiar aquí.",
        profileLanguage: "Idioma de la interfaz",
        profileMarketsRequired: "Selecciona al menos un mercado para continuar.",
        profileSave: "Guardar datos",
        profileSaved: "Tus datos se actualizaron.",
        statNet: "P/G neto",
        statWinRate: "Tasa de aciertos",
        recentTitle: "Operaciones recientes",
        chartTitle: "Rendimiento",
        viewAll: "Ver todo ↗",
        dashboardNoClosed: "Aún no hay operaciones cerradas",
        chartEmpty: "Aquí aparecerán tus operaciones cerradas.",
        tradeSaved: "Operación guardada.",
        tradeSaving: "Guardando operación…",
        tradeOptionCustom: "Otro (escribir manualmente)",
        tradeEdit: "Editar",
        tradeDelete: "Eliminar",
        tradeDeleteConfirm: "¿Seguro que quieres eliminar esta operación?",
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
        btnLogout: "Cerrar sesión",
        vaultTitle: "Bóveda personal cifrada",
        vaultDesc: "Tu perfil, operaciones y gráficos se cifran en reposo con AES-256-GCM; tu contraseña se guarda como hash scrypt. El servidor de la aplicación tiene la clave, así que no es cifrado de extremo a extremo. Las exportaciones no están cifradas.",
        journalEyebrow: "NUEVA ENTRADA",
        journalHeading: "Registrar Operación",
        journalStep: "01 / REGISTRO",
        tradeBasics: "Datos principales",
        tradeRiskDetails: "Posición y riesgo",
        tradeMarginAmount: "Margen utilizado",
        tradeCalculationHint: "En Forex, elige las unidades por lote. El P&L se muestra en la divisa cotizada del par y no se convierte.",
        tradeCalcPnl: "P&L neto",
        tradeCalcNotional: "Tamaño de posición",
        tradeCalcMargin: "Margen estimado",
        tradeCalcRoe: "Rendimiento del margen",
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
        outcomeWin: "Cerrada con ganancias",
        outcomeLoss: "Cerrada con pérdidas",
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
        tradeForexLots: "Cantidad de lotes",
        tradeContractSize: "Unidades por lote (1:X)",
        tradeMicroLot: "Micro 1.000",
        tradeMiniLot: "Mini 10.000",
        tradeStandardLot: "Estándar 100.000",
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
        tradeCurrency: "Moneda del P&L",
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
        emptyTrades: "Aún no has registrado ninguna operación.",
        footerTagline: "Diario personal de trading",
        footerPrivacy: "Privacidad y términos"
    },
    de: {
        plansAndSupport: "Tarife & Support",
        dashboardAddTrade: "+ Neuer Trade",
        dashboardOverview: "Übersicht",
        dashboardTotalTrades: "Trades insgesamt",
        overviewDescription: "Deine Trading-Performance und letzten Einträge.",
        dashboardChartNote: "Kumuliertes Ergebnis deiner erfassten Trades",
        dashboardNoBalance: "Erfasstes P&L, kein Kontostand",
        dashboardOpenCount: "offene Trades",
        dashboardClosedCount: "geschlossene Trades",
        dashboardCurrencyBreakdown: "Summen nach Währung",
        dashboardLifetime: "Gesamter Zeitraum",
        accountSettings: "Kontodaten",
        profileEmailHelp: "Aus Sicherheitsgründen kann die E-Mail hier nicht geändert werden.",
        profileLanguage: "Oberflächensprache",
        profileMarketsRequired: "Wähle mindestens einen Markt aus.",
        profileSave: "Daten speichern",
        profileSaved: "Deine Kontodaten wurden aktualisiert.",
        statNet: "Netto-P&L",
        statWinRate: "Trefferquote",
        recentTitle: "Letzte Trades",
        chartTitle: "Performance",
        viewAll: "Alle anzeigen ↗",
        dashboardNoClosed: "Noch keine geschlossenen Trades",
        chartEmpty: "Geschlossene Trades erscheinen hier.",
        tradeSaved: "Trade gespeichert.",
        tradeSaving: "Trade wird gespeichert…",
        tradeOptionCustom: "Andere (selbst eingeben)",
        tradeEdit: "Bearbeiten",
        tradeDelete: "Löschen",
        tradeDeleteConfirm: "Möchtest du diesen Trade wirklich löschen?",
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
        btnLogout: "Abmelden",
        vaultTitle: "Verschlüsselter persönlicher Tresor",
        vaultDesc: "Dein Profil, deine Trades und Charts werden im Ruhezustand mit AES-256-GCM verschlüsselt; dein Passwort wird als scrypt-Hash gespeichert. Der Anwendungsserver besitzt den Schlüssel, daher ist dies keine Ende-zu-Ende-Verschlüsselung. Exporte sind unverschlüsselt.",
        journalEyebrow: "NEUER EINTRAG",
        journalHeading: "In das Tagebuch eintragen",
        journalStep: "01 / EINTRAG",
        tradeBasics: "Trade-Grunddaten",
        tradeRiskDetails: "Position und Risiko",
        tradeMarginAmount: "Verwendete Margin",
        tradeCalculationHint: "Wähle für Forex die Einheiten pro Lot. Der P&L wird in der Kurswährung des Paares angezeigt und nicht umgerechnet.",
        tradeCalcPnl: "Netto-P&L",
        tradeCalcNotional: "Positionsgröße",
        tradeCalcMargin: "Geschätzte Margin",
        tradeCalcRoe: "Margin-Rendite",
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
        outcomeWin: "Mit Gewinn geschlossen",
        outcomeLoss: "Mit Verlust geschlossen",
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
        tradeForexLots: "Lot-Menge",
        tradeContractSize: "Einheiten pro Lot (1:X)",
        tradeMicroLot: "Micro 1.000",
        tradeMiniLot: "Mini 10.000",
        tradeStandardLot: "Standard 100.000",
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
        tradeCurrency: "P&L-Währung",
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
        emptyTrades: "Bisher wurden keine Trades erfasst.",
        footerTagline: "Persönliches Trading-Tagebuch",
        footerPrivacy: "Datenschutz & Nutzungsbedingungen"
    }
};

Object.assign(accountTranslations.tr, {
    forgetDevice: "Bu cihazı hatırlamayı bırak",
    deviceForgotten: "Bu cihaz artık hatırlanmayacak; sonraki girişinde e-posta kodu istenecek.",
    loginVerificationTitle: "E-posta kodunu doğrula",
    loginVerificationSubtitle: "Girişini tamamlamak için e-postana gönderdiğimiz 6 haneli kodu gir.",
    loginVerificationSent: "Doğrulama kodu şu adrese gönderildi:",
    loginCodeLabel: "6 haneli kod",
    rememberThisDevice: "Bu cihazı 30 gün hatırla",
    verifyLogin: "Kodu doğrula ve giriş yap",
    backToLogin: "Giriş ekranına dön",
    exportTrades: "Dışarı aktar",
    exportCsvAll: "CSV + görselleri ZIP olarak indir",
    exportJsonAll: "JSON + görselleri ZIP olarak indir",
    exportCsvSelected: "Seçilenleri CSV + görsellerle ZIP indir",
    exportJsonSelected: "Seçilenleri JSON + görsellerle ZIP indir"
});
Object.assign(accountTranslations.en, {
    forgetDevice: "Forget this device",
    deviceForgotten: "This device is no longer remembered; email verification will be required next time.",
    loginVerificationTitle: "Verify your email code",
    loginVerificationSubtitle: "Enter the 6-digit code we sent to your email to finish signing in.",
    loginVerificationSent: "A verification code was sent to:",
    loginCodeLabel: "6-digit code",
    rememberThisDevice: "Remember this device for 30 days",
    verifyLogin: "Verify code and sign in",
    backToLogin: "Back to sign in",
    exportTrades: "Export",
    exportCsvAll: "Download CSV + images as ZIP",
    exportJsonAll: "Download JSON + images as ZIP",
    exportCsvSelected: "Download selected CSV + images as ZIP",
    exportJsonSelected: "Download selected JSON + images as ZIP"
});
Object.assign(accountTranslations.fr, {
    forgetDevice: "Oublier cet appareil",
    deviceForgotten: "Cet appareil ne sera plus mémorisé ; le code e-mail sera demandé à la prochaine connexion.",
    loginVerificationTitle: "Vérifiez votre code e-mail",
    loginVerificationSubtitle: "Saisissez le code à 6 chiffres envoyé par e-mail pour terminer la connexion.",
    loginVerificationSent: "Un code de vérification a été envoyé à :",
    loginCodeLabel: "Code à 6 chiffres",
    rememberThisDevice: "Mémoriser cet appareil pendant 30 jours",
    verifyLogin: "Vérifier et se connecter",
    backToLogin: "Retour à la connexion",
    exportTrades: "Exporter",
    exportCsvAll: "Télécharger CSV et images en ZIP",
    exportJsonAll: "Télécharger JSON et images en ZIP",
    exportCsvSelected: "Télécharger la sélection CSV et images en ZIP",
    exportJsonSelected: "Télécharger la sélection JSON et images en ZIP"
});
Object.assign(accountTranslations.es, {
    forgetDevice: "Olvidar este dispositivo",
    deviceForgotten: "Este dispositivo ya no se recordará; se pedirá un código por correo la próxima vez.",
    loginVerificationTitle: "Verifica tu código de correo",
    loginVerificationSubtitle: "Introduce el código de 6 dígitos que enviamos a tu correo para iniciar sesión.",
    loginVerificationSent: "Enviamos un código de verificación a:",
    loginCodeLabel: "Código de 6 dígitos",
    rememberThisDevice: "Recordar este dispositivo durante 30 días",
    verifyLogin: "Verificar código e iniciar sesión",
    backToLogin: "Volver al inicio de sesión",
    exportTrades: "Exportar",
    exportCsvAll: "Descargar CSV e imágenes en ZIP",
    exportJsonAll: "Descargar JSON e imágenes en ZIP",
    exportCsvSelected: "Descargar selección CSV e imágenes en ZIP",
    exportJsonSelected: "Descargar selección JSON e imágenes en ZIP"
});
Object.assign(accountTranslations.de, {
    forgetDevice: "Dieses Gerät vergessen",
    deviceForgotten: "Dieses Gerät wird nicht mehr gespeichert; beim nächsten Anmelden ist ein E-Mail-Code erforderlich.",
    loginVerificationTitle: "E-Mail-Code bestätigen",
    loginVerificationSubtitle: "Gib den 6-stelligen Code ein, den wir dir zum Anmelden per E-Mail gesendet haben.",
    loginVerificationSent: "Ein Bestätigungscode wurde gesendet an:",
    loginCodeLabel: "6-stelliger Code",
    rememberThisDevice: "Dieses Gerät 30 Tage merken",
    verifyLogin: "Code bestätigen und anmelden",
    backToLogin: "Zurück zur Anmeldung",
    exportTrades: "Exportieren",
    exportCsvAll: "CSV und Bilder als ZIP herunterladen",
    exportJsonAll: "JSON und Bilder als ZIP herunterladen",
    exportCsvSelected: "Ausgewählte CSV und Bilder als ZIP herunterladen",
    exportJsonSelected: "Ausgewählte JSON und Bilder als ZIP herunterladen"
});

// Universal Language Controller
function applyAccountLanguage(lang) {
    const dict = accountTranslations[lang] || accountTranslations.tr;
    dict.navNews = ({"tr":"Haberler","en":"News","fr":"Actualités","es":"Noticias","de":"Nachrichten"})[lang] || "News";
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

    if (profile) {
        renderTrades();
        renderDashboard();
    }
    updateForexContractControls();
    updateTradeCalculationPreview();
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
    document.querySelectorAll("[data-contract-size-preset]").forEach((button) => {
        button.addEventListener("click", () => {
            tradeForm.elements.contractSize.value = button.dataset.contractSizePreset;
            updateForexContractControls();
            updateTradeResultFields();
        });
    });
}


const copy = (tr,en) => currentAccountLanguage() === "tr" ? tr : en;
const resend = document.querySelector("#resend-login");
let resendTimer;
function startResendTimer(){
    clearInterval(resendTimer);
    const end = Date.now()+60000;
    function tick(){
        const seconds = Math.max(0,Math.ceil((end-Date.now())/1000));
        resend.disabled = seconds > 0;
        resend.textContent = copy("Yeni kod gönder","Resend code") + (seconds ? " ("+seconds+"s)" : "");
        if (!seconds) clearInterval(resendTimer);
    }
    tick();
    resendTimer=setInterval(tick,1000);
}
resend.onclick=async()=>{
    const previous=pendingLoginChallenge;
    resend.disabled=true;
    resend.textContent=copy("Gönderiliyor…","Sending…");
    showError("#login-verification-error","");
    const verify=loginVerificationForm.querySelector("button[type=submit]");
    verify.disabled=true;
    try {
        const result=await apiRequest("/api/auth/resend-login",{method:"POST",body:JSON.stringify({challengeId:previous})});
        if(previous===pendingLoginChallenge) showLoginVerification(result);
    } catch(error){
        showError("#login-verification-error",error.message);
        resend.disabled=false;
        resend.textContent=copy("Yeni kod gönder","Resend code");
    } finally { verify.disabled=false; }
};
function showAuthTab(tab) {
    clearInterval(resendTimer);
    if(tab==="forgot" && !document.querySelector("#reset-token").value){
        forgotPanel.querySelector(".auth-subtitle").hidden=false;
        forgotRequestForm.hidden=false;
        resetCodeSection.hidden=true;
        document.querySelector("#forgot-email").value=loginForm.elements.email.value;
    }
    const isLogin = tab === "login";
    const isRegister = tab === "register";

    loginPanel.hidden = !isLogin;
    loginVerificationPanel.hidden = true;
    registerPanel.hidden = !isRegister;
    forgotPanel.hidden = tab !== "forgot";
    pendingLoginChallenge = "";
    loginVerificationForm.reset();
    showError("#login-verification-error", "");
}

function showLoginVerification(result) {
    pendingLoginChallenge = result.challengeId;
    loginPanel.hidden = true;
    registerPanel.hidden = true;
    forgotPanel.hidden = true;
    loginVerificationPanel.hidden = false;
    const language = currentAccountLanguage();
    const dict = accountTranslations[language] || accountTranslations.tr;
    document.querySelector("#login-verification-info").textContent = `${dict.loginVerificationSent} ${result.emailHint}`;
    const code=document.querySelector("#login-code");
    code.value="";
    code.focus();
    document.querySelector("#login-verification-info").textContent+=copy(" · Kod 5 dakika geçerli. Spam klasörünü de kontrol et."," · Valid for 5 minutes. Check spam too.");
    startResendTimer();
}

async function finishAuthentication(result) {
    if (result.requiresVerification) {
        showLoginVerification(result);
        return;
    }
    clearInterval(resendTimer);
    loginForm.reset();
    registerForm.reset();
    loginVerificationForm.reset();
    csrfToken = result.csrfToken;
    showUserDashboard(result.profile);
    await loadTrades();
}

function showError(id, message) {
    const target = document.querySelector(id);
    if (!target) return;
    target.textContent = message;
    target.hidden = !message;
    if(message)target.scrollIntoView({block:"nearest"});
}

function showMessage(id, message) {
    const target = document.querySelector(id);
    if (!target) return;
    target.textContent = message;
    target.hidden = !message;
    if(message)target.scrollIntoView({block:"nearest"});
}

function showUserDashboard(user) {
    profile = user;
    mountChecks();
    authView.hidden = true;
    dashboardView.hidden = false;
    document.querySelector("#user-name").textContent = user.name;
    document.querySelector("#overview-user-name").textContent = user.name;
    profileForm.elements.name.value = user.name || "";
    profileForm.elements.email.value = user.email || "";
    profileForm.elements.phone.value = user.phone || "";
    profileForm.elements.intensity.value = user.preferences?.intensity || "occasional";
    profileForm.elements.currency.value = user.preferences?.currency || "TRY";
    profileForm.elements.symbols.value = (user.preferences?.symbols || []).join(", ");
    profileForm.elements.language.value = user.language || currentAccountLanguage();
    const markets = new Set(user.preferences?.markets || []);
    profileForm.querySelectorAll('[name="profileMarkets"]').forEach((input) => {
        input.checked = markets.has(input.value);
    });
    const currencySelect = tradeForm.elements.currency;
    if (user.preferences?.currency && [...currencySelect.options].some((option) => option.value === user.preferences.currency)) {
        currencySelect.value = user.preferences.currency;
    }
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

function localDateTimeInputValue(date = new Date()) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
}

function normalizeTradeDates(trade) {
    const today = localDateTimeInputValue();
    return {
        ...trade,
        openedAt: trade.openedAt || today,
        closedAt: trade.closedAt || (isClosedTrade(trade) ? today : "")
    };
}

function updateForexContractControls({ setDefaultSize = false, syncQuoteCurrency = false } = {}) {
    const isForex = tradeForm.elements.market.value === "forex";
    const contractField = tradeForm.elements.contractSize;
    document.querySelector("[data-forex-contract-field]").hidden = !isForex;
    contractField.required = isForex;
    if (!isForex) contractField.value = "1";
    else if (setDefaultSize) contractField.value = "100000";

    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const dict = accountTranslations[curLang] || accountTranslations.tr;
    document.querySelector("[data-quantity-label]").textContent = isForex ? dict.tradeForexLots : dict.tradeQuantity;
    document.querySelectorAll("[data-contract-size-preset]").forEach((button) => {
        button.setAttribute("aria-pressed", String(isForex && contractField.value === button.dataset.contractSizePreset));
    });

    if (syncQuoteCurrency && isForex) {
        const symbol = tradeForm.elements.symbol.value.toUpperCase().replace(/[^A-Z]/g, "");
        const quoteCurrency = symbol.match(/^[A-Z]{3}([A-Z]{3})$/)?.[1];
        if (quoteCurrency) {
            const currencyField = tradeForm.elements.currency;
            let option = [...currencyField.options].find((item) => item.value === quoteCurrency);
            if (!option) {
                option = document.createElement("option");
                option.value = quoteCurrency;
                option.textContent = quoteCurrency;
                currencyField.add(option);
            }
            currencyField.value = quoteCurrency;
        }
    } else if (syncQuoteCurrency) {
        const currencyField = tradeForm.elements.currency;
        const preferredCurrency = profile?.preferences?.currency || "TRY";
        if ([...currencyField.options].some((item) => item.value === preferredCurrency)) {
            currencyField.value = preferredCurrency;
        }
    }
}

function showDashboardView(view) {
    document.querySelectorAll("[data-dashboard-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.dashboardPanel !== view;
    });
    document.querySelectorAll(".dashboard-nav-item").forEach((button) => {
        const isActive = button.dataset.dashboardView === view;
        button.classList.toggle("is-active", isActive);
        if (isActive) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
    });
    if (view === "trades") renderTrades();
}

function formatCurrency(value, currency) {
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    try {
        return new Intl.NumberFormat(curLang, { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
    } catch {
        return `${formatNumber(value)} ${currency}`;
    }
}

function renderPerformanceChart(series, currency) {
    const container = document.querySelector("#account-performance-chart");
    container.replaceChildren();
    if (!series.length) {
        const empty = document.createElement("p");
        empty.className = "chart-empty";
        const curLang = localStorage.getItem("ledgerly-language") || "tr";
        empty.textContent = accountTranslations[curLang]?.chartEmpty || accountTranslations.tr.chartEmpty;
        container.append(empty);
        return;
    }

    const width = 720;
    const height = 220;
    const padding = 18;
    const values = [0, ...series.map((item) => item.total)];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const points = series.map((item, index) => {
        const x = padding + (series.length === 1 ? (width - padding * 2) / 2 : index * (width - padding * 2) / (series.length - 1));
        const y = height - padding - ((item.total - min) / span) * (height - padding * 2);
        return `${x},${y}`;
    });
    const zeroY = height - padding - ((0 - min) / span) * (height - padding * 2);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const grid = document.createElementNS(svg.namespaceURI, "line");
    grid.setAttribute("x1", String(padding));
    grid.setAttribute("x2", String(width - padding));
    grid.setAttribute("y1", String(zeroY));
    grid.setAttribute("y2", String(zeroY));
    grid.setAttribute("class", "chart-zero-line");
    const path = document.createElementNS(svg.namespaceURI, "polyline");
    path.setAttribute("points", `${padding},${zeroY} ${points.join(" ")}`);
    path.setAttribute("class", "chart-performance-line");
    const dot = document.createElementNS(svg.namespaceURI, "circle");
    const [lastX, lastY] = points.at(-1).split(",");
    dot.setAttribute("cx", lastX);
    dot.setAttribute("cy", lastY);
    dot.setAttribute("r", "5");
    dot.setAttribute("class", "chart-performance-dot");
    svg.append(grid, path, dot);
    container.append(svg);
    container.setAttribute("aria-label", `${series.length} ${currency} trade results, ${formatCurrency(series.at(-1).total, currency)} cumulative`);
}

function tradeIcon(trade) {
    const symbol = String(trade.symbol || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const knownCrypto = { BTC: "₿", XBT: "₿", ETH: "Ξ", SOL: "◎", XRP: "✕", DOGE: "Ð", ADA: "₳" };
    const token = Object.keys(knownCrypto).find((code) => symbol.startsWith(code));
    if (token) return knownCrypto[token];
    if (trade.market === "us_stocks" || trade.market === "indices") return symbol.slice(0, 1) || "•";
    return "🐧";
}

function renderDashboard() {
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const closedTrades = trades.map((trade) => ({ trade, pnl: calculatePnl(trade) }))
        .filter((item) => isClosedTrade(item.trade) && item.pnl !== null);
    const currencyTotals = sumClosedTradePnlByCurrency(trades);
    const preferredCurrency = profile?.preferences?.currency || closedTrades[0]?.trade.currency || "USD";
    const currency = currencyTotals.has(preferredCurrency) ? preferredCurrency : currencyTotals.keys().next().value || preferredCurrency;
    const currencyTrades = closedTrades.filter((item) => (item.trade.currency || "TRY") === currency);
    const netValues = [...currencyTotals.values()];
    const wins = closedTrades.filter((item) => item.pnl > 0).length;
    const winRate = closedTrades.length ? (wins / closedTrades.length) * 100 : null;
    const openCount = trades.filter((trade) => !isClosedTrade(trade)).length;
    const dict = accountTranslations[curLang] || accountTranslations.tr;

    document.querySelector("#overview-period").textContent = dict.dashboardLifetime;
    document.querySelector("#stat-net-value").textContent = currencyTotals.size
        ? [...currencyTotals].map(([tradeCurrency, total]) => formatCurrency(total, tradeCurrency)).join("\n")
        : "—";
    document.querySelector("#stat-net-note").textContent = currencyTotals.size > 1
        ? dict.dashboardCurrencyBreakdown
        : currencyTotals.size === 1 ? currencyTotals.keys().next().value : dict.dashboardNoClosed;
    document.querySelector("#stat-net-value").classList.toggle("negative", netValues.length === 1 && netValues[0] < 0);
    document.querySelector("#stat-net-value").classList.toggle("currency-breakdown", currencyTotals.size > 1);
    document.querySelector("#stat-win-rate").textContent = winRate === null ? "—" : `${new Intl.NumberFormat(curLang, { maximumFractionDigits: 1 }).format(winRate)}%`;
    document.querySelector("#stat-closed-count").textContent = `${closedTrades.length} ${dict.dashboardClosedCount}`;
    document.querySelector("#stat-trade-count").textContent = String(trades.length);
    document.querySelector("#stat-open-count").textContent = `${openCount} ${dict.dashboardOpenCount}`;
    document.querySelector("#trade-count").textContent = String(trades.length);

    const series = [...currencyTrades]
        .sort((a, b) => new Date(a.trade.closedAt || a.trade.openedAt) - new Date(b.trade.closedAt || b.trade.openedAt))
        .reduce((items, item) => {
            const previous = items.at(-1)?.total || 0;
            items.push({ trade: item.trade, total: previous + item.pnl });
            return items;
        }, []);
    renderPerformanceChart(series, currency);
    review(document.querySelector("#review"), trades.map(trade=>({
        id:trade.id, pnl:isClosedTrade(trade)?calculatePnl(trade):null, currency:trade.currency||"TRY",
        date:trade.openedAt||trade.closedAt, symbol:trade.symbol, setup:trade.setupType||trade.strategy,
        checks:trade.checks,side:trade.side,entryReason:trade.entryReason,exitNotes:trade.exitNotes,notes:trade.notes,
        attachments:trade.attachments,edit:()=>beginEdit(trade)
    })), currency, curLang);

    const recentContainer = document.querySelector("#overview-trade-list");
    recentContainer.replaceChildren();
    const recent = [...trades].sort((a, b) => new Date(b.openedAt) - new Date(a.openedAt)).slice(0, 5);
    document.querySelector("#overview-trade-empty").hidden = recent.length > 0;
    for (const trade of recent) {
        const row = document.createElement("article");
        row.className = "overview-trade";
        const visual = trade.attachments?.[0]
            ? document.createElement("img")
            : document.createElement("span");
        visual.className = "overview-trade-visual";
        if (visual instanceof HTMLImageElement) {
            visual.src = trade.attachments[0].url;
            visual.alt = "";
            visual.loading = "lazy";
        } else {
            visual.textContent = tradeIcon(trade);
            visual.setAttribute("aria-hidden", "true");
        }
        const details = document.createElement("div");
        details.className = "overview-trade-details";
        const title = document.createElement("strong");
        title.textContent = trade.symbol;
        const meta = document.createElement("small");
        meta.textContent = `${marketNames[trade.market] || trade.market} · ${trade.side === "short" ? dict.tradeShort : dict.tradeLong} · ${formatDate(trade.openedAt)}`;
        details.append(title, meta);
        const pnl = calculatePnl(trade);
        const result = document.createElement("strong");
        result.className = `overview-trade-result${pnl === null ? "" : pnl >= 0 ? " positive" : " negative"}`;
        result.textContent = pnl === null ? dict.outcomeOpen : formatCurrency(pnl, trade.currency || "TRY");
        row.append(visual, details, result);
        recentContainer.append(row);
    }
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
    const pageMessage = document.querySelector("#trade-page-message");
    if (pageMessage && !pageMessage.classList.contains("is-error")) pageMessage.textContent = "";

    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const dict = accountTranslations[curLang] || accountTranslations.tr;

    filtered.forEach((trade) => {
        const card = document.createElement("article");
        card.className = "trade-card";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "trade-card-toggle";
        toggle.setAttribute("aria-expanded", "false");
        const header = document.createElement("div");
        header.className = "trade-card-head";
        const titleGroup = document.createElement("div");

        const symbol = document.createElement("h3");
        symbol.className = "trade-symbol";
        symbol.textContent = trade.symbol;
        const meta = document.createElement("p");
        meta.className = "trade-meta";
        meta.textContent = `${marketNames[trade.market] || trade.market} · ${trade.side === "short" ? dict.tradeShort : dict.tradeLong} · ${trade.timeframe || "—"} · ${formatDate(trade.openedAt)}`;
        titleGroup.append(symbol, meta);
        const metrics = calculateTradeMetrics(trade);
        const pnl = metrics.pnl;
        const pnlLabel = document.createElement("strong");
        pnlLabel.className = `trade-pnl${pnl === null ? "" : pnl >= 0 ? " positive" : " negative"}`;
        pnlLabel.textContent = pnl === null ? (curLang === "en" ? "Open Position" : "Açık İşlem") : new Intl.NumberFormat(curLang, { style: "currency", currency: trade.currency || "TRY" }).format(pnl);
        const expandIcon = document.createElement("span");
        expandIcon.className = "trade-card-expand-icon";
        expandIcon.setAttribute("aria-hidden", "true");
        expandIcon.textContent = "⌄";
        header.append(titleGroup, pnlLabel, expandIcon);
        toggle.append(header);
        const details = document.createElement("div");
        details.className = "trade-card-details";
        details.id = `trade-details-${trade.id}`;
        details.hidden = true;
        toggle.setAttribute("aria-controls", details.id);
        toggle.addEventListener("click", () => {
            details.hidden = !details.hidden;
            toggle.setAttribute("aria-expanded", String(!details.hidden));
            card.classList.toggle("is-expanded", !details.hidden);
        });

        const grid = document.createElement("div");
        grid.className = "trade-card-grid";
        addMetric(grid, curLang === "en" ? "Entry" : "Giriş", formatNumber(trade.entryPrice));
        addMetric(grid, curLang === "en" ? "Exit" : "Çıkış", formatNumber(trade.exitPrice));
        addMetric(grid, trade.market === "forex" ? dict.tradeForexLots : curLang === "en" ? "Qty" : "Miktar", formatNumber(trade.quantity));
        if (trade.market === "forex") addMetric(grid, dict.tradeContractSize, formatNumber(trade.contractSize || 1));
        addMetric(grid, curLang === "en" ? "Leverage" : "Kaldıraç", metrics.leverage === null ? "—" : `${formatNumber(metrics.leverage)}x`);
        addMetric(grid, dict.tradeCalcRoe, metrics.returnOnMargin === null ? "—" : `%${formatNumber(metrics.returnOnMargin)}`);
        addMetric(grid, curLang === "en" ? "Margin" : "Teminat", metrics.marginUsed === null ? "—" : formatCurrency(metrics.marginUsed, trade.currency || "TRY"));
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
        edit.textContent = dict.tradeEdit;
        edit.addEventListener("click", () => beginEdit(trade));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = dict.tradeDelete;
        remove.addEventListener("click", () => removeTrade(trade.id));
        actions.append(select, edit, remove);
        details.append(grid, actions);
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
            details.append(notes);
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
            details.append(gallery);
        }
        card.append(toggle, details);
        tradeList.append(card);
    });
}

async function loadTrades() {
    const result = await apiRequest("/api/trades/recalculate", { method: "POST", body: "{}" });
    trades = (result.trades || []).map(normalizeTradeDates);
    renderTrades();
    renderDashboard();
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
    tradeForm.elements.contractSize.value = String(trade.contractSize ?? 1);
    updateForexContractControls();
    syncTradeOption("strategy", trade.strategy || "");
    mountChecks(trade.checks);
    syncTradeOption("setupType", trade.setupType || "");
    editingAttachments = trade.attachments || [];
    updateTradeResultFields();
    renderAttachmentPreview();
    document.querySelector("#cancel-edit").hidden = false;
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    document.querySelector("#journal-heading").textContent = curLang === "en" ? "Edit Trade Record" : "Trade kaydını düzenle";
    if (!tradeDialog.open) tradeDialog.showModal();
    tradeForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function syncTradeOption(name, value) {
    const optionList = document.querySelector(`[data-trade-option-list="${name}"]`);
    const hiddenInput = tradeForm.elements.namedItem(name);
    const customInput = tradeForm.elements.namedItem(`${name}Custom`);
    const hasPreset = [...optionList.querySelectorAll("[data-option-value]")].some((button) => button.dataset.optionValue === value);
    const selectedValue = hasPreset ? value : value ? "custom" : "";
    for (const button of optionList.querySelectorAll("[data-option-value]")) {
        button.setAttribute("aria-pressed", String(button.dataset.optionValue === selectedValue));
    }
    hiddenInput.value = value;
    customInput.value = hasPreset ? "" : value;
}

function resetTradeForm() {
    if (tradeSaveInProgress) return;
    tradeForm.reset();
    syncTradeOption("strategy", "");
    if(profile) mountChecks();
    syncTradeOption("setupType", "");
    document.querySelectorAll(".trade-form-details").forEach((section) => { section.open = false; });
    editingAttachments = [];
    renderAttachmentPreview();
    tradeForm.elements.tradeId.value = "";
    currentEditId = "";
    tradeForm.elements.fees.value = "0";
    tradeForm.elements.funding.value = "0";
    updateForexContractControls();
    updateTradeResultFields();
    document.querySelector("#cancel-edit").hidden = true;
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    document.querySelector("#journal-heading").textContent = curLang === "en" ? "Log New Trade" : "Trade günlüğüne ekle";
    if (tradeDialog.open) tradeDialog.close();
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
    const confirmPrompt = accountTranslations[curLang]?.tradeDeleteConfirm || accountTranslations.tr.tradeDeleteConfirm;
    if (!window.confirm(confirmPrompt)) return;
    try {
        await apiRequest(`/api/trades/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
        selectedTradeIds.delete(id);
        await loadTrades();
    } catch (error) {
        const message = document.querySelector("#trade-page-message");
        message.textContent = error.message;
        message.classList.add("is-error");
    }
}

async function exportTrades(format, selectedOnly = false) {
    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const records = selectedOnly ? trades.filter((trade) => selectedTradeIds.has(trade.id)) : trades;
    if (!records.length) {
        const message = selectedOnly
            ? (curLang === "en" ? "Select trades to export first." : "Önce dışa aktarmak için trade seç.")
            : (curLang === "en" ? "No trades to export." : "Dışa aktarılacak trade yok.");
        showDashboardView("trades");
        const pageMessage = document.querySelector("#trade-page-message");
        pageMessage.textContent = message;
        pageMessage.classList.add("is-error");
        return;
    }
    const files = [];
    const exportRecords = [];
    const safePathPart = (value) => String(value || "")
        .replace(/[^\p{L}\p{N}._-]+/gu, "_")
        .replace(/^\.+/u, "")
        .slice(0, 100) || "trade";
    for (const trade of records) {
        const exportedAttachments = [];
        for (const [index, attachment] of (trade.attachments || []).entries()) {
            const imageUrl = new URL(attachment.url, location.href);
            if (imageUrl.origin !== location.origin) throw new Error("Dışa aktarım için görsel kaynağı güvenli değil.");
            const response = await fetch(imageUrl, { credentials: "same-origin" });
            if (!response.ok) throw new Error(`"${attachment.name}" görseli indirilemedi (${response.status}).`);
            const path = `images/${safePathPart(trade.id)}/${String(index + 1).padStart(2, "0")}-${safePathPart(attachment.name)}`;
            files.push({ name: path, data: new Uint8Array(await response.arrayBuffer()) });
            exportedAttachments.push({ name: attachment.name, mimeType: attachment.mimeType, file: path });
        }
        exportRecords.push({
            ...trade,
            ...calculateTradeMetrics(trade),
            attachments: exportedAttachments
        });
    }

    const fields = ["id", "market", "symbol", "side", "openedAt", "closedAt", "orderType", "timeframe", "entryPrice", "exitPrice", "quantity", "contractSize", "leverage", "marginAmount", "positionNotional", "marginUsed", "returnOnMargin", "pnl", "stopLoss", "takeProfit", "breakEvenAt", "breakEvenMoved", "outcome", "exitReason", "riskPercent", "fees", "funding", "strategy", "setupType", "entryReason", "confluences", "marketContext", "exitNotes", "session", "moodBefore", "moodAfter", "followedPlan", "currency", "notes", "attachments", "createdAt", "updatedAt"];
    const csvEscape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const content = format === "json"
        ? JSON.stringify(exportRecords, null, 2)
        : [fields.map(csvEscape).join(","), ...exportRecords.map((record) => fields.map((field) => {
            const value = Array.isArray(record[field]) ? JSON.stringify(record[field]) : record[field];
            return csvEscape(value);
        }).join(","))].join("\r\n");
    files.unshift({
        name: format === "json" ? "trades.json" : "trades.csv",
        data: format === "json" ? content : `\ufeff${content}`
    });
    const archive = createStoredZip(files);
    const objectUrl = URL.createObjectURL(new Blob([archive], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `ledgerly-trades-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

// Event Listeners
document.querySelector("#goto-register-btn").addEventListener("click", () => showAuthTab("register"));
document.querySelector("#goto-login-from-register").addEventListener("click", () => showAuthTab("login"));
document.querySelector("#goto-login-from-forgot").addEventListener("click", () => showAuthTab("login"));
document.querySelector("#goto-forgot-btn")?.addEventListener("click", () => showAuthTab("forgot"));

document.querySelectorAll("[data-dashboard-view]").forEach((button) => {
    button.addEventListener("click", () => showDashboardView(button.dataset.dashboardView));
});
document.querySelectorAll("[data-open-dashboard-view]").forEach((button) => {
    button.addEventListener("click", () => showDashboardView(button.dataset.openDashboardView));
});
document.querySelector("#add-trade-button").addEventListener("click", () => {
    resetTradeForm();
    tradeForm.elements.openedAt.value = localDateTimeInputValue();
    tradeDialog.showModal();
});
document.querySelectorAll("[data-open-trade-dialog]").forEach((button) => {
    button.addEventListener("click", () => document.querySelector("#add-trade-button").click());
});
document.querySelector("#close-trade-dialog").addEventListener("click", resetTradeForm);
tradeDialog.addEventListener("click", (event) => {
    if (event.target === tradeDialog) resetTradeForm();
});

profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.querySelector("#profile-message");
    message.textContent = "";
    message.classList.remove("is-error");
    try {
        const markets = [...profileForm.querySelectorAll('[name="profileMarkets"]:checked')].map((input) => input.value);
        if (!markets.length) {
            const curLang = localStorage.getItem("ledgerly-language") || "tr";
            message.textContent = accountTranslations[curLang]?.profileMarketsRequired || accountTranslations.tr.profileMarketsRequired;
            message.classList.add("is-error");
            return;
        }
        const symbols = profileForm.elements.symbols.value.split(",").map((symbol) => symbol.trim()).filter(Boolean);
        const result = await apiRequest("/api/auth/profile", {
            method: "PUT",
            body: JSON.stringify({
                name: profileForm.elements.name.value,
                phone: profileForm.elements.phone.value,
                markets,
                intensity: profileForm.elements.intensity.value,
                currency: profileForm.elements.currency.value,
                symbols,
                language: profileForm.elements.language.value
            })
        });
        showUserDashboard(result.profile);
        applyAccountLanguage(result.profile.language || currentAccountLanguage());
        const curLang = localStorage.getItem("ledgerly-language") || "tr";
        message.textContent = accountTranslations[curLang]?.profileSaved || accountTranslations.tr.profileSaved;
    } catch (error) {
        message.textContent = error.message;
        message.classList.add("is-error");
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#login-error", "");
    const form=event.currentTarget;
    const submit=form.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const label=submit.querySelector("span");
    const original=label.textContent;
    label.textContent=copy("Giriş kontrol ediliyor…","Signing in…");
    form.setAttribute('aria-busy','true');
    try {
        const result = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(loginForm))) });
        await finishAuthentication(result);
    } catch (error) {
        showError("#login-error", error.message);
    } finally {
        label.textContent=original;
        submit.disabled=false;
        form.removeAttribute('aria-busy');
    }
});

loginVerificationForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#login-verification-error", "");
    const form=event.currentTarget;
    const submit=form.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const label=submit.querySelector("span");
    const original=label.textContent;
    label.textContent=copy("Kod doğrulanıyor…","Checking code…");
    form.setAttribute('aria-busy','true');
    try {
        const formData = new FormData(loginVerificationForm);
        const result = await apiRequest("/api/auth/verify-login", {
            method: "POST",
            body: JSON.stringify({
                challengeId: pendingLoginChallenge,
                code: formData.get("code"),
                rememberDevice: formData.has("rememberDevice")
            })
        });
        pendingLoginChallenge = "";
        await finishAuthentication(result);
    } catch (error) {
        showError("#login-verification-error", error.message);
    } finally {
        label.textContent=original;
        submit.disabled=false;
        form.removeAttribute('aria-busy');
    }
});

document.querySelector("#back-to-login").addEventListener("click", () => showAuthTab("login"));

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
    const form=event.currentTarget;
    const submit=form.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const label=submit.querySelector("span");
    const original=label.textContent;
    label.textContent=copy("Hesap oluşturuluyor…","Creating account…");
    form.setAttribute('aria-busy','true');
    try {
        const result = await apiRequest("/api/auth/register", { method: "POST", body: JSON.stringify(data) });
        await finishAuthentication(result);
    } catch (error) {
        showError("#register-error", error.message);
    } finally {
        label.textContent=original;
        submit.disabled=false;
        form.removeAttribute('aria-busy');
    }
});

// Forgot Password Request
forgotRequestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#forgot-error", "");
    showMessage("#forgot-message", "");
    const email = document.querySelector("#forgot-email").value.trim();
    const form=event.currentTarget;
    const submit=form.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const label=submit.querySelector("span");
    const original=label.textContent;
    label.textContent=copy("Bağlantı isteniyor…","Requesting link…");
    form.setAttribute('aria-busy','true');
    try {
        const result = await apiRequest("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
        showMessage("#forgot-message", copy("Talebin alındı. Adres kayıtlıysa 30 dakika geçerli bağlantı e-postana gönderilir. Spam klasörünü de kontrol et.","Request received. If registered, check your inbox and spam for a link valid for 30 minutes."));
    } catch (error) {
        showError("#forgot-error", error.message);
    } finally {
        label.textContent=original;
        submit.disabled=false;
        form.removeAttribute('aria-busy');
    }
});

// Forgot Password Reset
forgotResetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("#reset-error", "");
    showMessage("#reset-success-message", "");
    const token = document.querySelector("#reset-token").value.trim();
    const password = document.querySelector("#reset-new-password").value;
    const form=event.currentTarget;
    const submit=form.querySelector('button[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    const label=submit.querySelector("span");
    const original=label.textContent;
    label.textContent=copy("Şifre güncelleniyor…","Updating password…");
    form.setAttribute('aria-busy','true');
    try {
        const result = await apiRequest("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
        showMessage("#reset-success-message", result.message || "Şifreniz güncellendi. Giriş ekranına yönlendiriliyorsunuz...");
        forgotResetForm.reset();
        document.querySelector("#reset-token").value="";
        setTimeout(() => {
            showAuthTab("login");
            const emailInput = document.querySelector("#login-email");
            const forgotEmail = document.querySelector("#forgot-email").value;
            if (forgotEmail) emailInput.value = forgotEmail;
        }, 1500);
    } catch (error) {
        showError("#reset-error", error.message);
    } finally {
        label.textContent=original;
        submit.disabled=false;
        form.removeAttribute('aria-busy');
    }
});

tradeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    tradeMessage.textContent = "";
    tradeMessage.classList.remove("is-error");
    const data = Object.fromEntries(new FormData(tradeForm));
    data.openedAt = data.openedAt || localDateTimeInputValue();
    data.checks = tradeChecks.value();
    data.followedPlan = tradeForm.elements.followedPlan.checked;
    const classification = classifyTradeOutcome(data);
    if (classification) Object.assign(data, classification);
    else data.outcome = "open";
    if (!data.closedAt && (data.outcome ? data.outcome !== "open" : Boolean(data.exitPrice))) {
        data.closedAt = localDateTimeInputValue();
    }
    try {
        const files = ["entry", "exit"].flatMap(phase => [...document.querySelector("#trade-"+phase+"-image").files].map(file=>({file,phase})));
        files.push(...[...document.querySelector("#trade-attachments").files].map(file=>({file,phase:"extra"})));
        if (files.length + editingAttachments.length > 4 || files.some(({file})=>file.size>2097152) || files.reduce((n,{file})=>n+file.size,0)>5242880)
            throw Error("En fazla 4 görsel, her biri 2 MB ve toplam 5 MB.");
        data.attachments = await Promise.all(files.map(async ({file,phase})=>({...await readAttachment(file),name:phase+"-"+file.name})));
        data.keepAttachments = editingAttachments.map((attachment) => attachment.id);
        await apiRequest(currentEditId ? `/api/trades/${encodeURIComponent(currentEditId)}` : "/api/trades", { method: currentEditId ? "PUT" : "POST", body: JSON.stringify(data) });
        resetTradeForm();
        await loadTrades();
        showDashboardView("trades");
        const pageMessage = document.querySelector("#trade-page-message");
        const curLang = localStorage.getItem("ledgerly-language") || "tr";
        pageMessage.textContent = accountTranslations[curLang]?.tradeSaved || accountTranslations.tr.tradeSaved;
        pageMessage.classList.remove("is-error");
    } catch (error) {
        tradeMessage.textContent = error.message;
        tradeMessage.classList.add("is-error");
    }
});

function updateTradeCalculationPreview() {
    const data = Object.fromEntries(new FormData(tradeForm));
    const metrics = calculateTradeMetrics(data);
    const leverageField = tradeForm.elements.leverage;
    const marginEntered = Number.isFinite(Number(data.marginAmount)) && Number(data.marginAmount) > 0;
    leverageField.readOnly = marginEntered;
    if (marginEntered && metrics.leverage !== null) leverageField.value = String(Number(metrics.leverage.toPrecision(8)));
    const leverageValue = metrics.leverage ?? Number(leverageField.value);
    document.querySelectorAll("[data-leverage-preset]").forEach((button) => {
        const presetValue = Number(button.dataset.leveragePreset);
        button.setAttribute("aria-pressed", String(Number.isFinite(leverageValue) && Math.abs(leverageValue - presetValue) < 1e-8));
    });

    const curLang = localStorage.getItem("ledgerly-language") || "tr";
    const dict = accountTranslations[curLang] || accountTranslations.tr;
    const currency = data.currency || "TRY";
    const preview = document.querySelector("#trade-calculation-preview");
    const values = [
        [dict.tradeCalcPnl, metrics.pnl === null ? "—" : formatCurrency(metrics.pnl, currency), metrics.pnl],
        [dict.tradeCalcNotional, metrics.positionNotional === null ? "—" : formatCurrency(metrics.positionNotional, currency), null],
        [dict.tradeCalcMargin, metrics.marginUsed === null ? "—" : formatCurrency(metrics.marginUsed, currency), null],
        [dict.tradeCalcRoe, metrics.returnOnMargin === null ? "—" : `%${formatNumber(metrics.returnOnMargin)}`, metrics.returnOnMargin]
    ];
    preview.replaceChildren(...values.map(([label, value, numericValue]) => {
        const item = document.createElement("div");
        const title = document.createElement("small");
        title.textContent = label;
        const result = document.createElement("strong");
        result.textContent = value;
        if (typeof numericValue === "number") result.classList.toggle(numericValue < 0 ? "negative" : "positive", numericValue !== 0);
        item.append(title, result);
        return item;
    }));
}

function updateTradeResultFields() {
    const data = Object.fromEntries(new FormData(tradeForm));
    const classification = classifyTradeOutcome(data);
    if (classification) {
        tradeForm.elements.outcome.value = classification.outcome;
        tradeForm.elements.exitReason.value = classification.exitReason;
    } else if (!data.exitPrice) {
        tradeForm.elements.outcome.value = "open";
        if (["stop_loss", "take_profit"].includes(tradeForm.elements.exitReason.value)) {
            tradeForm.elements.exitReason.value = "";
        }
    }
    updateTradeCalculationPreview();
}

const tradeResultFieldNames = new Set(["market", "symbol", "side", "entryPrice", "exitPrice", "quantity", "contractSize", "leverage", "marginAmount", "stopLoss", "takeProfit", "fees", "funding", "currency"]);
const updateTradeResultFromInput = (event) => {
    if (event.target.name === "market") updateForexContractControls({ setDefaultSize: true, syncQuoteCurrency: true });
    else if (event.target.name === "symbol") updateForexContractControls({ syncQuoteCurrency: true });
    if (tradeResultFieldNames.has(event.target.name)) updateTradeResultFields();
};
tradeForm.addEventListener("input", updateTradeResultFromInput);
tradeForm.addEventListener("change", updateTradeResultFromInput);
document.querySelectorAll("[data-trade-option-list] [data-option-value]").forEach((button) => {
    button.addEventListener("click", () => {
        const optionList = button.closest("[data-trade-option-list]");
        const name = optionList.dataset.tradeOptionList;
        const hiddenInput = tradeForm.elements.namedItem(name);
        const customInput = tradeForm.elements.namedItem(`${name}Custom`);
        const isCustom = button.dataset.optionValue === "custom";
        for (const option of optionList.querySelectorAll("[data-option-value]")) {
            option.setAttribute("aria-pressed", String(option === button));
        }
        if (isCustom) {
            hiddenInput.value = customInput.value.trim();
            customInput.focus();
        } else {
            hiddenInput.value = button.dataset.optionValue;
            customInput.value = "";
        }
        if(name==="strategy") tradeChecks.load();
    });
});
document.querySelectorAll("[data-trade-option-list]").forEach((optionList) => {
    const name = optionList.dataset.tradeOptionList;
    const hiddenInput = tradeForm.elements.namedItem(name);
    const customInput = tradeForm.elements.namedItem(`${name}Custom`);
    customInput.addEventListener("input", () => {
        hiddenInput.value = customInput.value.trim();
        if(name==="strategy") tradeChecks.load();
        for (const option of optionList.querySelectorAll("[data-option-value]")) {
            option.setAttribute("aria-pressed", String(option.dataset.optionValue === "custom"));
        }
    });
});
document.querySelectorAll("[data-leverage-preset]").forEach((button) => {
    button.addEventListener("click", () => {
        tradeForm.elements.marginAmount.value = "";
        tradeForm.elements.leverage.value = button.dataset.leveragePreset;
        updateTradeResultFields();
    });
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
document.querySelectorAll("[data-export-format]").forEach((button) => {
    button.addEventListener("click", async () => {
        button.closest("details")?.removeAttribute("open");
        try {
            await exportTrades(button.dataset.exportFormat, button.hasAttribute("data-export-selected"));
        } catch (error) {
            const pageMessage = document.querySelector("#trade-page-message");
            pageMessage.textContent = error.message || "Trade dışa aktarılamadı.";
            pageMessage.classList.add("is-error");
        }
    });
});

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

    const offline=document.querySelector("#offline-auth");
    const retry=document.querySelector("#retry-auth");
    async function checkService(){
        retry.disabled=true;
        offline.hidden=false;
        const status=offline.querySelector("span");
        status.textContent=copy("Hesap servisi kontrol ediliyor…","Checking account service…");
        const buttons=document.querySelectorAll(".auth-panel button[type=submit]");
        buttons.forEach(b=>b.disabled=true);
        try{
            const health=await apiRequest("/api/health");
            if(!health.accountEncryptionConfigured)throw Error();
            buttons.forEach(b=>b.disabled=false);
            if(health.passwordResetEmailConfigured)offline.hidden=true;
            else{
                status.textContent=copy("E-posta servisi kapalı. Yeni kod veya sıfırlama bağlantısı gönderilemiyor.","Email is offline. Codes and reset links are unavailable.");
                for(const form of [registerForm,forgotRequestForm])form.querySelector("button[type=submit]").disabled=true;
            }
        }catch{
            status.textContent=copy("Hesap servisine ulaşılamıyor. Giriş ve kayıt geçici olarak kapalı. Kod veya bağlantı gönderilmedi.","Account service unavailable. Sign-in and registration are offline. No email was sent.");
        }finally{retry.disabled=false;}
    }
    retry.onclick=checkService;
    checkService();
    const resetToken = new URLSearchParams(location.hash.slice(1)).get("reset");
    if (resetToken) {
        document.querySelector("#reset-token").value = resetToken;
        forgotRequestForm.hidden=true;
        resetCodeSection.hidden = false;
        forgotPanel.querySelector(".auth-subtitle").hidden=true;
        showAuthTab("forgot");
        history.replaceState(null, "", `${location.pathname}${location.search}`);
        return;
    }

    document.querySelector('#login-code').addEventListener('paste',e=>{
        const digits=e.clipboardData.getData('text').replace(/\D/g,'');
        if(digits.length===6){e.preventDefault();e.target.value=digits;}
    });
    apiRequest("/api/auth/me").then(async (result) => {
        csrfToken = result.csrfToken;
        showUserDashboard(result.profile);
        await loadTrades();
    }).catch(() => {});
});
