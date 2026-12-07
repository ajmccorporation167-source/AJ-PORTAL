/* =========================================================================
   AJCM | RRHH CONSULTING — INTEGRACIÓN CON SUPABASE (Leads)
   -------------------------------------------------------------------------
   Envía los datos del formulario de contacto a la tabla "leads" en Supabase
   usando la API REST nativa (PostgREST), sin SDKs ni dependencias externas.

   Columnas de la tabla: nombre, empresa, correo, servicio, mensaje, creado_en
   RLS: política "Permitir inserciones publicas" ya activa (INSERT con anon key).
   Blindaje en la base de datos (migración leads_hardening):
   · el rol público solo tiene INSERT (no puede leer, editar, borrar ni vaciar);
   · reglas de largo, formato de correo y servicio válido;
   · máximo 3 envíos por correo por hora y 20 en total cada 10 minutos.
   ========================================================================= */
(() => {
  'use strict';

  // -----------------------------------------------------------------------
  // CONFIGURACIÓN — Claves del proyecto Supabase (anon key es pública y segura
  // para el frontend; la protección real la da Row Level Security en la tabla).
  // -----------------------------------------------------------------------
  const SUPABASE_URL  = 'https://wxxazkkxwvprsginjtjb.supabase.co';
  const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind4eGF6a2t4d3ZwcnNnaW5qdGpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzYwNzIsImV4cCI6MjEwNjM1MjA3Mn0.yRoDaQYTBv4jgTmMyPfpCSekalqlUGnpP7IhwfKTdZo';
  const TABLE_NAME    = 'leads';
  const SUCCESS_MESSAGE = 'Mensaje enviado. Nuestro equipo te contactará pronto. Gracias por confiar en AJCM.';

  // -----------------------------------------------------------------------
  // UTILIDADES
  // -----------------------------------------------------------------------

  /**
   * Inserta un registro en la tabla de leads vía la API REST de Supabase.
   * Devuelve { ok: true } si fue exitoso, o { ok: false, error: string } si falló.
   */
  async function insertLead(data) {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE_NAME}`, {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          'apikey':        SUPABASE_ANON,
          'Authorization': `Bearer ${SUPABASE_ANON}`,
          'Prefer':        'return=minimal',
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const detail = await response.text();
        // PostgREST devuelve JSON { code, message, details, hint }. Lo mostramos
        // completo en consola para diagnosticar (p. ej. 23514 = regla CHECK violada).
        let info = {};
        try { info = JSON.parse(detail); } catch (_) { info = { message: detail }; }
        console.error(
          `[AJCM] Error al guardar el lead — HTTP ${response.status}`,
          { code: info.code, message: info.message, details: info.details, hint: info.hint, enviado: data }
        );
        // Límite de frecuencia de la base de datos (trigger leads_before_insert)
        if (detail.includes('rate_limit')) {
          return { ok: false, error: 'Ya recibimos tus mensajes recientes. Si necesitas algo urgente, escríbenos por WhatsApp.' };
        }
        const ref = info.code ? `${response.status}/${info.code}` : `${response.status}`;
        return { ok: false, error: `No se pudo enviar tu información. Intenta de nuevo o escríbenos por WhatsApp. (Código ${ref})` };
      }

      return { ok: true };
    } catch (err) {
      console.error('[AJCM] Error de red al enviar a Supabase (sin respuesta HTTP: CSP, CORS, bloqueador o sin internet):', err);
      return { ok: false, error: 'Error de conexión. Revisa tu internet e intenta otra vez.' };
    }
  }

  // -----------------------------------------------------------------------
  // CONEXIÓN CON EL FORMULARIO DEL DOM
  // -----------------------------------------------------------------------
  const leadForm   = document.getElementById('leadForm');
  const formStatus = document.getElementById('formStatus');

  if (!leadForm) return;

  leadForm.addEventListener('submit', async function handleSupabaseSubmit(e) {
    e.preventDefault();

    // Honeypot: una persona nunca ve este campo. Si trae texto es un bot:
    // se le muestra el mensaje de éxito para que no reintente, y no se guarda nada.
    if ((document.getElementById('fieldReference')?.value || '') !== '') {
      if (formStatus) {
        formStatus.style.color = 'var(--color-gold-soft)';
        formStatus.textContent = SUCCESS_MESSAGE;
      }
      leadForm.reset();
      return;
    }

    // Re-validar aquí por seguridad (main.js ya validó y bloqueó si hubo error)
    const nombre   = (document.getElementById('fieldName')?.value || '').trim();
    const empresa  = (document.getElementById('fieldCompany')?.value || '').trim();
    const correo   = (document.getElementById('fieldEmail')?.value || '').trim();
    const servicio = (document.getElementById('fieldService')?.value || '').trim();
    const mensaje  = (document.getElementById('fieldMessage')?.value || '').trim();

    // Validación mínima de seguridad
    if (!nombre || !empresa || !correo || !servicio) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return;

    // Desactivar botón para evitar doble envío
    const submitBtn = leadForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Enviando...';
    }

    if (formStatus) {
      formStatus.style.color = '';
      formStatus.textContent = '';
    }

    // Objeto para insertar — los nombres de las propiedades coinciden
    // EXACTAMENTE con las columnas de la tabla en Supabase.
    const leadData = {
      nombre:   nombre,
      empresa:  empresa,
      correo:   correo,
      servicio: servicio,
      mensaje:  mensaje || null,
      // "creado_en" se llena automáticamente con DEFAULT timezone('utc', now())
    };

    const result = await insertLead(leadData);

    if (result.ok) {
      if (formStatus) {
        formStatus.style.color = 'var(--color-gold-soft)';
        formStatus.textContent = SUCCESS_MESSAGE;
      }
      leadForm.reset();
    } else {
      if (formStatus) {
        formStatus.style.color = 'var(--color-error, #f0a0a0)';
        formStatus.textContent = result.error;
      }
    }

    // Reactivar botón
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enviar mensaje';
    }
  });
})();
