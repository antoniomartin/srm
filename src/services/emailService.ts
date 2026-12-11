/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, sanitizeForFirestore } from '../firebase';

export interface EmailServiceConfig {
  webhookUrl: string;
  secret: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface EmailSendResult {
  ok: boolean;
  notConfigured?: boolean;
  error?: string;
}

const LOCAL_URL_KEY = 'srm_email_webhook_url';
const LOCAL_SECRET_KEY = 'srm_email_webhook_secret';
export const DEFAULT_EMAIL_SECRET = 'SRM-AURA-2026';
export const SUPERADMIN_EMAIL = 'antoniomartin@gmail.com';
export const PUBLIC_APP_URL = 'https://antoniomartin.github.io/srm/';

/**
 * Generates a cryptographically strong 6-digit numeric verification code.
 */
export function generateVerificationCode(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const num = 100000 + (arr[0] % 900000);
    return String(num);
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Loads the Google Apps Script webhook configuration from Firestore (with localStorage fallback).
 */
export async function getEmailServiceConfig(): Promise<EmailServiceConfig> {
  let localUrl = '';
  let localSecret = DEFAULT_EMAIL_SECRET;
  try {
    localUrl = (localStorage.getItem(LOCAL_URL_KEY) || '').trim();
    localSecret = (localStorage.getItem(LOCAL_SECRET_KEY) || DEFAULT_EMAIL_SECRET).trim();
  } catch {}

  try {
    const snap = await getDoc(doc(db, 'app_config', 'email_service'));
    if (snap.exists()) {
      const data = snap.data() as Partial<EmailServiceConfig>;
      const webhookUrl = (data.webhookUrl || localUrl || '').trim();
      const secret = (data.secret || localSecret || DEFAULT_EMAIL_SECRET).trim();
      try {
        if (webhookUrl) localStorage.setItem(LOCAL_URL_KEY, webhookUrl);
        if (secret) localStorage.setItem(LOCAL_SECRET_KEY, secret);
      } catch {}
      return {
        webhookUrl,
        secret,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      };
    }
  } catch (err) {
    console.warn('Notice reading app_config/email_service from Firestore (using local fallback):', err);
  }

  return {
    webhookUrl: localUrl,
    secret: localSecret,
  };
}

/**
 * Saves the Google Apps Script webhook URL and secret to Firestore and localStorage.
 */
export async function saveEmailServiceConfig(
  webhookUrl: string,
  secret: string,
  updatedBy?: string
): Promise<{ savedToFirestore: boolean; error?: string }> {
  const cleanUrl = webhookUrl.trim();
  const cleanSecret = (secret || DEFAULT_EMAIL_SECRET).trim();

  try {
    if (cleanUrl) {
      localStorage.setItem(LOCAL_URL_KEY, cleanUrl);
    } else {
      localStorage.removeItem(LOCAL_URL_KEY);
    }
    localStorage.setItem(LOCAL_SECRET_KEY, cleanSecret);
  } catch {}

  try {
    await setDoc(
      doc(db, 'app_config', 'email_service'),
      sanitizeForFirestore({
        webhookUrl: cleanUrl,
        secret: cleanSecret,
        updatedAt: new Date().toISOString(),
        updatedBy: updatedBy || SUPERADMIN_EMAIL,
      }),
      { merge: true }
    );
    return { savedToFirestore: true };
  } catch (err: any) {
    console.warn('Notice saving app_config/email_service to Firestore:', err);
    return {
      savedToFirestore: false,
      error: err?.message || 'Error de permisos en Firestore',
    };
  }
}

/**
 * Sends a POST request to the configured Google Apps Script Web App.
 * Uses `text/plain;charset=utf-8` so browsers send a simple CORS request without OPTIONS preflight.
 */
async function sendViaAppsScript(
  payload: Record<string, any>,
  overrideConfig?: { webhookUrl?: string; secret?: string }
): Promise<EmailSendResult> {
  const config = overrideConfig?.webhookUrl
    ? {
        webhookUrl: overrideConfig.webhookUrl.trim(),
        secret: (overrideConfig.secret || DEFAULT_EMAIL_SECRET).trim(),
      }
    : await getEmailServiceConfig();

  if (!config.webhookUrl) {
    return {
      ok: false,
      notConfigured: true,
      error: 'El servicio de correo (Google Apps Script) aún no está configurado en el Panel de Supervisión.',
    };
  }

  if (!config.webhookUrl.startsWith('https://script.google.com/')) {
    return {
      ok: false,
      error: 'La URL configurada debe empezar por https://script.google.com/macros/s/.../exec',
    };
  }

  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        ...payload,
        secret: config.secret,
      }),
      redirect: 'follow',
    });

    const rawText = await response.text();
    try {
      const parsed = JSON.parse(rawText);
      if (parsed.ok) {
        return { ok: true };
      }
      return {
        ok: false,
        error: parsed.error || 'El script de Google devolvió un error al enviar el correo.',
      };
    } catch {
      // Si Apps Script respondió 200 pero con HTML (p. ej. permisos "Cualquier persona" mal configurados)
      if (rawText.includes('accounts.google.com') || rawText.includes('ServiceLogin')) {
        return {
          ok: false,
          error: 'El script requiere inicio de sesión. En Google Apps Script, cambia "Quién tiene acceso" a "Cualquier persona".',
        };
      }
      if (response.ok) {
        return { ok: true };
      }
      return {
        ok: false,
        error: `Error HTTP ${response.status} al contactar con Google Apps Script.`,
      };
    }
  } catch (err: any) {
    console.error('Error calling Google Apps Script email service:', err);
    return {
      ok: false,
      error:
        'No se pudo conectar con la URL de Google Apps Script. Verifica que la implementación esté activa y con acceso para "Cualquier persona".',
    };
  }
}

