import nodemailer from "nodemailer";

const required = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"];
const missing = required.filter((name) => !process.env[name]?.trim() && !(name === "SMTP_PASS" && process.env.SMTP_PASSWORD?.trim()));

if (missing.length) {
    console.error(`E-posta ayarı eksik: ${missing.join(", ")}. Değerleri .env dosyasında tamamla.`);
    process.exitCode = 1;
} else {
    const port = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        console.error("SMTP_PORT geçerli bir port numarası olmalı.");
        process.exitCode = 1;
    } else {
        const password = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
        const transport = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            secure: process.env.SMTP_SECURE === "true" || (process.env.SMTP_SECURE !== "false" && port === 465),
            auth: { user: process.env.SMTP_USER, pass: password }
        });
        try {
            await transport.verify();
            console.log(`SMTP bağlantısı ve kimlik doğrulaması başarılı (${process.env.SMTP_HOST}:${port}).`);
        } catch (error) {
            console.error(`SMTP doğrulaması başarısız (${error.code || "SMTP_ERROR"}).`);
            if (error.code === "EAUTH") {
                console.error("Gmail için normal hesap şifresi değil, Google 2 Adımlı Doğrulama'dan üretilen 16 karakterli Uygulama Şifresi kullanılmalı. .env içindeki SMTP_PASS değerini yenile; şifreyi sohbete veya loga yazma.");
            } else {
                console.error("SMTP_HOST, SMTP_PORT, SMTP_SECURE ve sunucunun dış bağlantı izinlerini kontrol et.");
            }
            process.exitCode = 1;
        } finally {
            transport.close();
        }
    }
}
