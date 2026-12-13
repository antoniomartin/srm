export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION_INFO = {
  version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0',
  commitHash: typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'local',
  buildDate: typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : new Date().toISOString(),
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.2.0',
    date: '2026-12-13',
    title: 'Identidad visual manavend (Deep Slate Navy, Cobre y Salvia)',
    highlights: [
      'Nueva marca manavend con imagotipo M-nexus de nodos conectados y tipografía dual-weight (mana Medium + vend Bold) en Plus Jakarta Sans / Inter.',
      'Nueva paleta B2B de alto contraste para Compras: Azul Petróleo Profundo (#0F2942), Cobre Técnico (#D97706) y Verde Salvia (#0D9488).',
      'Actualización completa de PWA (icon.svg, manifest.json), PDFs ejecutivos y landing page pública.',
    ],
  },
  {
    version: '1.1.2',
    date: '2026-12-11',
    title: 'Barra lateral fija y siempre visible',
    highlights: [
      'Fijada la barra lateral izquierda al viewport (fixed + h-dvh + scroll interno) para evitar que se recorte o desaparezca la parte superior al hacer scroll o abrir fichas.',
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-11',
    title: 'Mejora en cambio de empresa de contactos',
    highlights: [
      'Al marcar un contacto como inactivo por cambio de empresa, ahora permite buscar proveedores del SRM o escribir libremente una empresa externa.',
      'Estos contactos salen automáticamente del listado/organigrama activo del proveedor y pasan a la sección «Trabajaron aquí anteriormente» mostrando su empresa de destino.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-11',
    title: 'Nueva identidad Enibond, gestión de duplicados y mejoras visuales',
    highlights: [
      'Nueva marca Enibond SRM con isotipo de aros entrelazados e icono móvil PWA integrado con la paleta índigo y esmeralda.',
      'Bloqueo automático de proveedores duplicados al crear y nuevo Detector y Gestor de Duplicados en Configuración (fusión completa o borrado).',
      'Rediseño del modal de Interacciones al estilo ejecutivo oscuro de Proveedores y Contactos.',
      'Menú lateral siempre visible al abrir fichas desde el buscador global y relaciones bidireccionales entre empresas anteriores y contactos.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-10',
    title: 'Lanzamiento oficial de Enibond SRM v1.0.0',
    highlights: [
      'Gestión integral de proveedores: homologación, evaluación OTIF/Calidad/Flexibilidad, VIES, UNSPSC y sedes secundarias.',
      'Mapa geográfico interactivo (Leaflet/OpenStreetMap) con geocodificación automática, respaldo por ciudad y ubicación manual.',
      'Fichas de contactos con jerarquía/organigrama, múltiples teléfonos y emails, intereses, relaciones personales vinculables y empresas anteriores enlazadas.',
      'Interacciones con minuta, resolución, próximos pasos, calendario sincronizado, dictado por voz y pulido opcional con IA.',
      'Importador avanzado (Excel, vCard, LinkedIn) con triaje, exportación Excel bidireccional y fichas ejecutivas PDF con mapa.',
      'Sincronización privada en Firestore de la API Key personal de Gemini y detección automática de nuevas versiones.',
    ],
  },
];
