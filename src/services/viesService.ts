/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ViesCheckResult {
  valid: boolean;
  name?: string;
  address?: string;
  countryCode: string;
  vatNumber: string;
  message: string;
  requestDate?: string;
}

/**
 * Consulta la base de datos oficial del VIES (Comisión Europea)
 * a través del servicio abierto y compatible con CORS de VATComply.
 * 
 * @param cifOrVat CIF o NIF de la empresa (ej. "B82345678", "ESA28015865", "FR12345678901")
 * @param defaultCountry Código de país por defecto de 2 letras (ej. "ES", "PT", "FR", "DE")
 */
export async function checkVatVies(cifOrVat: string, defaultCountry: string = 'ES'): Promise<ViesCheckResult> {
  const clean = (cifOrVat || '').trim().toUpperCase().replace(/[\s\.\-]/g, '');
  if (!clean) {
    return {
      valid: false,
      countryCode: defaultCountry,
      vatNumber: '',
      message: 'El CIF / NIF está vacío.',
    };
  }

  // Detectar prefijo de país de la UE si viene incluido en el string
  let countryCode = defaultCountry.toUpperCase();
  let vatNumber = clean;

  const matchCountry = clean.match(/^([A-Z]{2})(.+)$/);
  const EU_COUNTRIES = [
    'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'EL', 'GR', 
    'ES', 'FI', 'FR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 
    'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'
  ];

  if (matchCountry && EU_COUNTRIES.includes(matchCountry[1])) {
    countryCode = matchCountry[1] === 'GR' ? 'EL' : matchCountry[1];
    vatNumber = matchCountry[2];
  }

  const fullVat = `${countryCode}${vatNumber}`;

  try {
    const url = `https://api.vatcomply.com/vat?vat_number=${encodeURIComponent(fullVat)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Servicio VIES no disponible (HTTP ${resp.status})`);
    }

    const data = await resp.json();
    const isValid = !!data.valid;
    const name = data.name && data.name !== '---' && data.name !== 'null' ? data.name : undefined;
    const address = data.address && data.address !== '---' && data.address !== 'null' ? data.address : undefined;

    return {
      valid: isValid,
      name,
      address,
      countryCode: data.country_code || countryCode,
      vatNumber: data.vat_number || vatNumber,
      requestDate: new Date().toISOString(),
      message: isValid
        ? '✓ VIES Verificado: Operador Intracomunitario activo y registrado en la Unión Europea.'
        : '⚠️ VIES: El NIF no figura registrado en el censo de Operadores Intracomunitarios (VIES).',
    };
  } catch (err: any) {
    console.error('Error al consultar VIES:', err);
    return {
      valid: false,
      countryCode,
      vatNumber,
      message: err.message || 'Error de conexión con el servicio VIES.',
    };
  }
}