export async function sendVerificationCodeEmail(userEmail: string, code: string): Promise<EmailSendResult> {
  return sendViaAppsScript({
    type: 'verify_code',
    to: userEmail,
    code,
    appUrl: typeof window !== 'undefined' ? window.location.href.split('?')[0] : PUBLIC_APP_URL,
  });
}

export async function sendNewUserAdminAlert(userEmail: string, userUid: string): Promise<EmailSendResult> {
  return sendViaAppsScript({
    type: 'new_user_alert',
    to: SUPERADMIN_EMAIL,
    userEmail,
    userUid,
    appUrl: typeof window !== 'undefined' ? window.location.href.split('?')[0] : PUBLIC_APP_URL,
  });
}

export async function sendUserApprovedEmail(userEmail: string): Promise<EmailSendResult> {
  return sendViaAppsScript({
    type: 'user_approved',
    to: userEmail,
    appUrl: typeof window !== 'undefined' ? window.location.href.split('?')[0] : PUBLIC_APP_URL,
  });
}

export async function sendTestEmail(
  toEmail: string,
  webhookUrlOverride?: string,
  secretOverride?: string
): Promise<EmailSendResult> {
  return sendViaAppsScript(
    {
      type: 'test',
      to: toEmail,
      appUrl: typeof window !== 'undefined' ? window.location.href.split('?')[0] : PUBLIC_APP_URL,
    },
    webhookUrlOverride ? { webhookUrl: webhookUrlOverride, secret: secretOverride } : undefined
  );
}

/**
 * Generates the exact Google Apps Script code ready to paste in script.google.com.
 */
