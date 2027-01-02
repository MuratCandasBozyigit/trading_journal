import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import sql from 'mssql';
import nodemailer from 'nodemailer';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const config = resolve(root, '../tradeolog-private.env');
const key = resolve(root, '../tradeolog-private.key');
function configure() {
    process.loadEnvFile(config);
    const env = process.env;
    // Tradeolog Plesk SQL uses a self-signed certificate. Keep TLS mandatory.
    // Remove this exception when the provider installs a trusted certificate.
    env.MSSQL_ENCRYPT = 'true';
    env.MSSQL_TRUST_SERVER_CERTIFICATE = 'true';
    for (const name of ['MSSQL_DATABASE','MSSQL_USER','MSSQL_PASSWORD','SMTP_USER','SMTP_PASSWORD','SMTP_HOST']) {
        if (!env[name]?.trim()) throw new Error('Missing settings');
    }
    if (!env.APP_ENCRYPTION_KEY && existsSync(key)) env.APP_ENCRYPTION_KEY = readFileSync(key,'utf8').trim();
    return env;
}
export async function start() {
    const env = configure();
    if (Buffer.from(env.APP_ENCRYPTION_KEY || '', 'base64').length !== 32) throw Error('Key required');
    env.TRADEOLOG_PUBLIC_ROOT = root;
    await import('./server.mjs');
}
function reason(error) {
    const message = [error.message,error.originalError?.message,error.cause?.message].join(' ');
    return message.match(/self.signed|certificate has expired|unable to verify|unable to get local issuer|does not match|not in the cert|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ESERVFAIL|EAI_AGAIN|instance lookup|wrong version number|login failed|socket hang up|is not a function|connection lost|timed out/i)?.[0] || 'unspecified';
}
async function check() {
    let stage='settings';
    try {
        const env=configure();
        stage='SMTP';
        const transport=nodemailer.createTransport({host:env.SMTP_HOST,port:465,secure:true,
            auth:{user:env.SMTP_USER,pass:env.SMTP_PASSWORD},connectionTimeout:10000,socketTimeout:15000});
        try {
            await transport.verify();
            console.log('SMTP verified');
            if (process.argv.includes('--mail-test')) {
                const result = await transport.sendMail({from:env.SMTP_USER,to:env.SMTP_USER,
                    subject:'Tradeolog posta testi',text:'Tradeolog SMTP bağlantı testi. Herhangi bir işlem gerekmiyor.'});
                if(!result.accepted?.length) throw Error('Delivery rejected');
                console.log('Test message accepted');
            }
        }
        catch(error) {
            console.error('SMTP failed',error.code,reason(error));
            process.exitCode=1;
        } finally { transport.close(); }
        stage='SQL';
        const pool=await new sql.ConnectionPool({
            server:env.MSSQL_SERVER, database:env.MSSQL_DATABASE,user:env.MSSQL_USER,password:env.MSSQL_PASSWORD,
            options:{instanceName:env.MSSQL_INSTANCE,encrypt:true,trustServerCertificate:env.MSSQL_TRUST_SERVER_CERTIFICATE==='true'}
        }).connect();
        try {
            const tables=await pool.request().query("SELECT SCHEMA_NAME(schema_id) AS ownerName, name FROM sys.tables WHERE is_ms_shipped=0");
            console.log('SQL connected');
            stage='encryption key';
            const reset=process.argv[2]==='--reset-tradeolog-test-accounts';
            if(reset && (env.APP_ENCRYPTION_KEY || existsSync(key) || process.exitCode)){
                throw Error('Reset blocked');
            }
            if(!env.APP_ENCRYPTION_KEY){
                const known=['users','trades','password_reset_tokens','trusted_devices','trade_attachments','schema_metadata'];
                let occupied=false, unknown=false;
                for (const {ownerName,name} of tables.recordset) {
                    if(ownerName!=='dbo'||!known.includes(name)){
                        console.log('Unrecognized database schema');
                        unknown=true;
                        continue;
                    }
                    const rows=await pool.request().query('SELECT TOP (1) 1 AS present FROM dbo.['+name+']');
                    if(rows.recordset.length){
                        console.log('Nonempty table:',name);
                        occupied=true;
                    }
                }
                const legacy=['ledgerly.sqlite','private-users.enc.json'].some(f=>
                    ['backend/data','App_Data/tradeolog/backend/data'].some(dir=>existsSync(resolve(root,dir,f))));
                if(legacy) console.log('Legacy data file present');
                if(reset && !unknown && !legacy && tables.recordset.length===known.length){
                    stage='test account reset';
                    // Keep migration markers to prevent old accounts being imported again.
                    await pool.request().query(`
                        SET XACT_ABORT ON;
                        BEGIN TRANSACTION;
                        IF COL_LENGTH('dbo.users','wrapped_dek') IS NULL OR COL_LENGTH('dbo.users','email_index') IS NULL
                            THROW 51000, 'Unexpected application schema', 1;
                        DELETE FROM dbo.users WITH (TABLOCKX);
                        IF EXISTS (SELECT 1 FROM dbo.users) OR EXISTS (SELECT 1 FROM dbo.trades)
                           OR EXISTS (SELECT 1 FROM dbo.trade_attachments)
                           OR EXISTS (SELECT 1 FROM dbo.trusted_devices)
                           OR EXISTS (SELECT 1 FROM dbo.password_reset_tokens)
                            THROW 51001, 'Account cleanup incomplete', 1;
                        COMMIT TRANSACTION;
                    `);
                    console.log('Test accounts and dependent records cleared');
                    occupied=false;
                    stage='encryption key';
                }
                if(occupied || legacy || unknown) {
                    throw Error('Original key required');
                }
                writeFileSync(key,randomBytes(32).toString('base64'),{flag:'wx',mode:0o600});
                console.log('New key created outside web root. Back up privately.');
            } else if(Buffer.from(env.APP_ENCRYPTION_KEY,'base64').length!==32) throw Error('Invalid key');
            console.log(process.exitCode ? 'SQL ready' : 'Preflight complete');
        } finally { await pool.close(); }
    } catch(error) {
        console.error('Preflight stopped:',stage,reason(error),error.message === "Original key required" ? "Original key required" : "",String(error.code||'CHECK_CONFIGURATION').replace(/[^A-Z_0-9]/g,'').slice(0,40));
        process.exitCode=1;
    }
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await check();
