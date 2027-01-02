import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { basename, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { calculateTradeMetrics, classifyTradeOutcome, tradeNeedsCalculationUpdate } from "../assets/js/trade-calculations.js";
import { createEmailVerificationCode, createTrustedDeviceToken, hashEmailVerificationCode, hashTrustedDeviceToken, verifyEmailVerificationCode } from "./login-security.mjs";
import sql from "mssql";
import nodemailer from "nodemailer";

const backendDirectory = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = process.env.TRADEOLOG_PUBLIC_ROOT || resolve(backendDirectory, "..");
const dataDirectory = join(backendDirectory, "data");
const packagesPath = join(dataDirectory, "packages.json");
const upcomingFeaturesPath = join(dataDirectory, "upcoming-features.json");
const upcomingMediaDirectory = join(dataDirectory, "upcoming-media");
const ordersPath = join(dataDirectory, "coffee-orders.json");
const usersPath = join(dataDirectory, "private-users.enc.json");
const databasePath = join(dataDirectory, "ledgerly.sqlite");
const mssqlInstance = process.env.MSSQL_INSTANCE?.trim();
await mkdir(dataDirectory, { recursive: true });
const database = new sql.ConnectionPool({
    server: process.env.MSSQL_SERVER?.trim() || "",
    ...(!mssqlInstance ? { port: Number(process.env.MSSQL_PORT || 1433) } : {}),
    database: process.env.MSSQL_DATABASE?.trim() || "",
    user: process.env.MSSQL_USER?.trim() || "",
    password: process.env.MSSQL_PASSWORD || "",
    options: {
        encrypt: process.env.MSSQL_ENCRYPT !== "false",
        trustServerCertificate: process.env.MSSQL_TRUST_SERVER_CERTIFICATE === "true",
        ...(mssqlInstance ? { instanceName: mssqlInstance } : {})
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
    connectionTimeout: 15_000,
    requestTimeout: 30_000
});
const endpoint = process.env.PORT || "3000";
const port = /^\d+$/.test(endpoint) ? Number(endpoint) : endpoint;
const baseUrl = (process.env.APP_BASE_URL || (typeof port === "number" ? `http://localhost:${port}` : "https://tradeolog.com.tr")).replace(/\/$/, "");
const termsVersion = "2026-11-01-v2";
const privacyVersion = "2026-11-01-v2";
const paymentTermsVersion = "2026-11-01-v2";
const sessionCookie = "ledgerly_admin";
const trustedDeviceCookie = "ledgerly_device";
const sessions = new Map();
const userSessions = new Map();
const loginChallenges = new Map();
const loginCodeLimits = new Map();
const loginAttempts = new Map();
const authAttempts = new Map();
const loginChallengeTtl = 5 * 60_000;
const trustedDeviceTtl = 30 * 24 * 60 * 60_000;
const maxLoginCodeAttempts = 5;
const maxLoginCodeSends = 3;
const loginCodeLimitWindow = 15 * 60_000;
const coffeeAmountOptions = new Set([1, 5, 10, 25, 50, 100, 200, 250, 500, 1000]);
const maxBodyBytes = 65_536;
const maxAttachmentRequestBytes = 8 * 1024 * 1024;
const maxAttachmentBytes = 2 * 1024 * 1024;
const maxUpcomingMediaBytes = 8 * 1024 * 1024;
const maxUpcomingMediaRequestBytes = 11 * 1024 * 1024;
const maxAttachmentsPerTrade = 4;
const scryptAsync = promisify(scrypt);
const encryptionKey = process.env.APP_ENCRYPTION_KEY ? Buffer.from(process.env.APP_ENCRYPTION_KEY, "base64") : null;
if (encryptionKey && encryptionKey.length !== 32) throw new Error("APP_ENCRYPTION_KEY must be a base64-encoded 32-byte value.");
const dekWrappingKey = encryptionKey ? createHmac("sha256", encryptionKey).update("ledgerly-dek-wrap-v1").digest() : null;
const emailIndexKey = encryptionKey ? createHmac("sha256", encryptionKey).update("ledgerly-email-index-v1").digest() : null;

const starterPlans = [
    { id: "starter-free", nameKey: "packageFree", descriptionKey: "packageFreeDescription", periodKey: "packageFreePeriod", price: 0, featured: false, featureKeys: ["packageFreeFeature1", "packageFreeFeature2", "packageFreeFeature3"] },
    { id: "starter-starter", nameKey: "packageStarter", descriptionKey: "packageStarterDescription", periodKey: "packageMonthly", price: 8, featured: false, featureKeys: ["packageStarterFeature1", "packageStarterFeature2", "packageStarterFeature3"] },
    { id: "starter-trader", nameKey: "packageTrader", descriptionKey: "packageTraderDescription", periodKey: "packageMonthly", price: 18, featured: true, featureKeys: ["packageTraderFeature1", "packageTraderFeature2", "packageTraderFeature3"] },
    { id: "starter-desk", nameKey: "packageDesk", descriptionKey: "packageDeskDescription", periodKey: "packageMonthly", price: 36, featured: false, featureKeys: ["packageDeskFeature1", "packageDeskFeature2", "packageDeskFeature3"] }
];

const starterUpcomingFeatures = [
    { id: "feature-risk-matrix", title: "Otomatik R/R & Pozisyon Risk Matrisi", titleKey: "pricingFeature1", symbol: "⚡" },
    { id: "feature-psychology-analytics", title: "5N1K Strateji & Psikoloji Analitiği", titleKey: "pricingFeature2", symbol: "🧠" },
    { id: "feature-multi-market", title: "Kripto, VIOP, Forex & BIST Çoklu Kasa", titleKey: "pricingFeature3", symbol: "📊" },
    { id: "feature-encrypted-storage", title: "AES-256-GCM ile şifreli veri saklama", titleKey: "pricingFeature4", symbol: "🔒" }
];

const upcomingMediaExtensions = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/webm": ".webm"
};

const mimeTypes = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ttf": "font/ttf",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".webm": "video/webm"
};

function sendJson(response, status, value) {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    response.end(JSON.stringify(value));
}

function parseCookies(request) {
    return Object.fromEntries((request.headers.cookie || "").split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
        const separator = part.indexOf("=");
        return [part.slice(0, separator), decodeURIComponent(part.slice(separator + 1))];
    }));
}

function isAdmin(request) {
    const token = parseCookies(request)[sessionCookie];
    const expiresAt = token && sessions.get(token);
    if (!expiresAt || expiresAt <= Date.now()) {
        if (token) sessions.delete(token);
        return false;
    }
    return true;
}

function encryptionConfigured() {
    return Boolean(encryptionKey && dekWrappingKey && emailIndexKey);
}

function mailUnavailable(response, registered = false) {
    return sendJson(response, 503, { code: registered ? "REGISTRATION_MAIL_FAILED" : "MAIL_UNAVAILABLE",
        error: "E-posta gönderilemedi. Biraz sonra tekrar dene." });
}

function passwordResetMailConfigured() {
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
    return Boolean(
        process.env.SMTP_HOST?.trim()
        && (process.env.SMTP_FROM?.trim() || user?.trim())
        && ((user && password) || (!user && !password))
    );
}

async function deliverPasswordResetEmail(email, token, language, name) {
    const resetPage = new URL("/pages/account.html", baseUrl);
    resetPage.hash = new URLSearchParams({ reset: token }).toString();
    return deliverAccountEmail(email, "passwordReset", language, { resetUrl: resetPage.href, name });
}

const accountEmailContent = {
    tr: {
        brand: "Kişisel trading günlüğün",
        greeting: (name) => `Merhaba ${name},`,
        welcomeSubject: "Ledgerly hesabın hazır",
        welcomeTitle: "Ledgerly'ye hoş geldin",
        welcomeBody: "Hesabın oluşturuldu. Artık işlem günlüğünü güvenli kişisel alanında tutabilirsin.",
        loginSubject: "Ledgerly hesabına yeni giriş",
        loginTitle: "Yeni bir giriş yapıldı",
        loginBody: "Ledgerly hesabına yeni bir giriş yapıldı. Bu giriş sana ait değilse hesabını güvene almak için şifreni hemen değiştir.",
        loginCodeSubject: "Ledgerly giriş doğrulama kodun",
        loginCodeTitle: "Giriş kodun",
        loginCodeBody: "Girişini tamamlamak için bu tek kullanımlık kodu kullan. Kod 5 dakika geçerlidir; kimseyle paylaşma.",
        resetSubject: "Ledgerly şifre sıfırlama bağlantısı",
        resetTitle: "Şifreni güvenle yenile",
        resetBody: "Şifreni yenilemek için aşağıdaki bağlantıyı kullan. Bağlantı 30 dakika geçerlidir ve yalnızca bir kez kullanılabilir.",
        resetButton: "Şifremi yenile",
        changedSubject: "Ledgerly şifren güncellendi",
        changedTitle: "Şifren güncellendi",
        changedBody: "Ledgerly hesabının şifresi başarıyla değiştirildi. Bu değişikliği sen yapmadıysan hemen bizimle iletişime geç.",
        button: "Ledgerly hesabını aç",
        safety: "Bu işlemi sen yapmadıysan bu e-postayı yok sayabilir ve hesabının şifresini değiştirebilirsin.",
        footer: "Bu otomatik bir güvenlik bildirimidir. Bu e-postaya yanıt verme."
    },
    en: {
        brand: "Your personal trading journal",
        greeting: (name) => `Hello ${name},`,
        welcomeSubject: "Your Ledgerly account is ready",
        welcomeTitle: "Welcome to Ledgerly",
        welcomeBody: "Your account has been created. You can now keep your trading journal in your private space.",
        loginSubject: "New sign-in to your Ledgerly account",
        loginTitle: "A new sign-in was detected",
        loginBody: "A new sign-in to your Ledgerly account was completed. If this was not you, change your password immediately to secure your account.",
        loginCodeSubject: "Your Ledgerly sign-in code",
        loginCodeTitle: "Your sign-in code",
        loginCodeBody: "Use this one-time code to finish signing in. It expires in 5 minutes. Never share it.",
        resetSubject: "Your Ledgerly password reset link",
        resetTitle: "Reset your password securely",
        resetBody: "Use the link below to choose a new password. This link expires in 30 minutes and can only be used once.",
        resetButton: "Reset my password",
        changedSubject: "Your Ledgerly password was changed",
        changedTitle: "Your password was changed",
        changedBody: "The password for your Ledgerly account was successfully changed. If you did not make this change, contact us immediately.",
        button: "Open your Ledgerly account",
        safety: "If you did not request this, ignore this email and consider changing your account password.",
        footer: "This is an automated security notice. Please do not reply."
    },
    fr: {
        brand: "Votre journal de trading personnel",
        greeting: (name) => `Bonjour ${name},`,
        welcomeSubject: "Votre compte Ledgerly est prêt",
        welcomeTitle: "Bienvenue sur Ledgerly",
        welcomeBody: "Votre compte a été créé. Vous pouvez maintenant tenir votre journal de trading dans votre espace privé.",
        loginSubject: "Nouvelle connexion à votre compte Ledgerly",
        loginTitle: "Une nouvelle connexion a été détectée",
        loginBody: "Une nouvelle connexion à votre compte Ledgerly a eu lieu. Si ce n'était pas vous, changez immédiatement votre mot de passe.",
        loginCodeSubject: "Votre code de connexion Ledgerly",
        loginCodeTitle: "Votre code de connexion",
        loginCodeBody: "Utilisez ce code à usage unique pour terminer la connexion. Il expire dans 5 minutes. Ne le partagez jamais.",
        resetSubject: "Lien de réinitialisation du mot de passe Ledgerly",
        resetTitle: "Réinitialisez votre mot de passe en sécurité",
        resetBody: "Utilisez le lien ci-dessous pour choisir un nouveau mot de passe. Il expire dans 30 minutes et ne peut être utilisé qu'une fois.",
        resetButton: "Réinitialiser mon mot de passe",
        changedSubject: "Votre mot de passe Ledgerly a été modifié",
        changedTitle: "Votre mot de passe a été modifié",
        changedBody: "Le mot de passe de votre compte Ledgerly a été modifié. Si vous n'êtes pas à l'origine de ce changement, contactez-nous immédiatement.",
        button: "Ouvrir votre compte Ledgerly",
        safety: "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail et pensez à modifier votre mot de passe.",
        footer: "Ceci est une notification de sécurité automatique. Merci de ne pas répondre."
    },
    es: {
        brand: "Tu diario personal de trading",
        greeting: (name) => `Hola ${name}:`,
        welcomeSubject: "Tu cuenta de Ledgerly está lista",
        welcomeTitle: "Te damos la bienvenida a Ledgerly",
        welcomeBody: "Tu cuenta se ha creado. Ya puedes guardar tu diario de trading en tu espacio privado.",
        loginSubject: "Nuevo inicio de sesión en Ledgerly",
        loginTitle: "Se detectó un nuevo inicio de sesión",
        loginBody: "Se ha iniciado sesión en tu cuenta de Ledgerly. Si no has sido tú, cambia la contraseña inmediatamente para proteger la cuenta.",
        loginCodeSubject: "Tu código de acceso a Ledgerly",
        loginCodeTitle: "Tu código de acceso",
        loginCodeBody: "Usa este código de un solo uso para completar el inicio de sesión. Caduca en 5 minutos. No lo compartas.",
        resetSubject: "Enlace para restablecer tu contraseña de Ledgerly",
        resetTitle: "Restablece tu contraseña de forma segura",
        resetBody: "Usa el enlace siguiente para elegir una contraseña nueva. Caduca en 30 minutos y solo se puede usar una vez.",
        resetButton: "Restablecer mi contraseña",
        changedSubject: "Se cambió tu contraseña de Ledgerly",
        changedTitle: "Se cambió tu contraseña",
        changedBody: "La contraseña de tu cuenta de Ledgerly se cambió correctamente. Si no realizaste este cambio, ponte en contacto con nosotros inmediatamente.",
        button: "Abrir tu cuenta de Ledgerly",
        safety: "Si no solicitaste esta acción, ignora este correo y considera cambiar la contraseña de tu cuenta.",
        footer: "Este es un aviso de seguridad automático. No respondas a este correo."
    },
    de: {
        brand: "Dein persönliches Trading-Tagebuch",
        greeting: (name) => `Hallo ${name},`,
        welcomeSubject: "Dein Ledgerly-Konto ist bereit",
        welcomeTitle: "Willkommen bei Ledgerly",
        welcomeBody: "Dein Konto wurde erstellt. Ab jetzt kannst du dein Trading-Tagebuch in deinem privaten Bereich führen.",
        loginSubject: "Neue Anmeldung bei deinem Ledgerly-Konto",
        loginTitle: "Eine neue Anmeldung wurde erkannt",
        loginBody: "Bei deinem Ledgerly-Konto wurde eine neue Anmeldung durchgeführt. Falls du das nicht warst, ändere sofort dein Passwort.",
        loginCodeSubject: "Dein Ledgerly-Anmeldecode",
        loginCodeTitle: "Dein Anmeldecode",
        loginCodeBody: "Verwende diesen einmaligen Code, um die Anmeldung abzuschließen. Er läuft in 5 Minuten ab. Teile ihn niemals.",
        resetSubject: "Dein Ledgerly-Link zum Zurücksetzen des Passworts",
        resetTitle: "Setze dein Passwort sicher zurück",
        resetBody: "Über den folgenden Link kannst du ein neues Passwort festlegen. Der Link läuft in 30 Minuten ab und kann nur einmal verwendet werden.",
        resetButton: "Passwort zurücksetzen",
        changedSubject: "Dein Ledgerly-Passwort wurde geändert",
        changedTitle: "Dein Passwort wurde geändert",
        changedBody: "Das Passwort für dein Ledgerly-Konto wurde erfolgreich geändert. Falls du das nicht warst, kontaktiere uns bitte sofort.",
        button: "Ledgerly-Konto öffnen",
        safety: "Falls du diese Aktion nicht angefordert hast, ignoriere diese E-Mail und ändere gegebenenfalls dein Kontopasswort.",
        footer: "Dies ist eine automatische Sicherheitsbenachrichtigung. Bitte antworte nicht."
    }
};

function escapeEmailHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[character]);
}

async function deliverAccountEmail(email, type, language, { name = "", resetUrl = "", code = "" } = {}) {
    const port = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid TCP port.");
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
    const content = accountEmailContent[language] || accountEmailContent.tr;
    const isReset = type === "passwordReset";
    const isLoginCode = type === "loginCode";
    const subject = isReset ? content.resetSubject
        : type === "welcome" ? content.welcomeSubject
            : type === "login" ? content.loginSubject
                : isLoginCode ? content.loginCodeSubject
                    : content.changedSubject;
    const title = isReset ? content.resetTitle
        : type === "welcome" ? content.welcomeTitle
            : type === "login" ? content.loginTitle
                : isLoginCode ? content.loginCodeTitle
                    : content.changedTitle;
    const body = isReset ? content.resetBody
        : type === "welcome" ? content.welcomeBody
            : type === "login" ? content.loginBody
                : isLoginCode ? content.loginCodeBody
                    : content.changedBody;
    const button = isReset ? content.resetButton : content.button;
    const targetUrl = isReset ? resetUrl : new URL("/pages/account.html", baseUrl).href;
    const greeting = content.greeting(name || email);
    const safeTitle = escapeEmailHtml(title);
    const safeGreeting = escapeEmailHtml(greeting);
    const safeBody = escapeEmailHtml(body);
    const safeButton = escapeEmailHtml(button);
    const safeUrl = escapeEmailHtml(targetUrl);
    const safeBrand = escapeEmailHtml(content.brand);
    const safeCode = escapeEmailHtml(code);
    const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST.trim(),
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
        port,
        secure: process.env.SMTP_SECURE === "true" || (process.env.SMTP_SECURE !== "false" && port === 465),
        ...(user && password ? { auth: { user, pass: password } } : {})
    });
    const from = process.env.SMTP_FROM?.trim() || user;
    try {
        const result = await transport.sendMail({
            from,
            to: email,
            subject,
            text: isLoginCode
                ? `${greeting}\n\n${title}\n\n${code}\n\n${body}\n\n${content.footer}`
                : `${greeting}\n\n${title}\n\n${body}\n\n${button}: ${targetUrl}\n\n${content.safety}\n\n${content.footer}`,
            html: `<!doctype html><html lang="${language}"><body style="margin:0;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:#17221e"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f5;padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #e3e9e5;border-radius:16px;overflow:hidden"><tr><td style="padding:26px 32px;border-bottom:1px solid #e8ede9"><div style="font-size:21px;font-weight:700;letter-spacing:-.5px"><span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:8px;background:#163e32;color:#fff;font-size:17px;margin-right:8px">L</span>ledgerly<span style="color:#4d9d78">.</span></div><div style="padding:8px 0 0 38px;color:#77827c;font-size:12px">${safeBrand}</div></td></tr><tr><td style="padding:32px"><p style="margin:0 0 18px;color:#55625a;font-size:14px">${safeGreeting}</p><h1 style="margin:0 0 14px;font-size:23px;line-height:1.3">${safeTitle}</h1><p style="margin:0 0 24px;color:#536159;font-size:15px;line-height:1.7">${safeBody}</p>${isLoginCode ? `<p style="margin:0 0 24px;padding:16px;border-radius:9px;background:#f4f6f5;color:#163e32;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px">${safeCode}</p>` : `<p style="margin:0 0 24px"><a href="${safeUrl}" style="display:inline-block;padding:13px 20px;border-radius:9px;background:#163e32;color:#fff;text-decoration:none;font-weight:700;font-size:14px">${safeButton}</a></p>`}${isReset ? `<p style="margin:0 0 18px;color:#68756e;font-size:12px;line-height:1.6">${escapeEmailHtml(content.safety)}</p>` : ""}<p style="margin:0;color:#7b867f;font-size:12px;line-height:1.6">${escapeEmailHtml(content.footer)}</p></td></tr><tr><td style="padding:18px 32px;background:#f8faf8;color:#8a948e;font-size:11px">Ledgerly · ${safeBrand}</td></tr></table></td></tr></table></body></html>`
        });
        if (!result.accepted?.length) throw new Error("SMTP recipient rejected");
        console.info("Account email accepted by SMTP server", { type, responseCode: result.responseCode, messageId: result.messageId });
    } finally {
        transport.close();
    }
}

async function sendAccountNotification(email, type, language, details = {}) {
    try {
        await deliverAccountEmail(email, type, language, details);
    } catch (error) {
        console.error("Account notification email delivery failed", { type, code: error.code || "SMTP_ERROR", message: error.message });
    }
}

function encryptJson(value, key, associatedData) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(associatedData));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") };
}

function decryptJson(value, key, associatedData) {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(value.iv, "base64"));
    decipher.setAAD(Buffer.from(associatedData));
    decipher.setAuthTag(Buffer.from(value.tag, "base64"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(value.data, "base64")), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8"));
}

function emailLookup(email) {
    return createHmac("sha256", emailIndexKey).update(email.trim().toLowerCase()).digest("hex");
}

function userDatabaseKey(userId, purpose) {
    return `${userId}:${purpose}:v1`;
}

function readUserVault(userRecord) {
    const userDek = decryptJson(userRecord.wrappedDek, dekWrappingKey, userDatabaseKey(userRecord.id, "dek"));
    return { userDek: Buffer.from(userDek.key, "base64"), vault: decryptJson(userRecord.vault, Buffer.from(userDek.key, "base64"), userDatabaseKey(userRecord.id, "vault")) };
}

function userRecordFromRow(row) {
    if (!row) return null;
    return {
        id: row.id,
        emailIndex: row.email_index,
        passwordSalt: row.password_salt,
        passwordHash: row.password_hash,
        wrappedDek: JSON.parse(row.wrapped_dek),
        vault: JSON.parse(row.vault),
        createdAt: row.created_at
    };
}

async function query(statement, values = {}, executor = database) {
    const request = executor.request();
    for (const [name, value] of Object.entries(values)) {
        request.input(name, value instanceof Uint8Array ? Buffer.from(value) : value);
    }
    return request.query(statement);
}

async function initializeDatabase() {
    await database.connect();
    await database.request().query(`
        IF OBJECT_ID(N'dbo.users', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.users (
                id NVARCHAR(36) NOT NULL PRIMARY KEY,
                email_index CHAR(64) NOT NULL UNIQUE,
                password_salt NVARCHAR(128) NOT NULL,
                password_hash NVARCHAR(128) NOT NULL,
                wrapped_dek NVARCHAR(MAX) NOT NULL,
                vault NVARCHAR(MAX) NOT NULL,
                created_at NVARCHAR(40) NOT NULL,
                updated_at NVARCHAR(40) NOT NULL
            );
        END;
        IF OBJECT_ID(N'dbo.trades', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.trades (
                id NVARCHAR(36) NOT NULL,
                user_id NVARCHAR(36) NOT NULL,
                payload NVARCHAR(MAX) NOT NULL,
                created_at NVARCHAR(40) NOT NULL,
                updated_at NVARCHAR(40) NOT NULL,
                CONSTRAINT PK_trades PRIMARY KEY (user_id, id),
                CONSTRAINT FK_trades_users FOREIGN KEY (user_id) REFERENCES dbo.users(id) ON DELETE CASCADE
            );
        END;
        IF OBJECT_ID(N'dbo.password_reset_tokens', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.password_reset_tokens (
                token_hash CHAR(64) NOT NULL PRIMARY KEY,
                user_id NVARCHAR(36) NOT NULL,
                expires_at DATETIME2 NOT NULL,
                created_at NVARCHAR(40) NOT NULL,
                CONSTRAINT FK_password_reset_tokens_users FOREIGN KEY (user_id)
                    REFERENCES dbo.users(id) ON DELETE CASCADE
            );
        END;
        IF OBJECT_ID(N'dbo.trusted_devices', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.trusted_devices (
                token_hash CHAR(64) NOT NULL PRIMARY KEY,
                user_id NVARCHAR(36) NOT NULL,
                expires_at DATETIME2 NOT NULL,
                created_at DATETIME2 NOT NULL,
                last_used_at DATETIME2 NOT NULL,
                CONSTRAINT FK_trusted_devices_users FOREIGN KEY (user_id)
                    REFERENCES dbo.users(id) ON DELETE CASCADE
            );
            CREATE INDEX IX_trusted_devices_user_id ON dbo.trusted_devices(user_id);
        END;
        IF OBJECT_ID(N'dbo.trade_attachments', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.trade_attachments (
                id NVARCHAR(36) NOT NULL,
                user_id NVARCHAR(36) NOT NULL,
                trade_id NVARCHAR(36) NOT NULL,
                filename NVARCHAR(MAX) NOT NULL,
                mime_type NVARCHAR(100) NOT NULL,
                payload VARBINARY(MAX) NOT NULL,
                created_at NVARCHAR(40) NOT NULL,
                CONSTRAINT PK_trade_attachments PRIMARY KEY (user_id, trade_id, id),
                CONSTRAINT FK_trade_attachments_trades FOREIGN KEY (user_id, trade_id)
                    REFERENCES dbo.trades(user_id, id) ON DELETE CASCADE
            );
        END;
        IF OBJECT_ID(N'dbo.schema_metadata', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.schema_metadata (
                [key] NVARCHAR(100) NOT NULL PRIMARY KEY,
                [value] NVARCHAR(200) NOT NULL
            );
        END;
    `);
}

