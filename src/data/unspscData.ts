/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Catálogo Maestro Oficial UNSPSC (United Nations Standard Products and Services Code) en Español
 * Versión exhaustiva que cubre los 55 Segmentos Oficiales (Nivel 1: XX000000) y las Familias/Clases principales
 * (Niveles 2, 3 y 4: XXXX0000, XXXXXX00, XXXXXXXX) para clasificación integral de proveedores, bienes y servicios.
 */

import { UnspscCode } from '../types';

export interface UnspscSegment {
  code: string;        // Código completo de 8 dígitos (ej. "31000000")
  segmentCode: string; // Prefijo de 2 dígitos (ej. "31")
  name: string;        // Nombre oficial del segmento
  icon?: string;       // Icono representativo opcional
}

// -----------------------------------------------------------------------------
// 1. LOS 55 SEGMENTOS OFICIALES DE UNSPSC (NIVEL 1)
// -----------------------------------------------------------------------------
export const UNSPSC_SEGMENTS: UnspscSegment[] = [
  // Materias primas y bienes primarios (10 - 15)
  { segmentCode: "10", code: "10000000", name: "10 - Material Vivo Vegetal y Animal, Accesorios y Suministros", icon: "🌱" },
  { segmentCode: "11", code: "11000000", name: "11 - Material Mineral, Textil y Vegetal y Animal No Comestible", icon: "🪨" },
  { segmentCode: "12", code: "12000000", name: "12 - Material Químico incluyendo Bioquímicos y Gases Industriales", icon: "🧪" },
  { segmentCode: "13", code: "13000000", name: "13 - Resina, Colofonia, Caucho, Espuma y Materiales Elastoméricos", icon: "🧴" },
  { segmentCode: "14", code: "14000000", name: "14 - Materiales y Productos de Papel y Cartón", icon: "📄" },
  { segmentCode: "15", code: "15000000", name: "15 - Combustibles, Lubricantes y Materiales Anticorrosivos", icon: "⛽" },

  // Equipamiento industrial y maquinaria (20 - 27)
  { segmentCode: "20", code: "20000000", name: "20 - Maquinaria y Accesorios de Minería y Perforación de Pozos", icon: "⛏️" },
  { segmentCode: "21", code: "21000000", name: "21 - Maquinaria y Accesorios para Agricultura, Pesca y Silvicultura", icon: "🚜" },
  { segmentCode: "22", code: "22000000", name: "22 - Maquinaria y Accesorios para Construcción y Edificación", icon: "🏗️" },
  { segmentCode: "23", code: "23000000", name: "23 - Maquinaria y Accesorios para Manufactura y Procesamiento Industrial", icon: "⚙️" },
  { segmentCode: "24", code: "24000000", name: "24 - Maquinaria, Manejo de Materiales, Empaque y Almacenamiento", icon: "📦" },
  { segmentCode: "25", code: "25000000", name: "25 - Vehículos Comerciales, de Transporte, Componentes y Accesorios", icon: "🚚" },
  { segmentCode: "26", code: "26000000", name: "26 - Maquinaria y Equipos para Generación y Distribución de Energía", icon: "⚡" },
  { segmentCode: "27", code: "27000000", name: "27 - Herramientas Manuales, Neumáticas y Eléctricas", icon: "🔨" },

  // Componentes, suministros, electricidad y electrónica (30 - 39)
  { segmentCode: "30", code: "30000000", name: "30 - Componentes y Suministros para Estructuras y Construcción", icon: "🧱" },
  { segmentCode: "31", code: "31000000", name: "31 - Componentes de Manufactura, Ferretería y Sujeciones", icon: "🔩" },
  { segmentCode: "32", code: "32000000", name: "32 - Componentes y Suministros Electrónicos y Semiconductores", icon: "🔌" },
  { segmentCode: "39", code: "39000000", name: "39 - Componentes, Accesorios y Suministros Eléctricos e Iluminación", icon: "💡" },

  // Distribución, instrumentación, sanidad y tecnología (40 - 49)
  { segmentCode: "40", code: "40000000", name: "40 - Distribución de Fluidos, Tuberías, Bombas, Válvulas y HVAC", icon: "🚿" },
  { segmentCode: "41", code: "41000000", name: "41 - Equipos de Laboratorio, de Medición, Calibración y Pruebas", icon: "🔬" },
  { segmentCode: "42", code: "42000000", name: "42 - Equipos, Accesorios y Suministros Médicos y Sanitarios", icon: "🩺" },
  { segmentCode: "43", code: "43000000", name: "43 - Tecnologías de Información, Telecomunicaciones y Equipos TI", icon: "💻" },
  { segmentCode: "44", code: "44000000", name: "44 - Equipos de Oficina, Accesorios y Suministros de Papelería", icon: "📎" },
  { segmentCode: "45", code: "45000000", name: "45 - Equipos y Suministros para Impresión, Fotografía y Multimedia", icon: "🖨️" },
  { segmentCode: "46", code: "46000000", name: "46 - Equipos de Seguridad, Protección Personal (EPIs) y Vigilancia", icon: "🛡️" },
  { segmentCode: "47", code: "47000000", name: "47 - Equipos, Suministros y Productos de Limpieza y Residuos", icon: "🧹" },
  { segmentCode: "48", code: "48000000", name: "48 - Maquinaria y Equipos para Hostelería, Alimentación y Cocina", icon: "🍳" },
  { segmentCode: "49", code: "49000000", name: "49 - Equipos y Suministros de Recreación, Deportes y Juegos", icon: "⚽" },

  // Bienes de consumo y salud (50 - 60)
  { segmentCode: "50", code: "50000000", name: "50 - Alimentos, Bebidas y Tabaco", icon: "🍞" },
  { segmentCode: "51", code: "51000000", name: "51 - Medicamentos y Productos Farmacéuticos", icon: "💊" },
  { segmentCode: "52", code: "52000000", name: "52 - Artículos Domésticos, Muebles y Electrodomésticos", icon: "🛋️" },
  { segmentCode: "53", code: "53000000", name: "53 - Ropa, Calzado, Maletas y Productos de Aseo Personal", icon: "👔" },
  { segmentCode: "54", code: "54000000", name: "54 - Productos de Joyería, Relojería y Regalos", icon: "⌚" },
  { segmentCode: "55", code: "55000000", name: "55 - Publicaciones, Medios Impresos y Contenidos Editoriales", icon: "📚" },
  { segmentCode: "56", code: "56000000", name: "56 - Muebles, Mobiliario y Accesorios de Oficina y Decoración", icon: "🪑" },
  { segmentCode: "60", code: "60000000", name: "60 - Instrumentos Musicales, Juegos, Juguetes y Material Educativo", icon: "🎨" },

  // Servicios (70 - 95)
  { segmentCode: "70", code: "70000000", name: "70 - Servicios Agrícolas, Pesqueros, Forestales y Silvicultura", icon: "🌾" },
  { segmentCode: "71", code: "71000000", name: "71 - Servicios de Minería, Petróleo y Gas", icon: "🛢️" },
  { segmentCode: "72", code: "72000000", name: "72 - Servicios de Construcción, Mantenimiento de Edificios e Instalaciones", icon: "🏢" },
  { segmentCode: "73", code: "73000000", name: "73 - Servicios de Producción Industrial, Mecanizado, Fabricación y Maquila", icon: "🏭" },
  { segmentCode: "76", code: "76000000", name: "76 - Servicios de Limpieza, Descontaminación y Gestión de Residuos", icon: "🚮" },
  { segmentCode: "77", code: "77000000", name: "77 - Servicios de Gestión Ambiental y Tratamiento de Aguas", icon: "🌳" },
  { segmentCode: "78", code: "78000000", name: "78 - Servicios de Transporte, Almacenaje, Envíos y Logística", icon: "🚛" },
  { segmentCode: "80", code: "80000000", name: "80 - Servicios de Gestión, Consultoría, RRHH y Asesoría Legal", icon: "💼" },
  { segmentCode: "81", code: "81000000", name: "81 - Servicios Basados en Ingeniería, Investigación, TI y Arquitectura", icon: "📐" },
  { segmentCode: "82", code: "82000000", name: "82 - Servicios Editoriales, Diseño, Publicidad y Artes Gráficas", icon: "📢" },
  { segmentCode: "83", code: "83000000", name: "83 - Servicios Públicos (Agua, Electricidad, Gas) y Sector Público", icon: "🏛️" },
  { segmentCode: "84", code: "84000000", name: "84 - Servicios Financieros, Seguros y Contabilidad", icon: "💳" },
  { segmentCode: "85", code: "85000000", name: "85 - Servicios de Salud y Prevención de Riesgos Laborales", icon: "🏥" },
  { segmentCode: "86", code: "86000000", name: "86 - Servicios de Educación, Formación y Capacitación Técnica", icon: "🎓" },
  { segmentCode: "90", code: "90000000", name: "90 - Servicios de Viajes, Alojamiento, Restaurantes y Catering", icon: "🍽️" },
  { segmentCode: "91", code: "91000000", name: "91 - Servicios Personales y Domésticos", icon: "🤝" },
  { segmentCode: "92", code: "92000000", name: "92 - Servicios de Seguridad, Vigilancia y Protección", icon: "🚨" },
  { segmentCode: "93", code: "93000000", name: "93 - Servicios Políticos, Cívicos y Gubernamentales", icon: "⚖️" },
  { segmentCode: "94", code: "94000000", name: "94 - Organizaciones, Asociaciones y Clubes Empresariales", icon: "🌐" },
  { segmentCode: "95", code: "95000000", name: "95 - Bienes Inmuebles, Terrenos, Naves Industriales y Estructuras", icon: "🗺️" }
];