export function getAppsScriptTemplate(secret = DEFAULT_EMAIL_SECRET): string {
  const safeSecret = (secret || DEFAULT_EMAIL_SECRET).replace(/'/g, "\\'");
  return `// =========================================================================
// SERVICIO DE CORREO PARA ENIBOND SRM (Google Apps Script - Gratis con Gmail)
// =========================================================================
// 1. Pega este código en https://script.google.com (Nuevo proyecto)
// 2. Pulsa "Implementar" -> "Nueva implementación" -> "Aplicación web"
// 3. Ejecutar como: "Yo (${SUPERADMIN_EMAIL})"
// 4. Quién tiene acceso: "Cualquier persona"
// 5. Copia la URL resultante (https://script.google.com/macros/s/.../exec)
//    y pégala en el Panel de Supervisión de Enibond SRM.
// =========================================================================

var SECRET_TOKEN = '${safeSecret}';
var SUPERADMIN_EMAIL = '${SUPERADMIN_EMAIL}';
var APP_NAME = 'Enibond SRM';

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    if (SECRET_TOKEN && data.secret !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Clave de seguridad incorrecta' });
    }

    var type = data.type || '';
    var appUrl = data.appUrl || '${PUBLIC_APP_URL}';

    if (type === 'verify_code') {
      var to = data.to;
      var code = data.code;
      if (!to || !code) return jsonResponse({ ok: false, error: 'Faltan datos (to/code)' });

      MailApp.sendEmail({
        to: to,
        name: APP_NAME,
        subject: '🔐 Tu código de verificación para ' + APP_NAME + ': ' + code,
        htmlBody:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff;">' +
            '<div style="background:#4f46e5;color:#ffffff;padding:22px 24px;text-align:center;">' +
              '<h2 style="margin:0;font-size:20px;">' + APP_NAME + ' — Verificación de Correo</h2>' +
            '</div>' +
            '<div style="padding:26px 24px;color:#334155;">' +
              '<p style="font-size:15px;margin-top:0;">Hola,</p>' +
              '<p style="font-size:14px;line-height:1.6;">Introduce el siguiente código de 6 dígitos en la pantalla de registro de <strong>' + APP_NAME + '</strong> para confirmar tu dirección de correo electrónico:</p>' +
              '<div style="text-align:center;margin:24px 0;">' +
                '<span style="display:inline-block;font-size:34px;font-weight:900;letter-spacing:10px;color:#1e1b4b;background:#eef2ff;border:2px solid #c7d2fe;padding:14px 28px;border-radius:12px;">' + code + '</span>' +
              '</div>' +
              '<p style="font-size:13px;color:#64748b;line-height:1.5;">Este código caduca en 30 minutos. Una vez validado tu correo, el superadministrador revisará y activará tu acceso.</p>' +
            '</div>' +
          '</div>'
      });
      return jsonResponse({ ok: true });
    }

    if (type === 'new_user_alert') {
      var userEmail = data.userEmail || 'desconocido';
      var userUid = data.userUid || '';
      var fecha = Utilities.formatDate(new Date(), 'Europe/Madrid', 'dd/MM/yyyy HH:mm');

      MailApp.sendEmail({
        to: data.to || SUPERADMIN_EMAIL,
        name: APP_NAME + ' Notificaciones',
        subject: '🔔 Nueva solicitud de acceso en ' + APP_NAME + ': ' + userEmail,
        htmlBody:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff;">' +
            '<div style="background:#0f172a;color:#ffffff;padding:22px 24px;text-align:center;">' +
              '<h2 style="margin:0;font-size:20px;">Nueva Cuenta Pendiente de Aprobación</h2>' +
            '</div>' +
            '<div style="padding:24px;color:#334155;">' +
              '<p style="font-size:15px;margin-top:0;">Hola <strong>Antonio</strong>,</p>' +
              '<p style="font-size:14px;line-height:1.6;">Se ha registrado un nuevo usuario en <strong>' + APP_NAME + '</strong> y está esperando tu aprobación:</p>' +
              '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px 16px;margin:18px 0;font-size:14px;">' +
                '<p style="margin:6px 0;"><strong>📧 Email:</strong> ' + userEmail + '</p>' +
                '<p style="margin:6px 0;"><strong>📅 Fecha:</strong> ' + fecha + '</p>' +
                '<p style="margin:6px 0;"><strong>⏳ Estado:</strong> Pendiente de aprobación</p>' +
                (userUid ? '<p style="margin:6px 0;font-size:12px;color:#64748b;"><strong>UID:</strong> ' + userUid + '</p>' : '') +
              '</div>' +
              '<div style="text-align:center;margin-top:22px;">' +
                '<a href="' + appUrl + '" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px;font-size:14px;">Abrir Panel de Supervisión</a>' +
              '</div>' +
            '</div>' +
          '</div>'
      });
      return jsonResponse({ ok: true });
    }

    if (type === 'user_approved') {
      var approvedEmail = data.to;
      if (!approvedEmail) return jsonResponse({ ok: false, error: 'Falta email de destino' });

      MailApp.sendEmail({
        to: approvedEmail,
        name: APP_NAME,
        subject: '✅ Tu cuenta en ' + APP_NAME + ' ha sido aprobada',
        htmlBody:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff;">' +
            '<div style="background:#10b981;color:#ffffff;padding:22px 24px;text-align:center;">' +
              '<h2 style="margin:0;font-size:20px;">¡Cuenta Activada!</h2>' +
            '</div>' +
            '<div style="padding:24px;color:#334155;">' +
              '<p style="font-size:15px;margin-top:0;">Hola,</p>' +
              '<p style="font-size:14px;line-height:1.6;">Tu cuenta <strong>' + approvedEmail + '</strong> en <strong>' + APP_NAME + '</strong> ha sido aprobada por el superadministrador. Ya puedes acceder normalmente.</p>' +
              '<div style="text-align:center;margin-top:22px;">' +
                '<a href="' + appUrl + '" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px;font-size:14px;">Entrar en ' + APP_NAME + '</a>' +
              '</div>' +
            '</div>' +
          '</div>'
      });
      return jsonResponse({ ok: true });
    }

    if (type === 'test') {
      MailApp.sendEmail({
        to: data.to || SUPERADMIN_EMAIL,
        name: APP_NAME,
        subject: '✅ Prueba correcta: Servicio de correo de ' + APP_NAME + ' activo',
        htmlBody:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;padding:24px;background:#ffffff;">' +
            '<h2 style="color:#4f46e5;margin-top:0;">¡Conexión funcionando al 100%!</h2>' +
            '<p style="font-size:14px;color:#334155;">El servicio de correo de <strong>' + APP_NAME + '</strong> mediante Google Apps Script está correctamente conectado y listo para enviar códigos de verificación, avisos al superadministrador y notificaciones de aprobación.</p>' +
          '</div>'
      });
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Tipo de correo no reconocido: ' + type });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: APP_NAME + ' Email Service' });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
`;
}