async function findUserById(id, executor = database) {
    const result = await query("SELECT * FROM dbo.users WHERE id = @id", { id }, executor);
    return userRecordFromRow(result.recordset[0]);
}

async function findUserByEmailIndex(emailIndex, executor = database) {
    const result = await query("SELECT * FROM dbo.users WHERE email_index = @emailIndex", { emailIndex }, executor);
    return userRecordFromRow(result.recordset[0]);
}

async function insertUserRecord(record, executor = database) {
    await query(`
        INSERT INTO dbo.users (id, email_index, password_salt, password_hash, wrapped_dek, vault, created_at, updated_at)
        VALUES (@id, @emailIndex, @passwordSalt, @passwordHash, @wrappedDek, @vault, @createdAt, @createdAt)
    `, {
        id: record.id,
        emailIndex: record.emailIndex,
        passwordSalt: record.passwordSalt,
        passwordHash: record.passwordHash,
        wrappedDek: JSON.stringify(record.wrappedDek),
        vault: JSON.stringify(record.vault),
        createdAt: record.createdAt
    }, executor);
}

function userTradeAssociatedData(userId, tradeId) {
    return userDatabaseKey(userId, `trade:${tradeId}`);
}

function attachmentAssociatedData(userId, tradeId, attachmentId) {
    return userDatabaseKey(userId, `attachment:${tradeId}:${attachmentId}`);
}

function attachmentNameAssociatedData(userId, tradeId, attachmentId) {
    return userDatabaseKey(userId, `attachment-name:${tradeId}:${attachmentId}`);
}

function encryptBuffer(value, key, associatedData) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(associatedData));
    const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

function decryptBuffer(value, key, associatedData) {
    const iv = value.subarray(0, 12);
    const tag = value.subarray(12, 28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(associatedData));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]);
}

async function readUserTrades(userId, userDek, executor = database) {
    const tradesResult = await query("SELECT * FROM dbo.trades WHERE user_id = @userId ORDER BY created_at DESC", { userId }, executor);
    const attachmentsResult = await query("SELECT * FROM dbo.trade_attachments WHERE user_id = @userId ORDER BY created_at", { userId }, executor);
    const rows = tradesResult.recordset;
    const attachmentRows = attachmentsResult.recordset;
    const attachmentsByTrade = new Map();
    for (const row of attachmentRows) {
        const attachment = {
            id: row.id,
            name: decryptJson(JSON.parse(row.filename), userDek, attachmentNameAssociatedData(userId, row.trade_id, row.id)).name,
            mimeType: row.mime_type,
            url: `/api/trades/${encodeURIComponent(row.trade_id)}/attachments/${encodeURIComponent(row.id)}`
        };
        const attachments = attachmentsByTrade.get(row.trade_id) || [];
        attachments.push(attachment);
        attachmentsByTrade.set(row.trade_id, attachments);
    }
    return rows.map((row) => ({
        ...decryptJson(JSON.parse(row.payload), userDek, userTradeAssociatedData(userId, row.id)),
        attachments: attachmentsByTrade.get(row.id) || []
    }));
}

async function withDatabaseTransaction(operation) {
    const transaction = new sql.Transaction(database);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
        const result = await operation(transaction);
        await transaction.commit();
        return result;
    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            console.error("SQL Server transaction rollback failed", { code: rollbackError.code || "SQL_ROLLBACK_ERROR" });
        }
        throw error;
    }
}

async function storePasswordResetToken(userId, tokenHash, expiresAt) {
    await withDatabaseTransaction(async (transaction) => {
        await query("DELETE FROM dbo.password_reset_tokens WHERE user_id = @userId", { userId }, transaction);
        await query(`
            INSERT INTO dbo.password_reset_tokens (token_hash, user_id, expires_at, created_at)
            VALUES (@tokenHash, @userId, @expiresAt, @createdAt)
        `, {
            tokenHash,
            userId,
            expiresAt,
            createdAt: new Date().toISOString()
        }, transaction);
    });
}

async function deletePasswordResetToken(tokenHash) {
    await query("DELETE FROM dbo.password_reset_tokens WHERE token_hash = @tokenHash", { tokenHash });
}

async function consumePasswordResetToken(tokenHash, passwordSalt, passwordHash) {
    return withDatabaseTransaction(async (transaction) => {
        const tokenResult = await query(`
            SELECT user_id FROM dbo.password_reset_tokens WITH (UPDLOCK, ROWLOCK)
            WHERE token_hash = @tokenHash AND expires_at > SYSUTCDATETIME()
        `, { tokenHash }, transaction);
        const resetData = tokenResult.recordset[0];
        if (!resetData) return false;
        const updateResult = await query(`
            UPDATE dbo.users
            SET password_salt = @passwordSalt, password_hash = @passwordHash, updated_at = @updatedAt
            WHERE id = @userId
        `, {
            passwordSalt,
            passwordHash,
            updatedAt: new Date().toISOString(),
            userId: resetData.user_id
        }, transaction);
        await query("DELETE FROM dbo.password_reset_tokens WHERE token_hash = @tokenHash", { tokenHash }, transaction);
        await query("DELETE FROM dbo.trusted_devices WHERE user_id = @userId", { userId: resetData.user_id }, transaction);
        return updateResult.rowsAffected[0] > 0 ? resetData.user_id : false;
    });
}

function currentUser(request) {
    const token = parseCookies(request).ledgerly_user;
    const session = token && userSessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
        if (token) userSessions.delete(token);
        return null;
    }
    return { token, ...session };
}

function takeLoginCodeSendSlot(userId, address) {
    const now = Date.now();
    for (const [key, limit] of loginCodeLimits) {
        if (limit.resetAt <= now) loginCodeLimits.delete(key);
    }
    const keys = [`ip:${address}`, `user:${userId}`];
    if (keys.some((key) => (loginCodeLimits.get(key)?.count || 0) >= maxLoginCodeSends)) return false;
    for (const key of keys) {
        const limit = loginCodeLimits.get(key) || { count: 0, resetAt: now + loginCodeLimitWindow };
        limit.count += 1;
        loginCodeLimits.set(key, limit);
    }
    return true;
}

function maskEmail(email) {
    const [local = "", domain = ""] = email.split("@");
    const visible = local.slice(0, 1);
    return `${visible}${"*".repeat(Math.max(2, local.length - 1))}@${domain}`;
}

function clearLoginChallengesForUser(userId) {
    for (const [challengeId, challenge] of loginChallenges) {
        if (challenge.userId === userId) loginChallenges.delete(challengeId);
    }
}

async function issueLoginChallenge({ userId, email, name, language, address }) {
    if (!takeLoginCodeSendSlot(userId, address)) return null;
    const code = createEmailVerificationCode();
    const challengeId = randomBytes(32).toString("base64url");
    await deliverAccountEmail(email, "loginCode", language, { name, code });
    for (const [id, challenge] of loginChallenges) {
        if (challenge.expiresAt <= Date.now()) loginChallenges.delete(id);
    }
    clearLoginChallengesForUser(userId);
    loginChallenges.set(challengeId, {
        userId,
        email,
        name,
        language,
        codeHash: hashEmailVerificationCode(code),
        expiresAt: Date.now() + loginChallengeTtl,
        attempts: 0
    });
    return { challengeId, emailHint: maskEmail(email) };
}

async function trustedDeviceIsValid(request, userId) {
    const token = parseCookies(request)[trustedDeviceCookie];
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
    const tokenHash = hashTrustedDeviceToken(token);
    const result = await query("SELECT expires_at FROM dbo.trusted_devices WHERE token_hash = @tokenHash AND user_id = @userId", { tokenHash, userId });
    const row = result.recordset[0];
    if (!row) return false;
    if (new Date(row.expires_at).getTime() <= Date.now()) {
        await query("DELETE FROM dbo.trusted_devices WHERE token_hash = @tokenHash", { tokenHash });
        return false;
    }
    await query("UPDATE dbo.trusted_devices SET last_used_at = @lastUsedAt WHERE token_hash = @tokenHash", {
        tokenHash,
        lastUsedAt: new Date()
    });
    return true;
}

async function rememberTrustedDevice(userId) {
    const token = createTrustedDeviceToken();
    const now = new Date();
    await query(`
        INSERT INTO dbo.trusted_devices (token_hash, user_id, expires_at, created_at, last_used_at)
        VALUES (@tokenHash, @userId, @expiresAt, @createdAt, @lastUsedAt)
    `, {
        tokenHash: hashTrustedDeviceToken(token),
        userId,
        expiresAt: new Date(now.getTime() + trustedDeviceTtl),
        createdAt: now,
        lastUsedAt: now
    });
    return token;
}

function completeUserLogin(request, response, record, { deviceToken, clearDevice = false } = {}) {
    const token = randomBytes(32).toString("base64url");
    const csrfToken = randomBytes(24).toString("base64url");
    userSessions.set(token, { userId: record.id, csrfToken, expiresAt: Date.now() + 7 * 24 * 60 * 60_000 });
    const secureCookie = secureCookieAttribute(request);
    const cookies = [`ledgerly_user=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secureCookie}`];
    if (deviceToken) cookies.push(`${trustedDeviceCookie}=${deviceToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secureCookie}`);
    else if (clearDevice) cookies.push(`${trustedDeviceCookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`);
    const { vault } = readUserVault(record);
    response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "set-cookie": cookies,
        "cache-control": "no-store"
    });
    response.end(JSON.stringify({
        csrfToken,
        profile: { id: record.id, name: vault.name, email: vault.email, phone: vault.phone, language: vault.language, preferences: vault.preferences }
    }));
    void sendAccountNotification(vault.email, "login", vault.language, { name: vault.name });
}

function userCsrfValid(request, response, session) {
    if (!hasExpectedOrigin(request, response, baseUrl)) return false;
    const supplied = request.headers["x-csrf-token"] || "";
    if (!timingSafeTextEqual(supplied, session.csrfToken)) {
        sendJson(response, 403, { error: "İstek doğrulaması başarısız." });
        return false;
    }
    return true;
}

async function mutateUserVault(userId, updater, attachmentUpdate) {
    return withDatabaseTransaction(async (transaction) => {
        const record = await findUserById(userId, transaction);
        if (!record) return null;
        const { userDek, vault } = readUserVault(record);
        vault.trades = await readUserTrades(userId, userDek, transaction);
        const result = updater(vault);
        const trades = Array.isArray(vault.trades) ? vault.trades : [];
        const savedProfile = { ...vault };
        delete savedProfile.trades;
        await query("UPDATE dbo.users SET vault = @vault, updated_at = @updatedAt WHERE id = @userId", {
            vault: JSON.stringify(encryptJson(savedProfile, userDek, userDatabaseKey(userId, "vault"))),
            updatedAt: new Date().toISOString(),
            userId
        }, transaction);

        const existingResult = await query("SELECT id FROM dbo.trades WHERE user_id = @userId", { userId }, transaction);
        const tradeIds = new Set(trades.map((trade) => trade.id));
        for (const row of existingResult.recordset) {
            if (!tradeIds.has(row.id)) await query("DELETE FROM dbo.trades WHERE user_id = @userId AND id = @id", { userId, id: row.id }, transaction);
        }
        for (const trade of trades) {
            const { attachments, ...payload } = trade;
            await query(`
                MERGE dbo.trades WITH (HOLDLOCK) AS target
                USING (SELECT @id AS id, @userId AS user_id) AS source
                ON target.user_id = source.user_id AND target.id = source.id
                WHEN MATCHED THEN UPDATE SET payload = @payload, updated_at = @updatedAt
                WHEN NOT MATCHED THEN INSERT (id, user_id, payload, created_at, updated_at)
                    VALUES (@id, @userId, @payload, @createdAt, @updatedAt);
            `, {
                id: trade.id,
                userId,
                payload: JSON.stringify(encryptJson(payload, userDek, userTradeAssociatedData(userId, trade.id))),
                createdAt: trade.createdAt,
                updatedAt: trade.updatedAt
            }, transaction);
        }
        if (attachmentUpdate) await attachmentUpdate(userDek, trades, transaction);
        return result;
    });
}

async function readUserProfile(session) {
    const record = await findUserById(session.userId);
    if (!record) return null;
    const user = readUserVault(record);
    user.vault.trades = await readUserTrades(session.userId, user.userDek);
    return { record, ...user };
}