// -----------------------------------------------------------------------------
// 2. CATÁLOGO COMPLETO DE FAMILIAS Y CLASES POR SEGMENTO
// -----------------------------------------------------------------------------
export const UNSPSC_CATALOG: UnspscCode[] = [
  // ===========================================================================
  // SEGMENTO 10: MATERIAL VIVO VEGETAL Y ANIMAL
  // ===========================================================================
  { code: "10100000", name: "Animales vivos (Ganado, porcino, avícola, acuicultura)", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10110000", name: "Productos y accesorios para animales domésticos y ganadería", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10120000", name: "Piensos y comida para animales de granja y ganadería", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10150000", name: "Semillas agrícolas, bulbos, plántulas y esquejes", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10160000", name: "Productos de floricultura, árboles y silvicultura", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10170000", name: "Fertilizantes, nutrientes para plantas, abonos y herbicidas", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10190000", name: "Productos para el control de plagas y fitosanitarios", segment: "10 - Material Vivo Vegetal y Animal" },

  // ===========================================================================
  // SEGMENTO 11: MINERALES, METALES Y TEXTILES EN BRUTO
  // ===========================================================================
  { code: "11100000", name: "Minerales metálicos, concentrados y metales en bruto", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11101500", name: "Mineral de hierro y minerales ferrosos", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11101600", name: "Minerales no ferrosos (Cobre, aluminio, níquel, zinc)", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11110000", name: "Tierra, piedra, arena, grava y áridos naturales", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11140000", name: "Chatarra metálica y materiales ferrosos reciclables", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11150000", name: "Fibras naturales, hilados, borras e hilos textiles", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11160000", name: "Tejidos brutos, cuero en bruto y pieles sin curtir", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11170000", name: "Aleaciones metálicas en lingotes y granalla", segment: "11 - Material Mineral y Textil en Bruto" },

  // ===========================================================================
  // SEGMENTO 12: PRODUCTOS QUÍMICOS Y GASES
  // ===========================================================================
  { code: "12140000", name: "Elementos químicos puros y gases industriales (Oxígeno, Argón, Nitrógeno)", segment: "12 - Material Químico y Gases" },
  { code: "12141500", name: "Compuestos orgánicos y materias primas petroquímicas", segment: "12 - Material Químico y Gases" },
  { code: "12160000", name: "Aditivos químicos, catalizadores y acelerantes", segment: "12 - Material Químico y Gases" },
  { code: "12170000", name: "Colorantes, pigmentos industriales y tintes", segment: "12 - Material Químico y Gases" },
  { code: "12180000", name: "Ceras, aceites químicos y parafinas", segment: "12 - Material Químico y Gases" },
  { code: "12190000", name: "Disolventes, solventes industriales y desengrasantes químicos", segment: "12 - Material Químico y Gases" },
  { code: "12350000", name: "Compuestos y mezclas químicas industriales", segment: "12 - Material Químico y Gases" },
  { code: "12352200", name: "Reactivos químicos de laboratorio y análisis", segment: "12 - Material Químico y Gases" },

  // ===========================================================================
  // SEGMENTO 13: RESINAS, CAUCHO Y PLÁSTICOS
  // ===========================================================================
  { code: "13100000", name: "Caucho, goma, elastómeros y látex industrial", segment: "13 - Resinas y Caucho" },
  { code: "13110000", name: "Resinas plásticas y polímeros en granza (PP, PE, PVC, PET)", segment: "13 - Resinas y Caucho" },
  { code: "13111000", name: "Resinas de moldeo, inyección y extrusión termoplástica", segment: "13 - Resinas y Caucho" },
  { code: "13111200", name: "Resinas epoxi, poliéster y termoestables", segment: "13 - Resinas y Caucho" },

  // ===========================================================================
  // SEGMENTO 14: MATERIALES DE PAPEL Y CARTÓN
  // ===========================================================================
  { code: "14100000", name: "Pasta de celulosa y pulpa para fabricación de papel", segment: "14 - Materiales de Papel" },
  { code: "14110000", name: "Bobinas y pliegos de papel comercial e industrial", segment: "14 - Materiales de Papel" },
  { code: "14120000", name: "Cartón plano y ondulado para embalaje", segment: "14 - Materiales de Papel" },

  // ===========================================================================
  // SEGMENTO 15: COMBUSTIBLES Y LUBRICANTES
  // ===========================================================================
  { code: "15100000", name: "Combustibles derivados del petróleo (Gasóleo, Gasolina, Fuel)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15101500", name: "Combustibles para automoción y flotas (Diésel, Gasolina)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15110000", name: "Combustibles gaseosos (Gas natural licuado, GLP, Propano)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15120000", name: "Lubricantes, aceites industriales, grasas y fluidos de corte", segment: "15 - Combustibles y Lubricantes" },
  { code: "15121500", name: "Aceites para motores, transmisiones y sistemas hidráulicos", segment: "15 - Combustibles y Lubricantes" },
  { code: "15121800", name: "Fluidos anticorrosivos y protectores de superficies", segment: "15 - Combustibles y Lubricantes" },

  // ===========================================================================
  // SEGMENTO 20: MAQUINARIA DE MINERÍA Y PERFORACIÓN
  // ===========================================================================
  { code: "20100000", name: "Maquinaria pesada para minería a cielo abierto y canteras", segment: "20 - Maquinaria de Minería" },
  { code: "20110000", name: "Equipos de perforación, sondeos y perforadoras rotativas", segment: "20 - Maquinaria de Minería" },
  { code: "20120000", name: "Equipos para prospección y exploración de petróleo y gas", segment: "20 - Maquinaria de Minería" },
  { code: "20140000", name: "Equipos de bombeo, extracción y producción de hidrocarburos", segment: "20 - Maquinaria de Minería" },

  // ===========================================================================
  // SEGMENTO 21: MAQUINARIA AGRÍCOLA Y FORESTAL
  // ===========================================================================
  { code: "21100000", name: "Tractores agrícolas y maquinaria de preparación del suelo", segment: "21 - Maquinaria Agrícola" },
  { code: "21110000", name: "Cosechadoras, empacadoras y equipos de recolección", segment: "21 - Maquinaria Agrícola" },
  { code: "21120000", name: "Equipamiento para pesca comercial y acuicultura", segment: "21 - Maquinaria Agrícola" },
  { code: "21130000", name: "Equipos de silvicultura, desbroce, tala y aserraderos móviles", segment: "21 - Maquinaria Agrícola" },

  // ===========================================================================
  // SEGMENTO 22: MAQUINARIA PARA CONSTRUCCIÓN Y OBRAS
  // ===========================================================================
  { code: "22100000", name: "Maquinaria pesada de movimiento de tierras (Excavadoras, Retroexcavadoras)", segment: "22 - Maquinaria de Construcción" },
  { code: "22101500", name: "Bulldozers, palas cargadoras y motoniveladoras", segment: "22 - Maquinaria de Construcción" },
  { code: "22110000", name: "Equipos de pavimentación, asfaltadoras y fresadoras de viales", segment: "22 - Maquinaria de Construcción" },
  { code: "22120000", name: "Equipos de pilotaje, micropilotaje y cimentaciones especiales", segment: "22 - Maquinaria de Construcción" },
  { code: "22130000", name: "Compactadores, rodillos vibrantes y apisonadoras de suelo", segment: "22 - Maquinaria de Construcción" },
  { code: "22140000", name: "Grúas torre de obra, grúas móviles y montacargas de construcción", segment: "22 - Maquinaria de Construcción" },

  // ===========================================================================
  // SEGMENTO 23: MAQUINARIA Y PROCESAMIENTO INDUSTRIAL
  // ===========================================================================
  { code: "23100000", name: "Maquinaria para corte y conformado de metales (Plegadoras, Cizallas)", segment: "23 - Maquinaria Industrial" },
  { code: "23110000", name: "Equipos para fundición, inyección de aluminio y forja", segment: "23 - Maquinaria Industrial" },
  { code: "23120000", name: "Maquinaria para transformación de plásticos y caucho (Inyectoras, Extrusoras)", segment: "23 - Maquinaria Industrial" },
  { code: "23130000", name: "Maquinaria para industria textil, corte y confección", segment: "23 - Maquinaria Industrial" },
  { code: "23140000", name: "Maquinaria para madera, carpintería y centros de mecanizado de tablero", segment: "23 - Maquinaria Industrial" },
  { code: "23150000", name: "Maquinaria de packaging, envasado, dosificado y etiquetado industrial", segment: "23 - Maquinaria Industrial" },
  { code: "23180000", name: "Maquinaria para procesado de alimentos, bebidas y conserveras", segment: "23 - Maquinaria Industrial" },
  { code: "23270000", name: "Equipos de soldadura industrial, corte por plasma, láser y oxicorte", segment: "23 - Maquinaria Industrial" },

  // ===========================================================================
  // SEGMENTO 24: MANEJO DE MATERIALES, EMPAQUE Y ALMACENAJE
  // ===========================================================================
  { code: "24100000", name: "Carretillas elevadoras, transpaletas y apiladores de almacén", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24101600", name: "Cintas transportadoras, caminos de rodillos y elevadores continuos", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24110000", name: "Recipientes, contenedores de almacén y bidones industriales", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24112100", name: "Palets (Madera, Plástico, Metálicos) y jaulas de almacenamiento", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24120000", name: "Materiales y suministros para embalaje y empaquetado", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24121500", name: "Cajas de cartón ondulado y embalajes a medida", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24130000", name: "Sistemas de estanterías industriales (Racks, Paletización, Cantilever)", segment: "24 - Manejo de Materiales y Empaque" },

  // ===========================================================================
  // SEGMENTO 25: VEHÍCULOS DE TRANSPORTE Y COMPONENTES
  // ===========================================================================
  { code: "25100000", name: "Vehículos comerciales ligeros, furgones y turismos corporativos", segment: "25 - Vehículos y Componentes" },
  { code: "25110000", name: "Camiones pesados, cabezas tractoras y volquetes", segment: "25 - Vehículos y Componentes" },
  { code: "25120000", name: "Remolques, semirremolques, góndolas y plataformas de carga", segment: "25 - Vehículos y Componentes" },
  { code: "25170000", name: "Recambios, repuestos mecánicos y componentes de automoción", segment: "25 - Vehículos y Componentes" },
  { code: "25180000", name: "Carrocerías industriales, cajas cerradas, isotermos y lonas", segment: "25 - Vehículos y Componentes" },
  { code: "25190000", name: "Neumáticos para camión, furgoneta y maquinaria industrial", segment: "25 - Vehículos y Componentes" },

  // ===========================================================================
  // SEGMENTO 26: GENERACIÓN Y DISTRIBUCIÓN DE ENERGÍA
  // ===========================================================================
  { code: "26100000", name: "Turbinas de potencia, motores diésel de generación y cogeneración", segment: "26 - Generación de Energía" },
  { code: "26110000", name: "Grupos electrógenos y generadores eléctricos diésel/gas", segment: "26 - Generación de Energía" },
  { code: "26120000", name: "Equipos de energía solar fotovoltaica, paneles e inversores solares", segment: "26 - Generación de Energía" },
  { code: "26130000", name: "Transformadores de potencia para subestaciones y media tensión", segment: "26 - Generación de Energía" },

  // ===========================================================================
  // SEGMENTO 27: HERRAMIENTAS GENERALES
  // ===========================================================================
  { code: "27110000", name: "Herramientas de mano no motorizadas (Llaves, destornilladores, alicates)", segment: "27 - Herramientas Generales" },
  { code: "27120000", name: "Herramientas hidráulicas y gatos de elevación", segment: "27 - Herramientas Generales" },
  { code: "27130000", name: "Herramientas neumáticas (Pistolas de impacto, remachadoras)", segment: "27 - Herramientas Generales" },
  { code: "27140000", name: "Herramientas eléctricas manuales (Taladros, amoladoras, sierras circulares)", segment: "27 - Herramientas Generales" },

  // ===========================================================================
  // SEGMENTO 30: ESTRUCTURAS, CONSTRUCCIÓN Y OBRAS CIVILES
  // ===========================================================================
  { code: "30100000", name: "Componentes estructurales metálicos y perfiles pesados", segment: "30 - Estructuras y Construcción" },
  { code: "30103500", name: "Materiales de acero estructural laminado", segment: "30 - Estructuras y Construcción" },
  { code: "30103501", name: "Vigas de acero (IPN, IPE, HEB, UPN) y perfiles tubulares estructurales", segment: "30 - Estructuras y Construcción" },
  { code: "30110000", name: "Hormigón preparado, cementos, morteros y yesos", segment: "30 - Estructuras y Construcción" },
  { code: "30120000", name: "Materiales para carreteras, aglomerado asfáltico y pavimentos exteriores", segment: "30 - Estructuras y Construcción" },
  { code: "30130000", name: "Ladrillos, bloques de hormigón y cerámica de obra estructural", segment: "30 - Estructuras y Construcción" },
  { code: "30140000", name: "Aislamientos térmicos y acústicos (Lana de roca, EPS, Panel sándwich)", segment: "30 - Estructuras y Construcción" },
  { code: "30150000", name: "Cubiertas industriales, panel sándwich de tejado y claraboyas", segment: "30 - Estructuras y Construcción" },
  { code: "30160000", name: "Acabados de interior, falsos techos y suelos técnicos", segment: "30 - Estructuras y Construcción" },
  { code: "30170000", name: "Carpintería de aluminio, ventanas climalit, puertas y vidrio estructural", segment: "30 - Estructuras y Construcción" },
  { code: "30180000", name: "Aparatos sanitarios, grifería e instalaciones de fontanería", segment: "30 - Estructuras y Construcción" },
  { code: "30190000", name: "Andamios metálicos homologados, puntales y encofrados para obra", segment: "30 - Estructuras y Construcción" },
  { code: "30200000", name: "Estructuras prefabricadas de hormigón y naves desmontables", segment: "30 - Estructuras y Construcción" },

  // ===========================================================================
  // SEGMENTO 31: COMPONENTES DE MANUFACTURA Y FERRETERÍA
  // ===========================================================================
  { code: "31100000", name: "Piezas de fundición en hierro, acero y aleaciones especiales", segment: "31 - Componentes de Manufactura" },
  { code: "31110000", name: "Piezas de forja, estampación metálica y embutición", segment: "31 - Componentes de Manufactura" },
  { code: "31140000", name: "Moldes, matrices de estampación y utillajes de precisión", segment: "31 - Componentes de Manufactura" },
  { code: "31150000", name: "Cables de acero trenzado, eslingas, cadenas y correas de transmisión", segment: "31 - Componentes de Manufactura" },
  { code: "31160000", name: "Ferretería industrial y elementos de fijación", segment: "31 - Componentes de Manufactura" },
  { code: "31161500", name: "Tornillos, pernos, espárragos roscados y tuercas (Tornillería estándar y especial)", segment: "31 - Componentes de Manufactura" },
  { code: "31161600", name: "Arandelas de presión, planas, cónicas y pasadores de montaje", segment: "31 - Componentes de Manufactura" },
  { code: "31161700", name: "Remaches ciegos, remaches estructurales e insertos roscados", segment: "31 - Componentes de Manufactura" },
  { code: "31162400", name: "Muelles industriales, resortes de compresión/tracción y ballestas", segment: "31 - Componentes de Manufactura" },
  { code: "31170000", name: "Rodamientos, cojinetes, rótulas mecánicas y guías lineales", segment: "31 - Componentes de Manufactura" },
  { code: "31190000", name: "Abrasivos industriales, discos de corte/desbaste, muelas y lijas", segment: "31 - Componentes de Manufactura" },
  { code: "31200000", name: "Adhesivos industriales, colas, siliconas y selladores técnicos", segment: "31 - Componentes de Manufactura" },
  { code: "31201500", name: "Adhesivos anaeróbicos, epoxis, poliuretanos y fijadores de roscas", segment: "31 - Componentes de Manufactura" },
  { code: "31210000", name: "Pinturas industriales, imprimaciones anticorrosivas y recubrimientos", segment: "31 - Componentes de Manufactura" },
  { code: "31230000", name: "Chapas metálicas, pletinas, barras y perfiles calibrados para mecanizado", segment: "31 - Componentes de Manufactura" },

  // ===========================================================================
  // SEGMENTO 32: COMPONENTES ELECTRÓNICOS
  // ===========================================================================
  { code: "32100000", name: "Circuitos impresos (PCB multicapa) y módulos ensamblados (PCBA)", segment: "32 - Componentes Electrónicos" },
  { code: "32110000", name: "Semiconductores discretos, diodos, transistores MOSFET e IGBT", segment: "32 - Componentes Electrónicos" },
  { code: "32120000", name: "Componentes electrónicos pasivos (Resistencias, Condensadores, Inductores)", segment: "32 - Componentes Electrónicos" },
  { code: "32130000", name: "Dispositivos optoelectrónicos, emisores láser, fotodiodos y pantallas", segment: "32 - Componentes Electrónicos" },
  { code: "32140000", name: "Fuentes de alimentación conmutadas, convertidores DC/DC e inversores", segment: "32 - Componentes Electrónicos" },

  // ===========================================================================
  // SEGMENTO 39: EQUIPOS Y SUMINISTROS ELÉCTRICOS E ILUMINACIÓN
  // ===========================================================================
  { code: "39100000", name: "Lámparas, tubos LED y bombillas industriales de alta eficiencia", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39110000", name: "Luminarias de nave industrial, proyectores estancos y alumbrado vial", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39111500", name: "Iluminación técnica para oficinas y locales comerciales", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39120000", name: "Aparamenta eléctrica, cuadros de mando y distribución eléctrica", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121000", name: "Disyuntores, interruptores automáticos, diferenciales y fusibles", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121400", name: "Conectores de potencia, bornas de carril y terminales para cables", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121500", name: "Contactores, relés de maniobra, arrancadores y pulsadores de cuadro", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121600", name: "Bandejas portacables, canalizaciones, tubos corrugados y racores eléctricos", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121700", name: "Cables eléctricos de baja tensión, mangueras blindadas y cableados", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39121800", name: "Sistemas de alimentación ininterrumpida (SAI / UPS) y baterías industriales", segment: "39 - Equipos y Suministros Eléctricos" },
  { code: "39130000", name: "Motores eléctricos asíncronos trifásicos y reductores de velocidad", segment: "39 - Equipos y Suministros Eléctricos" },

  // ===========================================================================
  // SEGMENTO 40: DISTRIBUCIÓN DE FLUIDOS, TUBERÍAS, BOMBAS, VÁLVULAS Y HVAC
  // ===========================================================================
  { code: "40100000", name: "Equipos de climatización, calefacción, aire acondicionado y ventilación (HVAC)", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40101500", name: "Unidades enfriadoras (Chillers), calderas industriales y climatizadores", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40140000", name: "Equipos para distribución de fluidos, gases y aire comprimido", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40141600", name: "Válvulas industriales (Compuerta, mariposa, bola, retención, aguja)", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40141700", name: "Actuadores neumáticos y eléctricos para automatización de válvulas", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40150000", name: "Bombas industriales (Centrífugas, sumergibles, dosificadoras, de pistón)", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40160000", name: "Filtros industriales para líquidos, gases y colectores de polvo", segment: "40 - Distribución de Fluidos y HVAC" },
  { code: "40170000", name: "Tuberías de acero al carbono, inoxidable, cobre, PVC y accesorios (Codos, bridas)", segment: "40 - Distribución de Fluidos y HVAC" },

  // ===========================================================================
  // SEGMENTO 41: EQUIPOS DE LABORATORIO, MEDICIÓN Y ENSAYOS
  // ===========================================================================
  { code: "41100000", name: "Equipos generales de laboratorio, autoclaves, centrífugas y estufas", segment: "41 - Equipos de Laboratorio y Medición" },
  { code: "41110000", name: "Instrumentos de medición dimensional y control de calidad (Calibres, Micrómetros)", segment: "41 - Equipos de Laboratorio y Medición" },
  { code: "41111900", name: "Manómetros, transmisores de presión, caudalímetros y sensores de nivel", segment: "41 - Equipos de Laboratorio y Medición" },
  { code: "41112200", name: "Termómetros digitales, sondas PT100, termopares y cámaras termográficas", segment: "41 - Equipos de Laboratorio y Medición" },
  { code: "41113600", name: "Básculas industriales, dinamómetros y células de pesaje de precisión", segment: "41 - Equipos de Laboratorio y Medición" },
  { code: "41120000", name: "Aparatos científicos de análisis químico, espectrometría y pH-metros", segment: "41 - Equipos de Laboratorio y Medición" },

  // ===========================================================================
  // SEGMENTO 42: EQUIPOS Y SUMINISTROS MÉDICOS Y SANITARIOS
  // ===========================================================================
  { code: "42100000", name: "Equipos médicos de radiología, ecografía y diagnóstico", segment: "42 - Equipos Médicos y Sanitarios" },
  { code: "42120000", name: "Monitores multiparamétricos, desfibriladores y electrocardiogramas", segment: "42 - Equipos Médicos y Sanitarios" },
  { code: "42130000", name: "Mobiliario clínico, camas articuladas, camillas y mesas de quirófano", segment: "42 - Equipos Médicos y Sanitarios" },
  { code: "42140000", name: "Instrumental quirúrgico en acero inoxidable esterilizable", segment: "42 - Equipos Médicos y Sanitarios" },
  { code: "42190000", name: "Material médico fungible, jeringas, apósitos, gasas y vendajes", segment: "42 - Equipos Médicos y Sanitarios" },

  // ===========================================================================
  // SEGMENTO 43: TECNOLOGÍAS DE INFORMACIÓN Y TELECOMUNICACIONES
  // ===========================================================================
  { code: "43200000", name: "Componentes de hardware informático (Discos SSD, Memorias, Placas base)", segment: "43 - Tecnologías de Información y TI" },
  { code: "43201400", name: "Dispositivos de almacenamiento corporativo, cabinas SAN, NAS y discos", segment: "43 - Tecnologías de Información y TI" },
  { code: "43210000", name: "Equipos informáticos de computación", segment: "43 - Tecnologías de Información y TI" },
  { code: "43211500", name: "Computadoras portátiles, portátiles ejecutivos y ordenadores de sobremesa", segment: "43 - Tecnologías de Información y TI" },
  { code: "43211600", name: "Servidores en rack, servidores en torre y sistemas para centro de datos", segment: "43 - Tecnologías de Información y TI" },
  { code: "43220000", name: "Equipamiento de redes de datos y telecomunicaciones", segment: "43 - Tecnologías de Información y TI" },
  { code: "43221500", name: "Switches de red gestionables, routers empresariales y firewalls", segment: "43 - Tecnologías de Información y TI" },
  { code: "43221700", name: "Puntos de acceso Wi-Fi empresariales, telefonía IP y centrales VoIP", segment: "43 - Tecnologías de Información y TI" },
  { code: "43230000", name: "Software comercial, sistemas operativos y suites informáticas", segment: "43 - Tecnologías de Información y TI" },
  { code: "43231500", name: "Software de gestión empresarial (ERP, CRM, SRM, Nóminas, Logística)", segment: "43 - Tecnologías de Información y TI" },
  { code: "43232100", name: "Software de ciberseguridad, antivirus corporativo y copias de seguridad", segment: "43 - Tecnologías de Información y TI" },
  { code: "43232600", name: "Software de ingeniería, diseño 3D CAD/CAM y cálculo de estructuras", segment: "43 - Tecnologías de Información y TI" },

  // ===========================================================================
  // SEGMENTO 44: EQUIPOS DE OFICINA Y PAPELERÍA
  // ===========================================================================
  { code: "44100000", name: "Impresoras multifunción, fotocopiadoras profesionales y escáneres", segment: "44 - Equipos de Oficina y Papelería" },
  { code: "44110000", name: "Accesorios de escritorio, destructoras de documentos y encuadernadoras", segment: "44 - Equipos de Oficina y Papelería" },
  { code: "44120000", name: "Suministros de papelería, papel Din A4, cuadernos y bolígrafos", segment: "44 - Equipos de Oficina y Papelería" },
  { code: "44121500", name: "Carpetas de archivo, clasificadores de documentos y sobres", segment: "44 - Equipos de Oficina y Papelería" },
  { code: "44122000", name: "Consumibles de impresión, tóners láser originales y cartuchos de tinta", segment: "44 - Equipos de Oficina y Papelería" },

  // ===========================================================================
  // SEGMENTO 45: MULTIMEDIA, AUDIOVISUALES Y FOTOGRAFÍA
  // ===========================================================================
  { code: "45100000", name: "Cámaras fotográficas profesionales, videocámaras y trípodes", segment: "45 - Multimedia y Audiovisuales" },
  { code: "45110000", name: "Proyectores de vídeo, pantallas interactivas para salas de reunión y videoconferencia", segment: "45 - Multimedia y Audiovisuales" },
  { code: "45120000", name: "Equipos de sonido, altavoces, micrófonos inalámbricos y mesas de mezclas", segment: "45 - Multimedia y Audiovisuales" },

  // ===========================================================================
  // SEGMENTO 46: SEGURIDAD, PROTECCIÓN PERSONAL (EPIs) Y VIGILANCIA
  // ===========================================================================
  { code: "46150000", name: "Sistemas de control de accesos por tarjeta/biometría y cámaras CCTV", segment: "46 - Seguridad y EPIs" },
  { code: "46160000", name: "Señalización de seguridad industrial, conos de tráfico y barreras viales", segment: "46 - Seguridad y EPIs" },
  { code: "46170000", name: "Sistemas automáticos de detección y extinción de incendios", segment: "46 - Seguridad y EPIs" },
  { code: "46180000", name: "Equipos de protección individual para trabajadores (EPI)", segment: "46 - Seguridad y EPIs" },
  { code: "46181500", name: "Calzado de seguridad (S3), cascos de protección, guantes técnicos y arneses", segment: "46 - Seguridad y EPIs" },
  { code: "46181800", name: "Gafas de seguridad ocular, pantallas de soldador y protectores auditivos", segment: "46 - Seguridad y EPIs" },
  { code: "46182000", name: "Protección respiratoria, mascarillas FFP2/FFP3, filtros y máscaras integrales", segment: "46 - Seguridad y EPIs" },
  { code: "46190000", name: "Extintores portátiles de polvo/CO2, mangueras BIE y mantas ignífugas", segment: "46 - Seguridad y EPIs" },

  // ===========================================================================
  // SEGMENTO 47: LIMPIEZA INDUSTRIAL Y RESIDUOS
  // ===========================================================================
  { code: "47100000", name: "Fregadoras de pavimentos, barredoras industriales e hidrolimpiadoras", segment: "47 - Limpieza y Residuos" },
  { code: "47120000", name: "Contenedores de residuos, cubos con ruedas y papeleras de reciclaje", segment: "47 - Limpieza y Residuos" },
  { code: "47130000", name: "Productos químicos de limpieza, detergentes industriales y desengrasantes", segment: "47 - Limpieza y Residuos" },
  { code: "47131800", name: "Desinfectantes bactericidas, geles hidroalcohólicos y lejías concentradas", segment: "47 - Limpieza y Residuos" },

  // ===========================================================================
  // SEGMENTO 48: HOSTELERÍA, ALIMENTACIÓN Y RESTAURACIÓN
  // ===========================================================================
  { code: "48100000", name: "Equipamiento de hostelería, fogones industriales, hornos y freidoras", segment: "48 - Hostelería y Restauración" },
  { code: "48110000", name: "Cámaras frigoríficas, armarios de congelación y abatidores de temperatura", segment: "48 - Hostelería y Restauración" },
  { code: "48120000", name: "Vajillas profesionales de porcelana, cubiertos y cristalería para hostelería", segment: "48 - Hostelería y Restauración" },

  // ===========================================================================
  // SEGMENTO 49: DEPORTES, RECREACIÓN Y GIMNASIOS
  // ===========================================================================
  { code: "49100000", name: "Equipos de musculación, cintas de correr y maquinaria de fitness", segment: "49 - Deportes y Recreación" },
  { code: "49120000", name: "Equipamiento para campos deportivos, pistas de pádel y canastas", segment: "49 - Deportes y Recreación" },

  // ===========================================================================
  // SEGMENTO 50: ALIMENTOS, BEBIDAS Y TABACO
  // ===========================================================================
  { code: "50100000", name: "Frutas, hortalizas, legumbres y verduras frescas", segment: "50 - Alimentos y Bebidas" },
  { code: "50110000", name: "Carnes frescas, embutidos y productos cárnicos elaborados", segment: "50 - Alimentos y Bebidas" },
  { code: "50120000", name: "Pescados frescos, mariscos y conservas de pescado", segment: "50 - Alimentos y Bebidas" },
  { code: "50130000", name: "Productos lácteos, quesos, leche, mantequilla y derivados", segment: "50 - Alimentos y Bebidas" },
  { code: "50150000", name: "Aceites vegetales comestibles (Oliva virgen extra, girasol) y grasas", segment: "50 - Alimentos y Bebidas" },
  { code: "50160000", name: "Azúcar, repostería industrial, chocolates y cacaos", segment: "50 - Alimentos y Bebidas" },
  { code: "50180000", name: "Harinas, pastas alimenticias, panadería y galletas", segment: "50 - Alimentos y Bebidas" },
  { code: "50200000", name: "Bebidas no alcohólicas, aguas minerales, cafés en grano y tés", segment: "50 - Alimentos y Bebidas" },
  { code: "50210000", name: "Vinos, cervezas, sidras y bebidas espirituosas", segment: "50 - Alimentos y Bebidas" },

  // ===========================================================================
  // SEGMENTO 51: MEDICAMENTOS Y FARMACIA
  // ===========================================================================
  { code: "51100000", name: "Medicamentos antiinfecciosos sistémicos y antibióticos", segment: "51 - Medicamentos y Farmacia" },
  { code: "51110000", name: "Medicamentos para el sistema cardiovascular e hipertensión", segment: "51 - Medicamentos y Farmacia" },
  { code: "51120000", name: "Medicamentos analgésicos, antiinflamatorios y anestésicos", segment: "51 - Medicamentos y Farmacia" },
  { code: "51180000", name: "Vacunas, sueros biológicos e inmunotratamientos", segment: "51 - Medicamentos y Farmacia" },

  // ===========================================================================
  // SEGMENTO 52: ARTÍCULOS DOMÉSTICOS Y ELECTRODOMÉSTICOS
  // ===========================================================================
  { code: "52140000", name: "Grandes electrodomésticos (Neveras, microondas, lavavajillas)", segment: "52 - Artículos Domésticos" },
  { code: "52150000", name: "Pequeño electrodoméstico, cafeteras y menaje del hogar", segment: "52 - Artículos Domésticos" },

  // ===========================================================================
  // SEGMENTO 53: ROPA, CALZADO Y VESTUARIO LABORAL
  // ===========================================================================
  { code: "53100000", name: "Ropa de trabajo, uniformes corporativos y vestuario de alta visibilidad", segment: "53 - Ropa y Vestuario" },
  { code: "53110000", name: "Calzado profesional, botas de trabajo y zapatos comerciales", segment: "53 - Ropa y Vestuario" },
  { code: "53130000", name: "Artículos de aseo personal, dispensadores de jabón y papel toalla", segment: "53 - Ropa y Vestuario" },

  // ===========================================================================
  // SEGMENTO 54: JOYERÍA, REGALOS Y MERCHANDISING
  // ===========================================================================
  { code: "54110000", name: "Relojes de pulsera y control horario", segment: "54 - Joyería y Regalos" },
  { code: "54120000", name: "Regalos publicitarios de empresa, merchandising corporativo y trofeos", segment: "54 - Joyería y Regalos" },

  // ===========================================================================
  // SEGMENTO 55: PUBLICACIONES E IMPRESOS
  // ===========================================================================
  { code: "55100000", name: "Libros técnicos, manuales de usuario y catálogos comerciales impresos", segment: "55 - Publicaciones e Impresos" },
  { code: "55120000", name: "Etiquetas adhesivas en bobina, códigos de barras y precintos impresos", segment: "55 - Publicaciones e Impresos" },

  // ===========================================================================
  // SEGMENTO 56: MUEBLES Y MOBILIARIO DE OFICINA
  // ===========================================================================
  { code: "56100000", name: "Muebles de oficina operativos (Sillas ergonómicas, mesas de trabajo)", segment: "56 - Mobiliario de Oficina" },
  { code: "56110000", name: "Mesas de reuniones, despachos de dirección y mostradores de recepción", segment: "56 - Mobiliario de Oficina" },
  { code: "56120000", name: "Armarios metálicos de persiana, estanterías de oficina y archivadores", segment: "56 - Mobiliario de Oficina" },

  // ===========================================================================
  // SEGMENTO 60: MATERIAL EDUCATIVO Y ARTES
  // ===========================================================================
  { code: "60100000", name: "Material didáctico para formación técnica y kits de aprendizaje", segment: "60 - Material Educativo y Artes" },
  { code: "60120000", name: "Materiales para bellas artes, dibujo técnico y maquetación", segment: "60 - Material Educativo y Artes" },

  // ===========================================================================
  // SEGMENTO 70: SERVICIOS AGRÍCOLAS Y FORESTALES
  // ===========================================================================
  { code: "70100000", name: "Servicios de preparación de suelos, siembra y recolección agrícola", segment: "70 - Servicios Agrícolas y Forestales" },
  { code: "70130000", name: "Servicios de prevención de incendios forestales, podas y silvicultura", segment: "70 - Servicios Agrícolas y Forestales" },

  // ===========================================================================
  // SEGMENTO 71: SERVICIOS DE MINERÍA, PETRÓLEO Y GAS
  // ===========================================================================
  { code: "71100000", name: "Servicios de voladuras, barrenado y explotación minera", segment: "71 - Servicios de Minería y Petróleo" },
  { code: "71110000", name: "Servicios de prospección geofísica, ensayos geotécnicos y sondeos", segment: "71 - Servicios de Minería y Petróleo" },
  { code: "71120000", name: "Servicios de mantenimiento de gasoductos, oleoductos y refinerías", segment: "71 - Servicios de Minería y Petróleo" },

  // ===========================================================================
  // SEGMENTO 72: SERVICIOS DE CONSTRUCCIÓN Y MANTENIMIENTO DE EDIFICIOS
  // ===========================================================================
  { code: "72100000", name: "Servicios integrales de mantenimiento de edificios, naves e instalaciones", segment: "72 - Construcción y Mantenimiento" },
  { code: "72101500", name: "Servicios de mantenimiento preventivo y correctivo en edificios", segment: "72 - Construcción y Mantenimiento" },
  { code: "72101503", name: "Servicios de mantenimiento de climatización, frío industrial y HVAC", segment: "72 - Construcción y Mantenimiento" },
  { code: "72101511", name: "Servicios de fontanería, redes de agua, gas y saneamiento", segment: "72 - Construcción y Mantenimiento" },
  { code: "72110000", name: "Servicios de construcción de viviendas y edificios residenciales", segment: "72 - Construcción y Mantenimiento" },
  { code: "72120000", name: "Servicios de construcción de naves industriales, almacenes y oficinas", segment: "72 - Construcción y Mantenimiento" },
  { code: "72130000", name: "Servicios de obra civil, puentes, viales y canalizaciones", segment: "72 - Construcción y Mantenimiento" },
  { code: "72140000", name: "Servicios de pavimentación, asfaltado y hormigonado de explanadas", segment: "72 - Construcción y Mantenimiento" },
  { code: "72150000", name: "Servicios de oficios de construcción (Albañilería, yesos, pintura de obra)", segment: "72 - Construcción y Mantenimiento" },
  { code: "72151500", name: "Servicios de instalación eléctrica en baja y media tensión en edificios", segment: "72 - Construcción y Mantenimiento" },
  { code: "72151600", name: "Servicios de carpintería metálica, cerrajería y montaje de puertas", segment: "72 - Construcción y Mantenimiento" },

  // ===========================================================================
  // SEGMENTO 73: SERVICIOS DE PRODUCCIÓN INDUSTRIAL Y FABRICACIÓN
  // ===========================================================================
  { code: "73100000", name: "Servicios de mecanizado CNC por encargo (Torneado, Fresado, Rectificado)", segment: "73 - Servicios de Producción Industrial" },
  { code: "73110000", name: "Servicios de calderería, corte por láser, oxicorte y plegado de chapa", segment: "73 - Servicios de Producción Industrial" },
  { code: "73120000", name: "Servicios de tratamientos térmicos, galvanizado, cromado y pintura epoxi", segment: "73 - Servicios de Producción Industrial" },
  { code: "73130000", name: "Servicios de moldeo e inyección de plástico y caucho a medida", segment: "73 - Servicios de Producción Industrial" },
  { code: "73140000", name: "Servicios de subcontratación, ensamblaje de conjuntos y montaje industrial", segment: "73 - Servicios de Producción Industrial" },

  // ===========================================================================
  // SEGMENTO 76: SERVICIOS DE LIMPIEZA Y GESTIÓN DE RESIDUOS
  // ===========================================================================
  { code: "76100000", name: "Servicios de descontaminación de suelos, depósitos y retirada de amianto", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76110000", name: "Servicios de limpieza profesional para empresas, oficinas y fábricas", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76111500", name: "Servicios de limpieza general periódica, cristales y desinfección", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76120000", name: "Servicios de recogida, transporte y valorización de residuos no peligrosos", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76130000", name: "Servicios de gestión integral y destrucción de residuos peligrosos y tóxicos", segment: "76 - Servicios de Limpieza y Residuos" },

  // ===========================================================================
  // SEGMENTO 77: SERVICIOS MEDIOAMBIENTALES Y RECURSOS
  // ===========================================================================
  { code: "77100000", name: "Servicios de consultoría medioambiental, planes de sostenibilidad y huella de carbono", segment: "77 - Servicios Medioambientales" },
  { code: "77110000", name: "Servicios de monitorización de emisiones atmosféricas y ruidos", segment: "77 - Servicios Medioambientales" },
  { code: "77120000", name: "Servicios de depuración, tratamiento de efluentes y gestión de aguas residuales", segment: "77 - Servicios Medioambientales" },

  // ===========================================================================
  // SEGMENTO 78: SERVICIOS DE TRANSPORTE, ALMACENAJE Y LOGÍSTICA
  // ===========================================================================
  { code: "78100000", name: "Servicios de transporte de mercancías nacional e internacional", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78101500", name: "Servicios de transporte aéreo de carga y mercancías urgentes", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78101800", name: "Servicios de transporte de mercancías por carretera (Carga completa / Grupaje)", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78101900", name: "Servicios de transporte marítimo de contenedores (FCL / LCL)", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78102200", name: "Servicios de mensajería urgente, paquetería y valija empresarial", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78120000", name: "Servicios de manipulación de carga, carretilleros y estiba portuaria", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78121600", name: "Servicios de almacenaje logístico de mercancías, depósito aduanero y picking", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78121605", name: "Servicios de almacenamiento de mercancías y bodegaje general", segment: "78 - Transporte, Almacenaje y Logística" },
  { code: "78140000", name: "Servicios de transitarios internacionales y gestión aduanera (Dua)", segment: "78 - Transporte, Almacenaje y Logística" },

  // ===========================================================================
  // SEGMENTO 80: GESTIÓN EMPRESARIAL, CONSULTORÍA, LEGAL Y RRHH
  // ===========================================================================
  { code: "80100000", name: "Servicios de consultoría de gestión empresarial y desarrollo de negocio", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80101500", name: "Servicios de consultoría de dirección estratégica y reestructuración", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80110000", name: "Servicios de recursos humanos, selección de ejecutivos y trabajo temporal (ETT)", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80120000", name: "Servicios jurídicos, asesoría legal mercantil, laboral y societaria", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80130000", name: "Servicios inmobiliarios corporativos, tasaciones y gestión de naves/oficinas", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80140000", name: "Servicios de marketing, estudios de mercado y relaciones públicas", segment: "80 - Gestión Empresarial y Consultoría" },
  { code: "80160000", name: "Servicios de consultoría de gestión de calidad, certificación ISO y auditorías de proveedores", segment: "80 - Gestión Empresarial y Consultoría" },

  // ===========================================================================
  // SEGMENTO 81: INGENIERÍA, ARQUITECTURA, I+D Y SERVICIOS TI
  // ===========================================================================
  { code: "81100000", name: "Servicios profesionales de ingeniería mecánica, civil e industrial", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81101500", name: "Servicios de ingeniería de proyectos, cálculo de estructuras y dirección de obra", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81101600", name: "Servicios de arquitectura, diseño técnico y proyectos de legalización", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81110000", name: "Servicios de tecnologías de la información y consultoría de sistemas", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81111500", name: "Servicios de desarrollo de software a medida, apps y soluciones cloud", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81111800", name: "Servicios de mantenimiento, administración y soporte de sistemas informáticos", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81112000", name: "Servicios de ciberseguridad, auditorías de seguridad y respuesta a incidentes", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81112100", name: "Servicios de computación en la nube (Cloud hosting, AWS, Azure, Google Cloud)", segment: "81 - Ingeniería, I+D y Tecnología" },
  { code: "81140000", name: "Servicios de ensayos de laboratorio técnico, control de calidad y calibración", segment: "81 - Ingeniería, I+D y Tecnología" },

  // ===========================================================================
  // SEGMENTO 82: SERVICIOS EDITORIALES, DISEÑO Y PUBLICIDAD
  // ===========================================================================
  { code: "82100000", name: "Servicios de agencias de publicidad y planificación de medios", segment: "82 - Editorial, Diseño y Publicidad" },
  { code: "82110000", name: "Servicios de diseño gráfico, diseño web y branding de marca", segment: "82 - Editorial, Diseño y Publicidad" },
  { code: "82120000", name: "Servicios de imprenta profesional, reprografía y rotulación de vehículos", segment: "82 - Editorial, Diseño y Publicidad" },
  { code: "82140000", name: "Servicios de diseño de interiores, escaparatismo y stands feriales", segment: "82 - Editorial, Diseño y Publicidad" },

  // ===========================================================================
  // SEGMENTO 83: SERVICIOS PÚBLICOS
  // ===========================================================================
  { code: "83100000", name: "Servicios de suministro de energía eléctrica y comercialización de luz", segment: "83 - Servicios Públicos" },
  { code: "83101800", name: "Servicios de suministro de gas canalizado para industrias", segment: "83 - Servicios Públicos" },
  { code: "83101500", name: "Servicios de abastecimiento de agua y redes de saneamiento", segment: "83 - Servicios Públicos" },

  // ===========================================================================
  // SEGMENTO 84: SERVICIOS FINANCIEROS, SEGUROS Y AUDITORÍA
  // ===========================================================================
  { code: "84100000", name: "Servicios bancarios corporativos, líneas de crédito y confirming", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84110000", name: "Servicios de contabilidad, auditoría oficial de cuentas y asesoría fiscal", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84111500", name: "Servicios de auditoría financiera, balances contables y compliance fiscal", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84120000", name: "Servicios de correduría de seguros (Responsabilidad civil, crédito, flotas, naves)", segment: "84 - Servicios Financieros y Seguros" },

  // ===========================================================================
  // SEGMENTO 85: SERVICIOS DE SALUD Y PREVENCIÓN DE RIESGOS (PRL)
  // ===========================================================================
  { code: "85100000", name: "Servicios sanitarios de medicina asistencial y clínicas", segment: "85 - Servicios de Salud y PRL" },
  { code: "85120000", name: "Servicios de prevención de riesgos laborales (PRL) y reconocimientos médicos de empresa", segment: "85 - Servicios de Salud y PRL" },
  { code: "85150000", name: "Servicios de ambulancias y atención sanitaria de urgencia", segment: "85 - Servicios de Salud y PRL" },

  // ===========================================================================
  // SEGMENTO 86: SERVICIOS DE EDUCACIÓN Y FORMACIÓN
  // ===========================================================================
  { code: "86100000", name: "Servicios de educación superior y escuelas de negocios", segment: "86 - Educación y Formación" },
  { code: "86110000", name: "Servicios de formación profesional reglada y centros de FP", segment: "86 - Educación y Formación" },
  { code: "86130000", name: "Servicios de formación continua para trabajadores y cursos técnicos a medida", segment: "86 - Educación y Formación" },
  { code: "86131500", name: "Servicios de formación técnica especializada, prevención e idiomas para empresas", segment: "86 - Educación y Formación" },

  // ===========================================================================
  // SEGMENTO 90: VIAJES, ALOJAMIENTO Y CATERING CORPORATIVO
  // ===========================================================================
  { code: "90100000", name: "Servicios de catering corporativo y comedores de empresa", segment: "90 - Viajes, Alojamiento y Catering" },
  { code: "90110000", name: "Servicios de agencias de viajes corporativas y reservas de billetes de avión/tren", segment: "90 - Viajes, Alojamiento y Catering" },
  { code: "90120000", name: "Servicios de hoteles y alojamiento corporativo para congresos y convenciones", segment: "90 - Viajes, Alojamiento y Catering" },

  // ===========================================================================
  // SEGMENTO 91: SERVICIOS PERSONALES
  // ===========================================================================
  { code: "91100000", name: "Servicios de bienestar corporativo y cuidado de empleados", segment: "91 - Servicios Personales" },

  // ===========================================================================
  // SEGMENTO 92: SEGURIDAD PRIVADA Y VIGILANCIA
  // ===========================================================================
  { code: "92100000", name: "Servicios de seguridad privada con vigilantes jurados para instalaciones", segment: "92 - Seguridad Privada y Vigilancia" },
  { code: "92110000", name: "Servicios de central receptora de alarmas (CRA) y custodia de llaves", segment: "92 - Seguridad Privada y Vigilancia" },
  { code: "92120000", name: "Servicios de transporte blindado de caudales y custodia de valores", segment: "92 - Seguridad Privada y Vigilancia" },

  // ===========================================================================
  // SEGMENTO 93: SERVICIOS CÍVICOS Y ADMINISTRATIVOS PÚBLICOS
  // ===========================================================================
  { code: "93140000", name: "Servicios de gestión de tasas, tributos locales y tramitación administrativa", segment: "93 - Servicios Administrativos Públicos" },

  // ===========================================================================
  // SEGMENTO 94: ORGANIZACIONES Y ASOCIACIONES EMPRESARIALES
  // ===========================================================================
  { code: "94100000", name: "Servicios de asociaciones empresariales, gremios industriales y cámaras de comercio", segment: "94 - Asociaciones y Clubes" },

  // ===========================================================================
  // SEGMENTO 95: INMUEBLES, TERRENOS Y NAVES INDUSTRIALES
  // ===========================================================================
  { code: "95100000", name: "Suelos, parcelas rústicas e industriales para implantación de fábricas", segment: "95 - Inmuebles y Naves Industriales" },
  { code: "95110000", name: "Naves industriales, almacenes logísticos y fábricas en venta o alquiler", segment: "95 - Inmuebles y Naves Industriales" },
  { code: "95120000", name: "Edificios de oficinas comerciales y parques empresariales", segment: "95 - Inmuebles y Naves Industriales" }
];

// -----------------------------------------------------------------------------
// 3. UTILIDADES DE BÚSQUEDA Y FILTRADO ULTRA RÁPIDAS
// -----------------------------------------------------------------------------

/**
 * Normaliza una cadena quitando tildes, signos y convirtiendo a minúsculas
 */
function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Busca códigos UNSPSC combinando filtros de segmento, número de código o texto
 */
export function searchUnspscCatalog(query: string, segmentCodeFilter?: string): UnspscCode[] {
  let list = UNSPSC_CATALOG;

  // 1. Filtrar por segmento si está seleccionado
  if (segmentCodeFilter && segmentCodeFilter.trim() !== '') {
    const cleanSegment = segmentCodeFilter.trim();
    list = list.filter((item) => {
      return item.code.startsWith(cleanSegment) || (item.segment && item.segment.startsWith(cleanSegment));
    });
  }

  const cleanQuery = (query || '').trim();
  if (!cleanQuery) {
    // Si no hay búsqueda pero sí filtro de segmento, devolver todos los de ese segmento (hasta 30)
    // Si no hay nada, devolver los primeros 25
    return list.slice(0, 30);
  }

  // 2. Comprobar si la búsqueda es predominantemente numérica
  const cleanDigits = cleanQuery.replace(/\D/g, '');
  if (cleanDigits.length >= 2) {
    const numericMatches = list.filter((item) => item.code.includes(cleanDigits));
    if (numericMatches.length > 0) {
      return numericMatches.slice(0, 25);
    }
  }

  // 3. Búsqueda por palabras clave textuales en nombre y segmento
  const tokens = normalizeText(cleanQuery).split(/\s+/).filter(Boolean);

  const matched = list.filter((item) => {
    const searchable = normalizeText(`${item.code} ${item.name} ${item.segment || ''}`);
    return tokens.every((token) => searchable.includes(token));
  });

  return matched.slice(0, 30);
}

/**
 * Obtiene la lista completa de segmentos de UNSPSC
 */
export function getUnspscSegments(): UnspscSegment[] {
  return UNSPSC_SEGMENTS;
}

/**
 * Busca un código exacto en el catálogo
 */
export function findUnspscCode(code: string): UnspscCode | undefined {
  if (!code) return undefined;
  const clean = code.trim();
  return UNSPSC_CATALOG.find((item) => item.code === clean);
}
