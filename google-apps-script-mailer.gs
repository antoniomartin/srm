// =========================================================================
// SERVICIO DE CORREO PARA SRM AURA (Google Apps Script - Gratis con Gmail)
// =========================================================================
// 1. Entra en https://script.google.com con tu cuenta antoniomartin@gmail.com
// 2. Pulsa "Nuevo proyecto" y pega todo este código reemplazando el contenido
// 3. Pulsa "Implementar" -> "Nueva implementación" -> tipo "Aplicación web"
// 4. Ejecutar como: "Yo (antoniomartin@gmail.com)"
// 5. Quién tiene acceso: "Cualquier persona"
// 6. Pulsa "Implementar", autoriza los permisos de Gmail y copia la URL
//    (https://script.google.com/macros/s/.../exec) en el Panel de Supervisión
// =========================================================================

var SECRET_TOKEN = 'SRM-AURA-2026';
var SUPERADMIN_EMAIL = 'antoniomartin@gmail.com';
var APP_NAME = 'SRM Aura';

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    if (SECRET_TOKEN && data.secret !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Clave de seguridad incorrecta' });
    }

    var type = data.type || '';
    var appUrl = data.appUrl || 'https://antoniomartin.github.io/srm/';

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