function validateTrade(input, id, existing = {}) {
    const allowedMarkets = new Set(["forex", "crypto_spot", "crypto_futures", "bist", "viop", "us_stocks", "commodities", "indices", "options", "other"]);
    const allowedSides = new Set(["long", "short"]);
    const allowedExitReasons = new Set(["", "take_profit", "stop_loss", "breakeven", "manual", "liquidation", "partial"]);
    const stringField = (key, max, fallback = "") => typeof input[key] === "string" ? input[key].trim().slice(0, max) : fallback;
    const numberField = (key) => input[key] === "" || input[key] === null || input[key] === undefined ? null : Number(input[key]);
    const market = stringField("market", 40);
    const side = stringField("side", 10);
    const symbol = stringField("symbol", 40).toUpperCase();
    const entryPrice = numberField("entryPrice");
    const quantity = numberField("quantity");
    const contractSize = numberField("contractSize");
    if (!allowedMarkets.has(market) || !allowedSides.has(side) || !symbol || !Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(quantity) || quantity <= 0) return null;
    if (input.contractSize !== undefined && input.contractSize !== null && input.contractSize !== "" && (!Number.isFinite(contractSize) || contractSize <= 0)) return null;
    if (!allowedExitReasons.has(stringField("exitReason", 40))) return null;
    const numeric = ["exitPrice", "stopLoss", "takeProfit", "breakEvenAt", "contractSize", "leverage", "marginAmount", "riskPercent", "fees", "funding"];
    const result = { ...existing, id, market, symbol, side, entryPrice, quantity };
    numeric.forEach((key) => {
        if (key === "contractSize" && input[key] === undefined) return;
        const value = numberField(key);
        result[key] = value !== null && Number.isFinite(value) ? value : null;
    });
    const text = ["openedAt", "closedAt", "orderType", "timeframe", "strategy", "setupType", "entryReason", "confluences", "marketContext", "exitReason", "exitNotes", "session", "moodBefore", "moodAfter", "notes", "currency"];
    const textLimits = { entryReason: 3000, confluences: 2000, marketContext: 2000, exitNotes: 2000, notes: 4000 };
    text.forEach((key) => { result[key] = stringField(key, textLimits[key] || 120, existing[key] || ""); });
    if (input.checks !== undefined) {
        if (!Array.isArray(input.checks) || input.checks.length > 30 ||
            input.checks.some(i => typeof i?.label !== "string" || !i.label.trim() || i.label.length > 48 || typeof i.checked !== "boolean")) return null;
        result.checks = input.checks.map(i => ({label:i.label.trim(), checked:i.checked}));
    }
    result.followedPlan = Boolean(input.followedPlan);
    result.breakEvenMoved = Boolean(input.breakEvenMoved);
    result.outcome = new Set(["open", "win", "loss", "breakeven", "partial"]).has(input.outcome) ? input.outcome : "open";
    result.updatedAt = new Date().toISOString();
    result.createdAt = existing.createdAt || new Date().toISOString();
    const classification = classifyTradeOutcome(result);
    if (classification) Object.assign(result, classification);
    else if (result.exitPrice === null) result.outcome = "open";
    Object.assign(result, calculateTradeMetrics(result));
    return result;
}

function parseTradeAttachments(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > maxAttachmentsPerTrade) return null;
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const files = [];
    let totalBytes = 0;
    for (const item of value) {
        if (!item || typeof item !== "object" || typeof item.name !== "string" || typeof item.mimeType !== "string" || typeof item.data !== "string") return null;
        if (!allowedTypes.has(item.mimeType) || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data) || item.data.length % 4 !== 0) return null;
        const content = Buffer.from(item.data, "base64");
        if (!content.length || content.length > maxAttachmentBytes || content.toString("base64") !== item.data) return null;
        const isJpeg = item.mimeType === "image/jpeg" && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff;
        const isPng = item.mimeType === "image/png" && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        const isWebp = item.mimeType === "image/webp" && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP";
        if (!isJpeg && !isPng && !isWebp) return null;
        totalBytes += content.length;
        if (totalBytes > 5 * 1024 * 1024) return null;
        files.push({
            id: randomUUID(),
            name: basename(item.name).replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120) || "trade-screenshot",
            mimeType: item.mimeType,
            content
        });
    }
    return files;
}

async function updateTradeAttachments(userId, tradeId, userDek, files, keepIds, transaction) {
    if (!Array.isArray(keepIds) || keepIds.length > maxAttachmentsPerTrade || keepIds.some((id) => typeof id !== "string")) return false;
    const currentResult = await query("SELECT id FROM dbo.trade_attachments WHERE user_id = @userId AND trade_id = @tradeId", { userId, tradeId }, transaction);
    const currentRows = currentResult.recordset;
    const currentIds = new Set(currentRows.map((row) => row.id));
    if (keepIds.some((id) => !currentIds.has(id)) || new Set(keepIds).size !== keepIds.length) return false;
    if (keepIds.length + files.length > maxAttachmentsPerTrade) return false;
    const retainedIds = new Set(keepIds);
    for (const row of currentRows) {
        if (!retainedIds.has(row.id)) {
            await query("DELETE FROM dbo.trade_attachments WHERE user_id = @userId AND trade_id = @tradeId AND id = @id", {
                userId,
                tradeId,
                id: row.id
            }, transaction);
        }
    }
    const createdAt = new Date().toISOString();
    for (const file of files) {
        await query(`
            INSERT INTO dbo.trade_attachments (id, user_id, trade_id, filename, mime_type, payload, created_at)
            VALUES (@id, @userId, @tradeId, @filename, @mimeType, @payload, @createdAt)
        `, {
            id: file.id,
            userId,
            tradeId,
            filename: JSON.stringify(encryptJson({ name: file.name }, userDek, attachmentNameAssociatedData(userId, tradeId, file.id))),
            mimeType: file.mimeType,
            payload: encryptBuffer(file.content, userDek, attachmentAssociatedData(userId, tradeId, file.id)),
            createdAt
        }, transaction);
    }
    return true;
}

function timingSafeTextEqual(first, second) {
    const firstBuffer = Buffer.from(first);
    const secondBuffer = Buffer.from(second);
    return firstBuffer.length === secondBuffer.length && timingSafeEqual(firstBuffer, secondBuffer);
}

async function readJson(path, fallback) {
    try {
        return JSON.parse(await readFile(path, "utf8"));
    } catch (error) {
        if (error.code === "ENOENT") return fallback;
        throw error;
    }
}

async function writeJson(path, value) {
    await mkdir(dataDirectory, { recursive: true });
    const temporaryPath = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    const { rename } = await import("node:fs/promises");
    await rename(temporaryPath, path);
}

async function readRequestBody(request, maximumBytes = maxBodyBytes) {
    const chunks = [];
    let totalBytes = 0;
    for await (const chunk of request) {
        totalBytes += chunk.length;
        if (totalBytes > maximumBytes) throw Object.assign(new Error("Request body too large"), { statusCode: 413 });
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
}

async function readRequestData(request, maximumBytes = maxBodyBytes) {
    const raw = await readRequestBody(request, maximumBytes);
    const contentType = request.headers["content-type"] || "";
    if (contentType.includes("application/json")) return JSON.parse(raw || "{}");
    return Object.fromEntries(new URLSearchParams(raw));
}

function publicPlan(plan) {
    return {
        id: plan.id,
        name: plan.name,
        nameKey: plan.nameKey,
        description: plan.description,
        descriptionKey: plan.descriptionKey,
        price: plan.price,
        period: plan.period,
        periodKey: plan.periodKey,
        features: plan.features,
        featureKeys: plan.featureKeys,
        featured: Boolean(plan.featured)
    };
}

function validPlan(input, id) {
    const name = typeof input.name === "string" ? input.name.trim().slice(0, 60) : "";
    const description = typeof input.description === "string" ? input.description.trim().slice(0, 180) : "";
    const period = typeof input.period === "string" ? input.period.trim().slice(0, 32) : "";
    const features = Array.isArray(input.features) ? input.features.filter((item) => typeof item === "string").map((item) => item.trim().slice(0, 100)).filter(Boolean).slice(0, 20) : [];
    const price = Number(input.price);
    if (!name || !description || !Number.isFinite(price) || price < 0 || price > 1_000_000 || features.length === 0) return null;
    return { id, name, description, price, period, features, featured: Boolean(input.featured) };
}

function validUpcomingFeature(input, id) {
    const title = typeof input.title === "string" ? input.title.trim().slice(0, 80) : "";
    const description = typeof input.description === "string" ? input.description.trim().slice(0, 240) : "";
    const symbol = typeof input.symbol === "string" ? input.symbol.trim().slice(0, 4) : "";
    if (!title) return null;
    return { id, title, description, symbol: symbol || "↗" };
}

function validUpcomingMedia(buffer, mediaType) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > maxUpcomingMediaBytes) return false;
    switch (mediaType) {
        case "image/jpeg":
            return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
        case "image/png":
            return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        case "image/gif":
            return buffer.length >= 6 && ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6));
        case "image/webp":
            return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
        case "video/mp4":
            return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
        case "video/webm":
            return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
        default:
            return false;
    }
}

async function removeUnusedUpcomingMedia(mediaUrl, items) {
    if (!mediaUrl || items.some((item) => item.mediaUrl === mediaUrl)) return;
    const match = /^\/api\/upcoming-features\/media\/([0-9a-f-]{36}\.(?:jpg|png|gif|webp|mp4|webm))$/.exec(mediaUrl);
    if (!match) return;
    try {
        await unlink(join(upcomingMediaDirectory, match[1]));
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
}

function makeOrderId() {
    return `coffee_${Date.now()}_${randomBytes(8).toString("hex")}`;
}

function makePaytrToken({ merchantId, merchantKey, merchantSalt, userIp, merchantOid, email, amount, basket, testMode, currency = "TL" }) {
    const noInstallment = 1;
    const maxInstallment = 0;
    const hashInput = `${merchantId}${userIp}${merchantOid}${email}${amount}${basket}${noInstallment}${maxInstallment}${currency}${testMode}`;
    return createHmac("sha256", merchantKey).update(`${hashInput}${merchantSalt}`).digest("base64");
}

function getRemoteAddress(request) {
    if (process.env.TRUST_PROXY === "true") {
        const forwarded = request.headers["x-forwarded-for"]?.split(",")[0]?.trim();
        if (forwarded) return forwarded;
    }
    return request.socket.remoteAddress || "127.0.0.1";
}

function timingSafeHashEqual(received, expected) {
    const receivedBuffer = Buffer.from(received || "");
    const expectedBuffer = Buffer.from(expected);
    return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
}

function hasExpectedOrigin(request, response, expectedOrigin) {
    const requestOrigin = request.headers.origin;
    if (!requestOrigin) return true;
    const appOrigin = new URL(expectedOrigin).origin;
    const servedOrigin = request.headers.host
        ? new URL(`${requestProtocol(request)}//${request.headers.host}`).origin
        : appOrigin;
    if (requestOrigin === appOrigin || requestOrigin === servedOrigin) return true;
    sendJson(response, 403, { error: "İstek kaynağı doğrulanamadı. Sayfayı uygulamanın http(s) adresinden aç; file:// üzerinden API kullanılamaz." });
    return false;
}

function requestProtocol(request) {
    if (process.env.TRUST_PROXY === "true") {
        const forwardedProtocol = request.headers["x-forwarded-proto"]?.split(",")[0]?.trim().toLowerCase();
        if (forwardedProtocol === "https" || forwardedProtocol === "http") return `${forwardedProtocol}:`;
    }
    return request.socket.encrypted ? "https:" : "http:";
}

function requestOrigin(request) {
    const host = request.headers.host;
    return host ? new URL(`${requestProtocol(request)}//${host}`).origin : new URL(baseUrl).origin;
}

function secureCookieAttribute(request) {
    return baseUrl.startsWith("https://") || requestProtocol(request) === "https:" ? "; Secure" : "";
}

async function serveStatic(pathname, response) {
    const decodedPath = decodeURIComponent(pathname);
    const relativePath = ["/bozygit","/bozygit/"].includes(decodedPath) ? "bozygit/index.html" : decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
    const normalizedPath = normalize(relativePath);
    const filePath = resolve(projectRoot, normalizedPath);
    if (filePath !== projectRoot && !filePath.startsWith(`${projectRoot}${sep}`)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
    }
    const relativeToRoot = filePath.slice(projectRoot.length + 1);
    const parts = relativeToRoot.split(sep);
    const allowed = relativeToRoot === join("bozygit", "index.html") || ["index.html", "googlec90a80d44a4044cd.html", "news.json", "events.json", "robots.txt", "sitemap.xml", "llms.txt"].includes(relativeToRoot)
        || (parts[0] === "pages" && parts.length === 2 && extname(filePath) === ".html")
        || (parts[0] === "assets" && Object.hasOwn(mimeTypes, extname(filePath)));
    if (!allowed || parts.some(part => part.startsWith(".") || part.includes(":"))) {
        response.writeHead(404);
        response.end("Not found");
        return;
    }
    try {
        const body = await readFile(filePath);
        response.writeHead(200, {
            "content-type": mimeTypes[extname(filePath)] || "application/octet-stream",
            "x-content-type-options": "nosniff",
            "x-frame-options": "DENY",
            "referrer-policy": "strict-origin-when-cross-origin",
            "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://www.paytr.com; frame-src https://www.paytr.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://www.paytr.com",
            "cache-control": extname(filePath) === ".html" ? "no-cache" : "public, max-age=3600"
        });
        response.end(body);
    } catch {
        response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        response.end("Not found");
    }
}

async function handlePaytrNotification(request, response) {
    const body = await readRequestBody(request);
    const payload = Object.fromEntries(new URLSearchParams(body));
    const merchantKey = process.env.PAYTR_MERCHANT_KEY;
    const merchantSalt = process.env.PAYTR_MERCHANT_SALT;
    if (!merchantKey || !merchantSalt || !payload.merchant_oid || !payload.status || !payload.total_amount || !payload.hash) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
        response.end("Invalid notification");
        return;
    }

    const expectedHash = createHmac("sha256", merchantKey)
        .update(`${payload.merchant_oid}${merchantSalt}${payload.status}${payload.total_amount}`)
        .digest("base64");
    if (!timingSafeHashEqual(payload.hash, expectedHash)) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
        response.end("Invalid hash");
        return;
    }

    const orders = await readJson(ordersPath, {});
    const order = orders[payload.merchant_oid];
    if (!order || !["success", "failed"].includes(payload.status)) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
        response.end("Unknown order");
        return;
    }
    if (order.status === "pending") {
        if (payload.status === "success" && Number(payload.total_amount) !== order.amount * 100) {
            response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
            response.end("Amount mismatch");
            return;
        }
        order.status = payload.status === "success" ? "paid" : "failed";
        order.totalAmount = payload.total_amount;
        order.currency = payload.currency || "TL";
        order.paymentType = payload.payment_type || "";
        order.updatedAt = new Date().toISOString();
        await writeJson(ordersPath, orders);
    }
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    response.end("OK");
}

async function migrationAlreadyRan(key, executor = database) {
    const result = await query("SELECT 1 AS migrated FROM dbo.schema_metadata WHERE [key] = @key", { key }, executor);
    return result.recordset.length > 0;
}

async function markMigrationComplete(key, executor = database) {
    await query("INSERT INTO dbo.schema_metadata ([key], [value]) VALUES (@key, @value)", {
        key,
        value: new Date().toISOString()
    }, executor);
}

async function migrateLegacySqliteStore() {
    const migrationKey = "legacy-sqlite-migrated";
    if (await migrationAlreadyRan(migrationKey) || !existsSync(databasePath)) return;
    const { DatabaseSync } = await import("node:sqlite");
    const legacyDatabase = new DatabaseSync(databasePath, { readOnly: true });
    try {
        const tables = new Set(legacyDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
        if (!tables.has("users")) {
            await withDatabaseTransaction((transaction) => markMigrationComplete(migrationKey, transaction));
            return;
        }
        const legacyUsers = legacyDatabase.prepare("SELECT * FROM users").all();
        const legacyTrades = tables.has("trades") ? legacyDatabase.prepare("SELECT * FROM trades").all() : [];
        const legacyAttachments = tables.has("trade_attachments") ? legacyDatabase.prepare("SELECT * FROM trade_attachments").all() : [];
        await withDatabaseTransaction(async (transaction) => {
            if (await migrationAlreadyRan(migrationKey, transaction)) return;
            const importedUserIds = new Set();
            for (const row of legacyUsers) {
                if (await findUserById(row.id, transaction)) continue;
                if (await findUserByEmailIndex(row.email_index, transaction)) {
                    throw new Error(`Local SQL user ${row.id} conflicts with an existing SQL Server account.`);
                }
                await insertUserRecord({
                    id: row.id,
                    emailIndex: row.email_index.trim(),
                    passwordSalt: row.password_salt,
                    passwordHash: row.password_hash,
                    wrappedDek: JSON.parse(row.wrapped_dek),
                    vault: JSON.parse(row.vault),
                    createdAt: row.created_at
                }, transaction);
                importedUserIds.add(row.id);
            }
            for (const row of legacyTrades) {
                if (!importedUserIds.has(row.user_id)) continue;
                await query(`
                    INSERT INTO dbo.trades (id, user_id, payload, created_at, updated_at)
                    VALUES (@id, @userId, @payload, @createdAt, @updatedAt)
                `, {
                    id: row.id,
                    userId: row.user_id,
                    payload: row.payload,
                    createdAt: row.created_at,
                    updatedAt: row.updated_at
                }, transaction);
            }
            for (const row of legacyAttachments) {
                if (!importedUserIds.has(row.user_id)) continue;
                await query(`
                    INSERT INTO dbo.trade_attachments (id, user_id, trade_id, filename, mime_type, payload, created_at)
                    VALUES (@id, @userId, @tradeId, @filename, @mimeType, @payload, @createdAt)
                `, {
                    id: row.id,
                    userId: row.user_id,
                    tradeId: row.trade_id,
                    filename: row.filename,
                    mimeType: row.mime_type,
                    payload: row.payload,
                    createdAt: row.created_at
                }, transaction);
            }
            await markMigrationComplete(migrationKey, transaction);
        });
        if (legacyUsers.length) console.log(`Migrated ${legacyUsers.length} local SQLite account(s) to SQL Server. The local database was preserved.`);
    } finally {
        legacyDatabase.close();
    }
}

async function migrateLegacyUserStore() {
    const migrationKey = "legacy-users-json-migrated";
    if (await migrationAlreadyRan(migrationKey)) return;
    const legacyUsers = await readJson(usersPath, {});
    if (!legacyUsers || typeof legacyUsers !== "object" || Array.isArray(legacyUsers)) throw new Error("Legacy user data file is not a valid user database.");
    const records = Object.values(legacyUsers);
    if (records.length && !encryptionConfigured()) {
        throw new Error("Legacy user data exists. Configure the original APP_ENCRYPTION_KEY before migrating it to SQL Server.");
    }

    await withDatabaseTransaction(async (transaction) => {
        if (await migrationAlreadyRan(migrationKey, transaction)) return;
        for (const legacyRecord of records) {
            if (!legacyRecord?.id || !legacyRecord.emailIndex || !legacyRecord.wrappedDek || !legacyRecord.vault) {
                throw new Error("A legacy user record is incomplete; the JSON backup was preserved and migration stopped.");
            }
            if (await findUserById(legacyRecord.id, transaction)) continue;
            if (await findUserByEmailIndex(legacyRecord.emailIndex, transaction)) {
                throw new Error(`The legacy email index for user ${legacyRecord.id} already belongs to a different SQL Server account.`);
            }
            const { userDek, vault } = readUserVault(legacyRecord);
            const oldTrades = Array.isArray(vault.trades) ? vault.trades : [];
            delete vault.trades;
            const userRecord = { ...legacyRecord, vault: encryptJson(vault, userDek, userDatabaseKey(legacyRecord.id, "vault")) };
            await insertUserRecord(userRecord, transaction);
            for (const oldTrade of oldTrades) {
                const tradeId = typeof oldTrade.id === "string" && oldTrade.id ? oldTrade.id : randomUUID();
                const trade = validateTrade(oldTrade, tradeId, oldTrade);
                if (!trade) throw new Error(`Could not migrate trade ${tradeId} for user ${legacyRecord.id}.`);
                const { attachments, ...payload } = trade;
                await query(`
                    INSERT INTO dbo.trades (id, user_id, payload, created_at, updated_at)
                    VALUES (@id, @userId, @payload, @createdAt, @updatedAt)
                `, {
                    id: trade.id,
                    userId: legacyRecord.id,
                    payload: JSON.stringify(encryptJson(payload, userDek, userTradeAssociatedData(legacyRecord.id, trade.id))),
                    createdAt: trade.createdAt,
                    updatedAt: trade.updatedAt
                }, transaction);
            }
        }
        await markMigrationComplete(migrationKey, transaction);
    });
    if (records.length) console.log(`Migrated ${records.length} legacy user record(s) to SQL Server. The original JSON file was kept as a backup.`);
}

async function handler(request, response) {
    const url = new URL(request.url, `${requestOrigin(request)}/`);
    if (request.method === "GET" && url.pathname === "/api/health") {
        return sendJson(response, 200, {
            status: "ok",
            storage: "sqlserver",
            accountEncryptionConfigured: encryptionConfigured(),
            passwordResetEmailConfigured: passwordResetMailConfigured(),
            adminConfigured: Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD && process.env.ADMIN_USERNAME.trim() !== "change-this")
        });
    }

    if (request.method === "GET" && /^\/api\/upcoming-features\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|gif|webp|mp4|webm)$/.test(url.pathname)) {
        const filename = url.pathname.split("/").at(-1);
        try {
            const body = await readFile(join(upcomingMediaDirectory, filename));
            response.writeHead(200, {
                "content-type": mimeTypes[extname(filename)],
                "content-length": body.length,
                "x-content-type-options": "nosniff",
                "cross-origin-resource-policy": "same-site",
                "cache-control": "public, max-age=31536000, immutable"
            });
            response.end(body);
            return;
        } catch (error) {
            if (error.code === "ENOENT") return sendJson(response, 404, { error: "Medya bulunamadı." });
            throw error;
        }
    }

    if (request.method === "GET" && url.pathname === "/api/upcoming-features") {
        const items = await readJson(upcomingFeaturesPath, starterUpcomingFeatures);
        return sendJson(response, 200, {
            items: items.map((item) => ({
                id: item.id,
                title: item.title,
                titleKey: item.titleKey,
                description: item.description,
                descriptionKey: item.descriptionKey,
                symbol: item.symbol,
                mediaUrl: item.mediaUrl || "",
                mediaType: item.mediaType || ""
            }))
        });
    }

    if (request.method === "GET" && url.pathname === "/api/packages") {
        const plans = await readJson(packagesPath, starterPlans);
        return sendJson(response, 200, { plans: plans.map(publicPlan) });
    }

    if (url.pathname.startsWith("/api/auth/") || url.pathname.startsWith("/api/trades")) {
        if (!encryptionConfigured()) return sendJson(response, 503, { error: "Kişisel hesap alanı için APP_ENCRYPTION_KEY ayarlanmalı. README kurulum adımlarını izle." });
    }

    if (request.method === "POST" && url.pathname === "/api/auth/register") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const address = getRemoteAddress(request);
        if (!passwordResetMailConfigured()) return mailUnavailable(response);
        const attemptKey = `register:${address}`;
        const attempts = authAttempts.get(attemptKey) || { count: 0, resetAt: Date.now() + 60 * 60_000 };
        if (attempts.resetAt <= Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 60 * 60_000; }
        if (attempts.count >= 8) return sendJson(response, 429, { error: "Kayıt deneme sınırı aşıldı. Daha sonra tekrar dene." });
        const input = await readRequestData(request);
        const name = typeof input.name === "string" ? input.name.trim().slice(0, 100) : "";
        const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
        const phone = typeof input.phone === "string" ? input.phone.trim().slice(0, 32) : "";
        const password = typeof input.password === "string" ? input.password : "";
        const allowedMarkets = new Set(["forex", "crypto_spot", "crypto_futures", "bist", "viop", "us_stocks", "commodities", "indices", "options", "other"]);
        const markets = Array.isArray(input.markets) ? [...new Set(input.markets.filter((market) => typeof market === "string" && allowedMarkets.has(market)).slice(0, 10))] : [];
        const symbols = Array.isArray(input.symbols) ? [...new Set(input.symbols.filter((symbol) => typeof symbol === "string").map((symbol) => symbol.trim().toUpperCase().slice(0, 24)).filter(Boolean))].slice(0, 30) : [];
        const intensity = new Set(["occasional", "weekly", "daily", "multiple_daily"]).has(input.intensity) ? input.intensity : "occasional";
        const termsAccepted = input.termsAccepted === true && input.termsVersion === termsVersion;
        const privacyNoticeRead = input.privacyNoticeRead === true && input.privacyVersion === privacyVersion;
        if (!name || name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150 || password.length < 12 || phone.length < 6 || markets.length === 0 || !termsAccepted || !privacyNoticeRead) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 400, { error: "Ad, e-posta, telefon, en az 12 karakterli şifre, en az bir piyasa seçimi, güncel kullanım koşulları onayı ve gizlilik aydınlatma metninin okunduğu onayı gerekli." });
        }

        const id = randomUUID();
        const normalizedEmail = email;
        const emailIndex = emailLookup(normalizedEmail);
        const passwordSalt = randomBytes(16);
        const passwordHash = await scryptAsync(password, passwordSalt, 64);
        const userDek = randomBytes(32);
        const acceptedAt = new Date().toISOString();
        const language = new Set(["tr", "en", "fr", "es", "de"]).has(input.lang) ? input.lang : "tr";
        const profile = {
            name,
            email: normalizedEmail,
            phone,
            language,
            preferences: { markets, intensity, symbols, currency: ["TRY", "USD", "EUR"].includes(input.currency) ? input.currency : "TRY" },
            privacyAcceptedAt: acceptedAt,
            legalAcceptance: {
                terms: { version: termsVersion, acceptedAt },
                privacyNotice: { version: privacyVersion, acknowledgedAt: acceptedAt }
            }
        };
        const record = {
            id,
            emailIndex,
            passwordSalt: passwordSalt.toString("base64"),
            passwordHash: Buffer.from(passwordHash).toString("base64"),
            wrappedDek: encryptJson({ key: userDek.toString("base64") }, dekWrappingKey, userDatabaseKey(id, "dek")),
            vault: encryptJson(profile, userDek, userDatabaseKey(id, "vault")),
            createdAt: new Date().toISOString()
        };

        const registration = await withDatabaseTransaction(async (transaction) => {
            if (await findUserByEmailIndex(emailIndex, transaction)) return false;
            await insertUserRecord(record, transaction);
            return true;
        });
        if (!registration) return sendJson(response, 409, { error: "Bu e-posta adresiyle zaten hesap var." });
        let challenge;
        try {
            challenge = await issueLoginChallenge({ userId: id, email: normalizedEmail, name, language, address });
        } catch (error) {
            console.error("Registration verification email delivery failed", { code: error.code || "SMTP_ERROR" });
            return mailUnavailable(response, true);
        }
        if (!challenge) return sendJson(response, 429, { error: "Çok fazla doğrulama kodu istendi. Bir süre sonra tekrar dene." });
        sendJson(response, 201, { requiresVerification: true, ...challenge });

        return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/login") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const address = getRemoteAddress(request);
        const attemptKey = `login:${address}`;
        const attempts = authAttempts.get(attemptKey) || { count: 0, resetAt: Date.now() + 15 * 60_000 };
        if (attempts.resetAt <= Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 15 * 60_000; }
        if (attempts.count >= 10) return sendJson(response, 429, { error: "Çok fazla giriş denemesi. Bir süre sonra tekrar dene." });
        const input = await readRequestData(request);
        const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
        const language = new Set(["tr", "en", "fr", "es", "de"]).has(input.lang) ? input.lang : "tr";
        const record = await findUserByEmailIndex(emailLookup(email));
        const salt = record ? Buffer.from(record.passwordSalt, "base64") : Buffer.alloc(16);
        const expectedHash = record ? Buffer.from(record.passwordHash, "base64") : Buffer.alloc(64);
        const suppliedHash = Buffer.from(await scryptAsync(typeof input.password === "string" ? input.password : "", salt, 64));
        const valid = record && suppliedHash.length === expectedHash.length && timingSafeEqual(suppliedHash, expectedHash);
        if (!valid) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 401, { error: "E-posta veya şifre hatalı." });
        }
        authAttempts.delete(attemptKey);
        if (await trustedDeviceIsValid(request, record.id)) {
            clearLoginChallengesForUser(record.id);
            completeUserLogin(request, response, record);
            return;
        }
        const { vault } = readUserVault(record);
        let challenge;
        try {
            challenge = await issueLoginChallenge({ userId: record.id, email, name: vault.name, language: vault.language || language, address });
        } catch (error) {
            console.error("Login verification email delivery failed", { code: error.code || "SMTP_ERROR" });
            return mailUnavailable(response);
        }
        if (!challenge) return sendJson(response, 429, { error: "Çok fazla doğrulama kodu istendi. Bir süre sonra tekrar dene." });
        sendJson(response, 200, { requiresVerification: true, ...challenge });
        return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/resend-login") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const { challengeId } = await readRequestData(request);
        const current = loginChallenges.get(challengeId);
        if (!current || current.expiresAt <= Date.now()) return sendJson(response, 400, {code:"EXPIRED"});
        if (current.sending || current.expiresAt - loginChallengeTtl + 60000 > Date.now())
            return sendJson(response, 429, {error:"Lütfen bekle."});
        current.sending = true;
        try {
            const challenge = await issueLoginChallenge({...current,address:getRemoteAddress(request)});
            if (!challenge) return sendJson(response, 429, {error:"Kod talep sınırına ulaşıldı."});
            return sendJson(response, 200, {requiresVerification:true,...challenge});
        } catch {
            return mailUnavailable(response);
        } finally { current.sending = false; }
    }

    if (request.method === "POST" && url.pathname === "/api/auth/verify-login") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const input = await readRequestData(request);
        const challengeId = typeof input.challengeId === "string" ? input.challengeId : "";
        const code = typeof input.code === "string" ? input.code : "";
        const challenge = loginChallenges.get(challengeId);
        if (!challenge || challenge.expiresAt <= Date.now()) {
            if (challenge) loginChallenges.delete(challengeId);
            return sendJson(response, 400, { error: "Kod geçersiz veya süresi dolmuş. Giriş ekranından yeniden dene." });
        }
        const codeMatches = verifyEmailVerificationCode(code, challenge.codeHash);
        if (!codeMatches) {
            challenge.attempts += 1;
            if (challenge.attempts >= maxLoginCodeAttempts) {
                loginChallenges.delete(challengeId);
                return sendJson(response, 429, { error: "Çok fazla hatalı kod girildi. Şifreyle tekrar giriş yapıp yeni kod iste." });
            }
            return sendJson(response, 400, { error: "Kod hatalı. E-postandaki 6 haneli kodu kontrol et." });
        }

        const record = await findUserById(challenge.userId);
        if (!record) {
            loginChallenges.delete(challengeId);
            return sendJson(response, 401, { error: "Hesap bulunamadı. Tekrar giriş yap." });
        }
        const deviceToken = input.rememberDevice === true ? await rememberTrustedDevice(record.id) : null;
        clearLoginChallengesForUser(record.id);
        completeUserLogin(request, response, record, { deviceToken, clearDevice: !deviceToken });
        return;
    }

    if (request.method === "GET" && url.pathname === "/api/auth/me") {
        const session = currentUser(request);
        if (!session) return sendJson(response, 401, { error: "Oturum açılmamış." });
        const user = await readUserProfile(session);
        if (!user) return sendJson(response, 401, { error: "Kullanıcı bulunamadı." });
        return sendJson(response, 200, { csrfToken: session.csrfToken, profile: { id: session.userId, name: user.vault.name, email: user.vault.email, phone: user.vault.phone, language: user.vault.language, preferences: user.vault.preferences } });
    }

    if (request.method === "PUT" && url.pathname === "/api/auth/profile") {
        const session = currentUser(request);
        if (!session) return sendJson(response, 401, { error: "Oturum açman gerekiyor." });
        if (!userCsrfValid(request, response, session)) return;
        const input = await readRequestData(request);
        const name = typeof input.name === "string" ? input.name.trim() : "";
        const phone = typeof input.phone === "string" ? input.phone.trim() : "";
        const allowedMarkets = new Set(["forex", "crypto_spot", "crypto_futures", "bist", "viop", "us_stocks", "commodities", "indices", "options", "other"]);
        const markets = Array.isArray(input.markets) ? [...new Set(input.markets)] : null;
        const symbols = Array.isArray(input.symbols) ? [...new Set(input.symbols
            .filter((symbol) => typeof symbol === "string")
            .map((symbol) => symbol.trim().toUpperCase().slice(0, 24))
            .filter(Boolean))] : null;
        const intensityValues = new Set(["occasional", "weekly", "daily", "multiple_daily"]);
        const currencies = new Set(["TRY", "USD", "EUR"]);
        const languages = new Set(["tr", "en", "fr", "es", "de"]);
        if (name.length < 2 || name.length > 100) return sendJson(response, 400, { error: "Ad soyad 2 ile 100 karakter arasında olmalı." });
        if (phone.length < 6 || phone.length > 32) return sendJson(response, 400, { error: "Telefon numarası 6 ile 32 karakter arasında olmalı." });
        if (!markets || markets.length < 1 || markets.length > 10 || markets.some((market) => typeof market !== "string" || !allowedMarkets.has(market))) {
            return sendJson(response, 400, { error: "En az bir geçerli piyasa seçmelisin." });
        }
        if (!symbols || symbols.length > 30) return sendJson(response, 400, { error: "En fazla 30 geçerli sembol ekleyebilirsin." });
        if (!intensityValues.has(input.intensity)) return sendJson(response, 400, { error: "Geçerli bir işlem yoğunluğu seçmelisin." });
        if (!currencies.has(input.currency)) return sendJson(response, 400, { error: "Geçerli bir rapor para birimi seçmelisin." });
        if (!languages.has(input.language)) return sendJson(response, 400, { error: "Geçerli bir arayüz dili seçmelisin." });
        const updatedProfile = await withDatabaseTransaction(async (transaction) => {
            const record = await findUserById(session.userId, transaction);
            if (!record) return null;
            const { userDek, vault } = readUserVault(record);
            vault.name = name;
            vault.phone = phone;
            vault.language = input.language;
            vault.preferences = {
                ...(vault.preferences || {}),
                markets,
                intensity: input.intensity,
                symbols,
                currency: input.currency
            };
            const profileVault = { ...vault };
            delete profileVault.trades;
            await query("UPDATE dbo.users SET vault = @vault, updated_at = @updatedAt WHERE id = @userId", {
                vault: JSON.stringify(encryptJson(profileVault, userDek, userDatabaseKey(session.userId, "vault"))),
                updatedAt: new Date().toISOString(),
                userId: session.userId
            }, transaction);
            return { id: session.userId, name: vault.name, email: vault.email, phone: vault.phone, language: vault.language, preferences: vault.preferences };
        });
        if (!updatedProfile) return sendJson(response, 404, { error: "Kullanıcı bulunamadı." });
        return sendJson(response, 200, { profile: updatedProfile });
    }

    if (request.method === "POST" && url.pathname === "/api/auth/logout") {
        const session = currentUser(request);
        if (session && !userCsrfValid(request, response, session)) return;
        if (session) userSessions.delete(session.token);
        const secureCookie = secureCookieAttribute(request);
        response.writeHead(200, { "content-type": "application/json; charset=utf-8", "set-cookie": `ledgerly_user=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`, "cache-control": "no-store" });
        response.end(JSON.stringify({ ok: true }));
        return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/forget-device") {
        const session = currentUser(request);
        if (!session) return sendJson(response, 401, { error: "Oturum açman gerekiyor." });
        if (!userCsrfValid(request, response, session)) return;
        const deviceToken = parseCookies(request)[trustedDeviceCookie];
        if (deviceToken && /^[A-Za-z0-9_-]{43}$/.test(deviceToken)) {
            await query("DELETE FROM dbo.trusted_devices WHERE token_hash = @tokenHash AND user_id = @userId", {
                tokenHash: hashTrustedDeviceToken(deviceToken),
                userId: session.userId
            });
        }
        const secureCookie = secureCookieAttribute(request);
        response.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
            "set-cookie": `${trustedDeviceCookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`,
            "cache-control": "no-store"
        });
        response.end(JSON.stringify({ ok: true }));
        return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/forgot-password") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const address = getRemoteAddress(request);
        const attemptKey = `forgot:${address}`;
        const attempts = authAttempts.get(attemptKey) || { count: 0, resetAt: Date.now() + 15 * 60_000 };
        if (attempts.resetAt <= Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 15 * 60_000; }
        if (attempts.count >= 6) return sendJson(response, 429, { error: "Çok fazla şifre sıfırlama talebi. Lütfen daha sonra tekrar deneyin." });
        
        const input = await readRequestData(request);
        const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
        const language = new Set(["tr", "en", "fr", "es", "de"]).has(input.lang) ? input.lang : "tr";
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 400, { error: "Geçerli bir e-posta adresi girin." });
        }
        attempts.count += 1;
        authAttempts.set(attemptKey, attempts);

        if (!passwordResetMailConfigured()) return mailUnavailable(response);
        const record = await findUserByEmailIndex(emailLookup(email));
        if (record) {
            const token = randomBytes(32).toString("base64url");
            const tokenHash = createHash("sha256").update(token).digest("hex");
            try {
                await storePasswordResetToken(record.id, tokenHash, new Date(Date.now() + 30 * 60_000));
                const { vault } = readUserVault(record);
                await deliverPasswordResetEmail(email, token, language, vault.name);
            } catch (error) {
                await deletePasswordResetToken(tokenHash);
                console.error("Password reset delivery failed", { code: error.code || "SMTP_ERROR" });
                return mailUnavailable(response);
            }
        }
        return sendJson(response, 200, { ok: true });
    }

    if (request.method === "POST" && url.pathname === "/api/auth/reset-password") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const address = getRemoteAddress(request);
        const attemptKey = `reset:${address}`;
        const attempts = authAttempts.get(attemptKey) || { count: 0, resetAt: Date.now() + 15 * 60_000 };
        if (attempts.resetAt <= Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 15 * 60_000; }
        if (attempts.count >= 8) return sendJson(response, 429, { error: "Çok fazla deneme. Lütfen daha sonra tekrar deneyin." });

        const input = await readRequestData(request);
        const token = typeof input.token === "string" ? input.token.trim() : "";
        const newPassword = typeof input.password === "string" ? input.password : "";

        if (!token || !newPassword || newPassword.length < 12) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 400, { error: "Geçersiz istek. Şifre en az 12 karakter olmalıdır." });
        }

        const tokenHash = token ? createHash("sha256").update(token).digest("hex") : "";
        if (!tokenHash) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 400, { error: "Şifre sıfırlama kodu geçersiz veya süresi dolmuş." });
        }

        const newSalt = randomBytes(16);
        const newHash = await scryptAsync(newPassword, newSalt, 64);
        const resetUserId = await consumePasswordResetToken(
            tokenHash,
            newSalt.toString("base64"),
            Buffer.from(newHash).toString("base64")
        );
        if (!resetUserId) {
            attempts.count += 1;
            authAttempts.set(attemptKey, attempts);
            return sendJson(response, 400, { error: "Şifre sıfırlama kodu geçersiz veya süresi dolmuş." });
        }

        const updatedRecord = await findUserById(resetUserId);
        const updatedProfile = updatedRecord ? readUserVault(updatedRecord).vault : null;
        if (updatedProfile?.email) {
            const language = new Set(["tr", "en", "fr", "es", "de"]).has(input.lang) ? input.lang : updatedProfile.language || "tr";
            void sendAccountNotification(updatedProfile.email, "passwordChanged", language, { name: updatedProfile.name });
        }

        for (const [sessToken, sess] of userSessions.entries()) {
            if (sess.userId === resetUserId) {
                userSessions.delete(sessToken);
            }
        }
        clearLoginChallengesForUser(resetUserId);

        const secureCookie = secureCookieAttribute(request);
        response.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
            "set-cookie": [
                `ledgerly_user=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`,
                `${trustedDeviceCookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`
            ],
            "cache-control": "no-store"
        });
        response.end(JSON.stringify({
            ok: true,
            message: "Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz."
        }));
        return;
    }

    if (url.pathname === "/api/trades" || url.pathname.startsWith("/api/trades/")) {
        const session = currentUser(request);
        if (!session) return sendJson(response, 401, { error: "Oturum açman gerekiyor." });
        const user = await readUserProfile(session);
        if (!user) return sendJson(response, 401, { error: "Kullanıcı bulunamadı." });
        const attachmentMatch = url.pathname.match(/^\/api\/trades\/([^/]+)\/attachments\/([^/]+)$/);
        if (request.method === "GET" && attachmentMatch) {
            const tradeId = decodeURIComponent(attachmentMatch[1]);
            const attachmentId = decodeURIComponent(attachmentMatch[2]);
            if (!user.vault.trades.some((trade) => trade.id === tradeId)) return sendJson(response, 404, { error: "Görsel bulunamadı." });
            const attachmentResult = await query(`
                SELECT mime_type, payload FROM dbo.trade_attachments
                WHERE user_id = @userId AND trade_id = @tradeId AND id = @attachmentId
            `, { userId: session.userId, tradeId, attachmentId });
            const row = attachmentResult.recordset[0];
            if (!row) return sendJson(response, 404, { error: "Görsel bulunamadı." });
            const image = decryptBuffer(row.payload, user.userDek, attachmentAssociatedData(session.userId, tradeId, attachmentId));
            response.writeHead(200, {
                "content-type": row.mime_type,
                "content-length": image.length,
                "x-content-type-options": "nosniff",
                "cache-control": "private, no-store"
            });
            response.end(image);
            return;
        }
        if (request.method === "GET" && url.pathname === "/api/trades") return sendJson(response, 200, { trades: user.vault.trades || [] });
        if (!["GET", "HEAD"].includes(request.method) && !userCsrfValid(request, response, session)) return;

        if (request.method === "POST" && url.pathname === "/api/trades/recalculate") {
            const existingTrades = user.vault.trades || [];
            const needsUpdate = existingTrades.some((trade) => tradeNeedsCalculationUpdate(
                trade,
                classifyTradeOutcome(trade),
                calculateTradeMetrics(trade)
            ));
            let updatedCount = 0;
            if (needsUpdate) {
                updatedCount = await mutateUserVault(session.userId, (vault) => {
                    for (let index = 0; index < vault.trades.length; index += 1) {
                        const trade = vault.trades[index];
                        const classification = classifyTradeOutcome(trade);
                        const metrics = calculateTradeMetrics(trade);
                        if (!tradeNeedsCalculationUpdate(trade, classification, metrics)) continue;
                        vault.trades[index] = {
                            ...trade,
                            ...(classification || {}),
                            ...metrics,
                            updatedAt: new Date().toISOString()
                        };
                        updatedCount += 1;
                    }
                    return updatedCount;
                });
                if (updatedCount === null) return sendJson(response, 404, { error: "Kullanıcı bulunamadı." });
                const updatedUser = await readUserProfile(session);
                if (!updatedUser) return sendJson(response, 404, { error: "Kullanıcı bulunamadı." });
                return sendJson(response, 200, { trades: updatedUser.vault.trades || [], updatedCount });
            }
            return sendJson(response, 200, { trades: existingTrades, updatedCount });
        }

        if (request.method === "POST" && url.pathname === "/api/trades") {
            const input = await readRequestData(request, maxAttachmentRequestBytes);
            const attachments = parseTradeAttachments(input.attachments);
            if (!attachments) return sendJson(response, 400, { error: "Yalnızca PNG, JPEG veya WebP biçiminde, en fazla 4 adet ve toplam 5 MB görsel ekleyebilirsin." });
            const trade = validateTrade(input, randomUUID());
            if (!trade) return sendJson(response, 400, { error: "Piyasa, parite, yön, pozitif giriş fiyatı ve miktar gerekli." });
            const keepIds = Array.isArray(input.keepAttachments) ? input.keepAttachments : [];
            if ((input.keepAttachments !== undefined && !Array.isArray(input.keepAttachments)) || keepIds.length > 0 || keepIds.some((id) => typeof id !== "string")) {
                return sendJson(response, 400, { error: "Yeni trade kaydında var olan görseller kullanılamaz." });
            }
            await mutateUserVault(session.userId, (vault) => { vault.trades.unshift(trade); }, async (userDek, trades, transaction) => {
                if (!await updateTradeAttachments(session.userId, trade.id, userDek, attachments, keepIds, transaction)) throw new Error("Invalid attachment selection");
            });
            const savedUser = await readUserProfile(session);
            return sendJson(response, 201, { trade: savedUser.vault.trades.find((entry) => entry.id === trade.id) });
        }

        const tradeId = decodeURIComponent(url.pathname.split("/").at(-1));
        const tradeIndex = (user.vault.trades || []).findIndex((trade) => trade.id === tradeId);
        if (tradeIndex < 0) return sendJson(response, 404, { error: "İşlem bulunamadı." });
        if (request.method === "PUT") {
            const input = await readRequestData(request, maxAttachmentRequestBytes);
            const attachments = parseTradeAttachments(input.attachments);
            if (!attachments) return sendJson(response, 400, { error: "Yalnızca PNG, JPEG veya WebP biçiminde, en fazla 4 adet ve toplam 5 MB görsel ekleyebilirsin." });
            const trade = validateTrade(input, tradeId, user.vault.trades[tradeIndex]);
            if (!trade) return sendJson(response, 400, { error: "Piyasa, parite, yön, pozitif giriş fiyatı ve miktar gerekli." });
            const keepIds = input.keepAttachments === undefined
                ? (user.vault.trades[tradeIndex].attachments || []).map((attachment) => attachment.id)
                : input.keepAttachments;
            const existingIds = new Set((user.vault.trades[tradeIndex].attachments || []).map((attachment) => attachment.id));
            if (!Array.isArray(keepIds) || keepIds.length > maxAttachmentsPerTrade || keepIds.some((id) => typeof id !== "string" || !existingIds.has(id)) || new Set(keepIds).size !== keepIds.length || keepIds.length + attachments.length > maxAttachmentsPerTrade) {
                return sendJson(response, 400, { error: "Görsel seçimi geçersiz. Bir trade için en fazla 4 görsel saklanabilir." });
            }
            await mutateUserVault(session.userId, (vault) => {
                const index = vault.trades.findIndex((entry) => entry.id === tradeId);
                if (index >= 0) vault.trades[index] = trade;
            }, async (userDek, trades, transaction) => {
                if (!await updateTradeAttachments(session.userId, tradeId, userDek, attachments, keepIds, transaction)) throw new Error("Invalid attachment selection");
            });
            const savedUser = await readUserProfile(session);
            return sendJson(response, 200, { trade: savedUser.vault.trades.find((entry) => entry.id === tradeId) });
        }
        if (request.method === "DELETE") {
            await mutateUserVault(session.userId, (vault) => {
                const index = vault.trades.findIndex((entry) => entry.id === tradeId);
                if (index >= 0) vault.trades.splice(index, 1);
            });
            return sendJson(response, 200, { ok: true });
        }
    }

    if (request.method === "POST" && url.pathname === "/api/admin/login") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const address = getRemoteAddress(request);
        const attempts = loginAttempts.get(address) || { count: 0, resetAt: Date.now() + 15 * 60_000 };
        if (attempts.resetAt <= Date.now()) { attempts.count = 0; attempts.resetAt = Date.now() + 15 * 60_000; }
        if (attempts.count >= 10) return sendJson(response, 429, { error: "Çok fazla giriş denemesi. Bir süre sonra tekrar dene." });
        const credentials = await readRequestData(request);
        const expectedUsername = process.env.ADMIN_USERNAME?.trim();
        const expectedPassword = process.env.ADMIN_PASSWORD;
        if (!expectedUsername || expectedUsername === "change-this" || !expectedPassword) {
            return sendJson(response, 503, { error: "Admin girişi yapılandırılmamış. Proje kökündeki .env dosyasında ADMIN_USERNAME ve güçlü bir ADMIN_PASSWORD ayarla, ardından sunucuyu yeniden başlat." });
        }
        const valid = timingSafeTextEqual(String(credentials.username || ""), expectedUsername)
            && timingSafeTextEqual(String(credentials.password || ""), expectedPassword);
        if (!valid) {
            attempts.count += 1;
            loginAttempts.set(address, attempts);
            return sendJson(response, 401, { error: "Kullanıcı adı veya şifre hatalı." });
        }
        loginAttempts.delete(address);
        const token = randomBytes(32).toString("base64url");
        sessions.set(token, Date.now() + 8 * 60 * 60_000);
        response.writeHead(200, { "content-type": "application/json; charset=utf-8", "set-cookie": `${sessionCookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${url.protocol === "https:" ? "; Secure" : ""}`, "cache-control": "no-store" });
        response.end(JSON.stringify({ ok: true }));
        return;
    }

    if (request.method === "GET" && url.pathname === "/api/admin/session") {
        return sendJson(response, isAdmin(request) ? 200 : 401, { authenticated: isAdmin(request) });
    }

    if (request.method === "POST" && url.pathname === "/api/admin/logout") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const token = parseCookies(request)[sessionCookie];
        if (token) sessions.delete(token);
        response.writeHead(200, { "content-type": "application/json; charset=utf-8", "set-cookie": `${sessionCookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${url.protocol === "https:" ? "; Secure" : ""}`, "cache-control": "no-store" });
        response.end(JSON.stringify({ ok: true }));
        return;
    }

    if (url.pathname.startsWith("/api/admin/")) {
        if (!isAdmin(request)) return sendJson(response, 401, { error: "Oturum açman gerekiyor." });
        if (request.method === "GET" && url.pathname === "/api/admin/packages") {
            const plans = await readJson(packagesPath, starterPlans);
            return sendJson(response, 200, { plans });
        }
        if (request.method === "GET" && url.pathname === "/api/admin/upcoming-features") {
            const items = await readJson(upcomingFeaturesPath, starterUpcomingFeatures);
            return sendJson(response, 200, { items });
        }
        if (request.method === "POST" && url.pathname === "/api/admin/upcoming-features") {
            if (!hasExpectedOrigin(request, response, baseUrl)) return;
            const input = await readRequestData(request, maxUpcomingMediaRequestBytes);
            const id = typeof input.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.id) ? input.id : randomUUID();
            const item = validUpcomingFeature(input, id);
            if (!item) return sendJson(response, 400, { error: "Özellik başlığı gerekli." });

            const items = await readJson(upcomingFeaturesPath, starterUpcomingFeatures);
            const itemIndex = items.findIndex((entry) => entry.id === id);
            const previousItem = itemIndex < 0 ? null : items[itemIndex];
            let mediaUrl = previousItem?.mediaUrl || "";
            let mediaType = previousItem?.mediaType || "";
            let newMediaPath = "";

            if (input.mediaData !== undefined && (typeof input.mediaData !== "string" || !input.mediaData)) {
                return sendJson(response, 400, { error: "Medya dosyası geçersiz." });
            }
            if (typeof input.mediaData === "string") {
                const extension = upcomingMediaExtensions[input.mediaType];
                const encodedMedia = input.mediaData;
                if (!extension || encodedMedia.length > Math.ceil(maxUpcomingMediaBytes / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encodedMedia) || encodedMedia.length % 4 !== 0) {
                    return sendJson(response, 400, { error: "Desteklenmeyen veya geçersiz medya dosyası." });
                }
                const media = Buffer.from(encodedMedia, "base64");
                if (media.toString("base64") !== encodedMedia || !validUpcomingMedia(media, input.mediaType)) {
                    return sendJson(response, 400, { error: "Medya dosyası geçersiz veya 8 MB sınırını aşıyor." });
                }
                await mkdir(upcomingMediaDirectory, { recursive: true, mode: 0o700 });
                const filename = `${randomUUID()}${extension}`;
                newMediaPath = join(upcomingMediaDirectory, filename);
                await writeFile(newMediaPath, media, { flag: "wx", mode: 0o600 });
                mediaUrl = `/api/upcoming-features/media/${filename}`;
                mediaType = input.mediaType;
            } else if (input.removeMedia === true) {
                mediaUrl = "";
                mediaType = "";
            } else if (input.mediaUrl !== (previousItem?.mediaUrl || "")) {
                return sendJson(response, 400, { error: "Medya adresi geçersiz." });
            }

            const savedItem = { ...item, mediaUrl, mediaType };
            if (itemIndex < 0) items.push(savedItem);
            else items[itemIndex] = savedItem;
            try {
                await writeJson(upcomingFeaturesPath, items);
            } catch (error) {
                if (newMediaPath) {
                    try {
                        await unlink(newMediaPath);
                    } catch (cleanupError) {
                        if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced upcoming-feature media", cleanupError);
                    }
                }
                throw error;
            }
            if (previousItem?.mediaUrl && previousItem.mediaUrl !== mediaUrl) await removeUnusedUpcomingMedia(previousItem.mediaUrl, items);
            return sendJson(response, 200, { item: savedItem });
        }
        if (request.method === "DELETE" && /^\/api\/admin\/upcoming-features\/[a-zA-Z0-9_-]{1,80}$/.test(url.pathname)) {
            if (!hasExpectedOrigin(request, response, baseUrl)) return;
            const id = decodeURIComponent(url.pathname.split("/").at(-1));
            const items = await readJson(upcomingFeaturesPath, starterUpcomingFeatures);
            const removedItem = items.find((item) => item.id === id);
            const remainingItems = items.filter((item) => item.id !== id);
            await writeJson(upcomingFeaturesPath, remainingItems);
            if (removedItem?.mediaUrl) await removeUnusedUpcomingMedia(removedItem.mediaUrl, remainingItems);
            return sendJson(response, 200, { ok: true });
        }
        if (request.method === "POST" && url.pathname === "/api/admin/packages") {
            if (!hasExpectedOrigin(request, response, baseUrl)) return;
            const input = await readRequestData(request);
            const id = typeof input.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.id) ? input.id : randomUUID();
            const plan = validPlan(input, id);
            if (!plan) return sendJson(response, 400, { error: "Paket adı, açıklama, geçerli fiyat ve en az bir özellik gerekli." });
            const plans = await readJson(packagesPath, starterPlans);
            const planIndex = plans.findIndex((entry) => entry.id === id);
            if (planIndex === -1) plans.push(plan);
            else plans[planIndex] = plan;
            await writeJson(packagesPath, plans);
            return sendJson(response, 200, { plan });
        }
        if (request.method === "DELETE" && /^\/api\/admin\/packages\/[a-zA-Z0-9_-]{1,80}$/.test(url.pathname)) {
            if (!hasExpectedOrigin(request, response, baseUrl)) return;
            const id = decodeURIComponent(url.pathname.split("/").at(-1));
            const plans = await readJson(packagesPath, starterPlans);
            await writeJson(packagesPath, plans.filter((plan) => plan.id !== id));
            return sendJson(response, 200, { ok: true });
        }
    }

    if (request.method === "POST" && url.pathname === "/api/payments/paytr/create") {
        if (!hasExpectedOrigin(request, response, baseUrl)) return;
        const merchantId = process.env.PAYTR_MERCHANT_ID;
        const merchantKey = process.env.PAYTR_MERCHANT_KEY;
        const merchantSalt = process.env.PAYTR_MERCHANT_SALT;
        if (!merchantId || !merchantKey || !merchantSalt) return sendJson(response, 503, { error: "PayTR bilgileri .env içinde ayarlanmamış." });
        const input = await readRequestData(request);
        const termsAccepted = input.paymentTermsAccepted === true && input.paymentTermsVersion === paymentTermsVersion;
        const privacyNoticeRead = input.privacyNoticeRead === true && input.privacyVersion === privacyVersion;
        if (!termsAccepted || !privacyNoticeRead) {
            return sendJson(response, 400, { error: "Ödeme koşullarını kabul edip güncel gizlilik aydınlatma metnini okuduğunu onaylamalısın." });
        }
        const amount = Number(input.amount);
        const email = String(input.email || "").trim().toLowerCase();
        let currency = String(input.currency || "TL").trim().toUpperCase();
        if (currency === "TRY") currency = "TL";
        const allowedCurrencies = new Set(["TL", "USD", "EUR"]);
        if (!allowedCurrencies.has(currency)) currency = "TL";

        const minAmount = currency === "TL" ? 25 : 1;
        const maxAmount = currency === "TL" ? 50_000 : 5_000;
        if (!Number.isInteger(amount) || amount < minAmount || amount > maxAmount) {
            return sendJson(response, 400, {
                error: currency === "TL"
                    ? "Destek tutarı 25 TL ile 50.000 TL arasında tam sayı olmalı."
                    : `Destek tutarı 1 ile 5.000 ${currency} arasında tam sayı olmalı.`
            });
        }
        if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: "Geçerli bir e-posta adresi gerekli." });

        const merchantOid = makeOrderId();
        const paymentAmount = String(amount * 100);
        const itemName = currency === "TL"
            ? (coffeeAmountOptions.has(amount) ? "Ledgerly kahve desteği" : "Ledgerly özel destek")
            : "Ledgerly coffee support";
        const basket = Buffer.from(JSON.stringify([[itemName, amount.toFixed(2), 1]])).toString("base64");
        const testMode = process.env.PAYTR_TEST_MODE === "0" ? "0" : "1";
        const token = makePaytrToken({ merchantId, merchantKey, merchantSalt, userIp: getRemoteAddress(request), merchantOid, email, amount: paymentAmount, basket, testMode, currency });
        const params = new URLSearchParams({
            merchant_id: merchantId,
            user_ip: getRemoteAddress(request),
            merchant_oid: merchantOid,
            email,
            payment_amount: paymentAmount,
            paytr_token: token,
            user_basket: basket,
            debug_on: testMode,
            no_installment: "1",
            max_installment: "0",
            merchant_ok_url: `${baseUrl}/pages/payment-result.html?order=${encodeURIComponent(merchantOid)}`,
            merchant_fail_url: `${baseUrl}/pages/payment-result.html?order=${encodeURIComponent(merchantOid)}`,
            timeout_limit: "30",
            currency,
            test_mode: testMode,
            lang: ["tr", "en"].includes((input.lang || "").toLowerCase()) ? input.lang.toLowerCase() : (currency === "TL" ? "tr" : "en")
        });

        const paytrResponse = await fetch("https://www.paytr.com/odeme/api/get-token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: params, signal: AbortSignal.timeout(20_000) });
        const paytrResult = await paytrResponse.json();
        if (!paytrResponse.ok || paytrResult.status !== "success" || typeof paytrResult.token !== "string") {
            console.error("PayTR token request failed", paytrResult.reason || paytrResponse.status);
            return sendJson(response, 502, { error: "PayTR ödeme oturumu oluşturulamadı. Mağaza ayarlarını kontrol edip tekrar deneyin." });
        }

        const orders = await readJson(ordersPath, {});
        const acceptedAt = new Date().toISOString();
        orders[merchantOid] = {
            id: merchantOid,
            amount,
            currency,
            status: "pending",
            createdAt: acceptedAt,
            legalAcceptance: {
                paymentTerms: { version: paymentTermsVersion, acceptedAt },
                privacyNotice: { version: privacyVersion, acknowledgedAt: acceptedAt }
            }
        };
        await writeJson(ordersPath, orders);
        return sendJson(response, 200, { iframeUrl: `https://www.paytr.com/odeme/guvenli/${encodeURIComponent(paytrResult.token)}`, merchantOid });
    }

    if (request.method === "POST" && url.pathname === "/api/payments/paytr/notify") return handlePaytrNotification(request, response);

    if (request.method === "GET" && /^\/api\/payments\/status\/[a-zA-Z0-9_-]{1,100}$/.test(url.pathname)) {
        const orderId = decodeURIComponent(url.pathname.split("/").at(-1));
        const orders = await readJson(ordersPath, {});
        const order = orders[orderId];
        if (!order) return sendJson(response, 404, { error: "Sipariş bulunamadı." });
        return sendJson(response, 200, { status: order.status });
    }

    if (request.method === "GET") return serveStatic(url.pathname, response);
    return sendJson(response, 404, { error: "Not found" });
}

await mkdir(dataDirectory, { recursive: true });
if (!existsSync(packagesPath)) await writeJson(packagesPath, starterPlans);
if (!existsSync(upcomingFeaturesPath)) await writeJson(upcomingFeaturesPath, starterUpcomingFeatures);
if (!existsSync(ordersPath)) await writeJson(ordersPath, {});
const missingMssqlSettings = ["MSSQL_SERVER", "MSSQL_DATABASE", "MSSQL_USER", "MSSQL_PASSWORD"]
    .filter((name) => !process.env[name]?.trim());
if (missingMssqlSettings.length) {
    throw new Error(`Missing SQL Server settings: ${missingMssqlSettings.join(", ")}. Set them in the server environment before starting Ledgerly.`);
}
if (!passwordResetMailConfigured()) console.warn("Password reset email is disabled until SMTP settings are configured.");
await initializeDatabase();
await migrateLegacySqliteStore();
await migrateLegacyUserStore();

const server = createServer((request, response) => {
    handler(request, response).catch((error) => {
        const requestId = randomUUID();
        const requestPath = new URL(request.url, baseUrl).pathname;
        console.error("Request failed", {
            requestId,
            method: request.method,
            path: requestPath,
            code: error.code || error.name || "UNKNOWN_ERROR",
            message: error.message,
            stack: error.stack
        });
        if (!response.headersSent && error.statusCode === 413) {
            sendJson(response, 413, {
                code: "REQUEST_TOO_LARGE",
                requestId,
                error: "İstek 8 MB dosya sınırını aşıyor."
            });
        } else if (!response.headersSent) {
            sendJson(response, 500, {
                code: error.code || "INTERNAL_SERVER_ERROR",
                requestId,
                error: "Sunucu isteği tamamlayamadı. Bu takip koduyla sunucu terminalindeki hata kaydını bul."
            });
        }
        else response.destroy();
    });
});

server.listen(port, () => console.log(`Ledgerly is running at ${baseUrl}`));
