var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);
var import_nodemailer = __toESM(require("nodemailer"), 1);

// src/data/unspscData.ts
var UNSPSC_SEGMENTS = [
  // Materias primas y bienes primarios (10 - 15)
  { segmentCode: "10", code: "10000000", name: "10 - Material Vivo Vegetal y Animal, Accesorios y Suministros", icon: "\u{1F331}" },
  { segmentCode: "11", code: "11000000", name: "11 - Material Mineral, Textil y Vegetal y Animal No Comestible", icon: "\u{1FAA8}" },
  { segmentCode: "12", code: "12000000", name: "12 - Material Qu\xEDmico incluyendo Bioqu\xEDmicos y Gases Industriales", icon: "\u{1F9EA}" },
  { segmentCode: "13", code: "13000000", name: "13 - Resina, Colofonia, Caucho, Espuma y Materiales Elastom\xE9ricos", icon: "\u{1F9F4}" },
  { segmentCode: "14", code: "14000000", name: "14 - Materiales y Productos de Papel y Cart\xF3n", icon: "\u{1F4C4}" },
  { segmentCode: "15", code: "15000000", name: "15 - Combustibles, Lubricantes y Materiales Anticorrosivos", icon: "\u26FD" },
  // Equipamiento industrial y maquinaria (20 - 27)
  { segmentCode: "20", code: "20000000", name: "20 - Maquinaria y Accesorios de Miner\xEDa y Perforaci\xF3n de Pozos", icon: "\u26CF\uFE0F" },
  { segmentCode: "21", code: "21000000", name: "21 - Maquinaria y Accesorios para Agricultura, Pesca y Silvicultura", icon: "\u{1F69C}" },
  { segmentCode: "22", code: "22000000", name: "22 - Maquinaria y Accesorios para Construcci\xF3n y Edificaci\xF3n", icon: "\u{1F3D7}\uFE0F" },
  { segmentCode: "23", code: "23000000", name: "23 - Maquinaria y Accesorios para Manufactura y Procesamiento Industrial", icon: "\u2699\uFE0F" },
  { segmentCode: "24", code: "24000000", name: "24 - Maquinaria, Manejo de Materiales, Empaque y Almacenamiento", icon: "\u{1F4E6}" },
  { segmentCode: "25", code: "25000000", name: "25 - Veh\xEDculos Comerciales, de Transporte, Componentes y Accesorios", icon: "\u{1F69A}" },
  { segmentCode: "26", code: "26000000", name: "26 - Maquinaria y Equipos para Generaci\xF3n y Distribuci\xF3n de Energ\xEDa", icon: "\u26A1" },
  { segmentCode: "27", code: "27000000", name: "27 - Herramientas Manuales, Neum\xE1ticas y El\xE9ctricas", icon: "\u{1F528}" },
  // Componentes, suministros, electricidad y electrónica (30 - 39)
  { segmentCode: "30", code: "30000000", name: "30 - Componentes y Suministros para Estructuras y Construcci\xF3n", icon: "\u{1F9F1}" },
  { segmentCode: "31", code: "31000000", name: "31 - Componentes de Manufactura, Ferreter\xEDa y Sujeciones", icon: "\u{1F529}" },
  { segmentCode: "32", code: "32000000", name: "32 - Componentes y Suministros Electr\xF3nicos y Semiconductores", icon: "\u{1F50C}" },
  { segmentCode: "39", code: "39000000", name: "39 - Componentes, Accesorios y Suministros El\xE9ctricos e Iluminaci\xF3n", icon: "\u{1F4A1}" },
  // Distribución, instrumentación, sanidad y tecnología (40 - 49)
  { segmentCode: "40", code: "40000000", name: "40 - Distribuci\xF3n de Fluidos, Tuber\xEDas, Bombas, V\xE1lvulas y HVAC", icon: "\u{1F6BF}" },
  { segmentCode: "41", code: "41000000", name: "41 - Equipos de Laboratorio, de Medici\xF3n, Calibraci\xF3n y Pruebas", icon: "\u{1F52C}" },
  { segmentCode: "42", code: "42000000", name: "42 - Equipos, Accesorios y Suministros M\xE9dicos y Sanitarios", icon: "\u{1FA7A}" },
  { segmentCode: "43", code: "43000000", name: "43 - Tecnolog\xEDas de Informaci\xF3n, Telecomunicaciones y Equipos TI", icon: "\u{1F4BB}" },
  { segmentCode: "44", code: "44000000", name: "44 - Equipos de Oficina, Accesorios y Suministros de Papeler\xEDa", icon: "\u{1F4CE}" },
  { segmentCode: "45", code: "45000000", name: "45 - Equipos y Suministros para Impresi\xF3n, Fotograf\xEDa y Multimedia", icon: "\u{1F5A8}\uFE0F" },
  { segmentCode: "46", code: "46000000", name: "46 - Equipos de Seguridad, Protecci\xF3n Personal (EPIs) y Vigilancia", icon: "\u{1F6E1}\uFE0F" },
  { segmentCode: "47", code: "47000000", name: "47 - Equipos, Suministros y Productos de Limpieza y Residuos", icon: "\u{1F9F9}" },
  { segmentCode: "48", code: "48000000", name: "48 - Maquinaria y Equipos para Hosteler\xEDa, Alimentaci\xF3n y Cocina", icon: "\u{1F373}" },
  { segmentCode: "49", code: "49000000", name: "49 - Equipos y Suministros de Recreaci\xF3n, Deportes y Juegos", icon: "\u26BD" },
  // Bienes de consumo y salud (50 - 60)
  { segmentCode: "50", code: "50000000", name: "50 - Alimentos, Bebidas y Tabaco", icon: "\u{1F35E}" },
  { segmentCode: "51", code: "51000000", name: "51 - Medicamentos y Productos Farmac\xE9uticos", icon: "\u{1F48A}" },
  { segmentCode: "52", code: "52000000", name: "52 - Art\xEDculos Dom\xE9sticos, Muebles y Electrodom\xE9sticos", icon: "\u{1F6CB}\uFE0F" },
  { segmentCode: "53", code: "53000000", name: "53 - Ropa, Calzado, Maletas y Productos de Aseo Personal", icon: "\u{1F454}" },
  { segmentCode: "54", code: "54000000", name: "54 - Productos de Joyer\xEDa, Relojer\xEDa y Regalos", icon: "\u231A" },
  { segmentCode: "55", code: "55000000", name: "55 - Publicaciones, Medios Impresos y Contenidos Editoriales", icon: "\u{1F4DA}" },
  { segmentCode: "56", code: "56000000", name: "56 - Muebles, Mobiliario y Accesorios de Oficina y Decoraci\xF3n", icon: "\u{1FA91}" },
  { segmentCode: "60", code: "60000000", name: "60 - Instrumentos Musicales, Juegos, Juguetes y Material Educativo", icon: "\u{1F3A8}" },
  // Servicios (70 - 95)
  { segmentCode: "70", code: "70000000", name: "70 - Servicios Agr\xEDcolas, Pesqueros, Forestales y Silvicultura", icon: "\u{1F33E}" },
  { segmentCode: "71", code: "71000000", name: "71 - Servicios de Miner\xEDa, Petr\xF3leo y Gas", icon: "\u{1F6E2}\uFE0F" },
  { segmentCode: "72", code: "72000000", name: "72 - Servicios de Construcci\xF3n, Mantenimiento de Edificios e Instalaciones", icon: "\u{1F3E2}" },
  { segmentCode: "73", code: "73000000", name: "73 - Servicios de Producci\xF3n Industrial, Mecanizado, Fabricaci\xF3n y Maquila", icon: "\u{1F3ED}" },
  { segmentCode: "76", code: "76000000", name: "76 - Servicios de Limpieza, Descontaminaci\xF3n y Gesti\xF3n de Residuos", icon: "\u{1F6AE}" },
  { segmentCode: "77", code: "77000000", name: "77 - Servicios de Gesti\xF3n Ambiental y Tratamiento de Aguas", icon: "\u{1F333}" },
  { segmentCode: "78", code: "78000000", name: "78 - Servicios de Transporte, Almacenaje, Env\xEDos y Log\xEDstica", icon: "\u{1F69B}" },
  { segmentCode: "80", code: "80000000", name: "80 - Servicios de Gesti\xF3n, Consultor\xEDa, RRHH y Asesor\xEDa Legal", icon: "\u{1F4BC}" },
  { segmentCode: "81", code: "81000000", name: "81 - Servicios Basados en Ingenier\xEDa, Investigaci\xF3n, TI y Arquitectura", icon: "\u{1F4D0}" },
  { segmentCode: "82", code: "82000000", name: "82 - Servicios Editoriales, Dise\xF1o, Publicidad y Artes Gr\xE1ficas", icon: "\u{1F4E2}" },
  { segmentCode: "83", code: "83000000", name: "83 - Servicios P\xFAblicos (Agua, Electricidad, Gas) y Sector P\xFAblico", icon: "\u{1F3DB}\uFE0F" },
  { segmentCode: "84", code: "84000000", name: "84 - Servicios Financieros, Seguros y Contabilidad", icon: "\u{1F4B3}" },
  { segmentCode: "85", code: "85000000", name: "85 - Servicios de Salud y Prevenci\xF3n de Riesgos Laborales", icon: "\u{1F3E5}" },
  { segmentCode: "86", code: "86000000", name: "86 - Servicios de Educaci\xF3n, Formaci\xF3n y Capacitaci\xF3n T\xE9cnica", icon: "\u{1F393}" },
  { segmentCode: "90", code: "90000000", name: "90 - Servicios de Viajes, Alojamiento, Restaurantes y Catering", icon: "\u{1F37D}\uFE0F" },
  { segmentCode: "91", code: "91000000", name: "91 - Servicios Personales y Dom\xE9sticos", icon: "\u{1F91D}" },
  { segmentCode: "92", code: "92000000", name: "92 - Servicios de Seguridad, Vigilancia y Protecci\xF3n", icon: "\u{1F6A8}" },
  { segmentCode: "93", code: "93000000", name: "93 - Servicios Pol\xEDticos, C\xEDvicos y Gubernamentales", icon: "\u2696\uFE0F" },
  { segmentCode: "94", code: "94000000", name: "94 - Organizaciones, Asociaciones y Clubes Empresariales", icon: "\u{1F310}" },
  { segmentCode: "95", code: "95000000", name: "95 - Bienes Inmuebles, Terrenos, Naves Industriales y Estructuras", icon: "\u{1F5FA}\uFE0F" }
];
var UNSPSC_CATALOG = [
  // ===========================================================================
  // SEGMENTO 10: MATERIAL VIVO VEGETAL Y ANIMAL
  // ===========================================================================
  { code: "10100000", name: "Animales vivos (Ganado, porcino, av\xEDcola, acuicultura)", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10110000", name: "Productos y accesorios para animales dom\xE9sticos y ganader\xEDa", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10120000", name: "Piensos y comida para animales de granja y ganader\xEDa", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10150000", name: "Semillas agr\xEDcolas, bulbos, pl\xE1ntulas y esquejes", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10160000", name: "Productos de floricultura, \xE1rboles y silvicultura", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10170000", name: "Fertilizantes, nutrientes para plantas, abonos y herbicidas", segment: "10 - Material Vivo Vegetal y Animal" },
  { code: "10190000", name: "Productos para el control de plagas y fitosanitarios", segment: "10 - Material Vivo Vegetal y Animal" },
  // ===========================================================================
  // SEGMENTO 11: MINERALES, METALES Y TEXTILES EN BRUTO
  // ===========================================================================
  { code: "11100000", name: "Minerales met\xE1licos, concentrados y metales en bruto", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11101500", name: "Mineral de hierro y minerales ferrosos", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11101600", name: "Minerales no ferrosos (Cobre, aluminio, n\xEDquel, zinc)", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11110000", name: "Tierra, piedra, arena, grava y \xE1ridos naturales", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11140000", name: "Chatarra met\xE1lica y materiales ferrosos reciclables", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11150000", name: "Fibras naturales, hilados, borras e hilos textiles", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11160000", name: "Tejidos brutos, cuero en bruto y pieles sin curtir", segment: "11 - Material Mineral y Textil en Bruto" },
  { code: "11170000", name: "Aleaciones met\xE1licas en lingotes y granalla", segment: "11 - Material Mineral y Textil en Bruto" },
  // ===========================================================================
  // SEGMENTO 12: PRODUCTOS QUÍMICOS Y GASES
  // ===========================================================================
  { code: "12140000", name: "Elementos qu\xEDmicos puros y gases industriales (Ox\xEDgeno, Arg\xF3n, Nitr\xF3geno)", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12141500", name: "Compuestos org\xE1nicos y materias primas petroqu\xEDmicas", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12160000", name: "Aditivos qu\xEDmicos, catalizadores y acelerantes", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12170000", name: "Colorantes, pigmentos industriales y tintes", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12180000", name: "Ceras, aceites qu\xEDmicos y parafinas", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12190000", name: "Disolventes, solventes industriales y desengrasantes qu\xEDmicos", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12350000", name: "Compuestos y mezclas qu\xEDmicas industriales", segment: "12 - Material Qu\xEDmico y Gases" },
  { code: "12352200", name: "Reactivos qu\xEDmicos de laboratorio y an\xE1lisis", segment: "12 - Material Qu\xEDmico y Gases" },
  // ===========================================================================
  // SEGMENTO 13: RESINAS, CAUCHO Y PLÁSTICOS
  // ===========================================================================
  { code: "13100000", name: "Caucho, goma, elast\xF3meros y l\xE1tex industrial", segment: "13 - Resinas y Caucho" },
  { code: "13110000", name: "Resinas pl\xE1sticas y pol\xEDmeros en granza (PP, PE, PVC, PET)", segment: "13 - Resinas y Caucho" },
  { code: "13111000", name: "Resinas de moldeo, inyecci\xF3n y extrusi\xF3n termopl\xE1stica", segment: "13 - Resinas y Caucho" },
  { code: "13111200", name: "Resinas epoxi, poli\xE9ster y termoestables", segment: "13 - Resinas y Caucho" },
  // ===========================================================================
  // SEGMENTO 14: MATERIALES DE PAPEL Y CARTÓN
  // ===========================================================================
  { code: "14100000", name: "Pasta de celulosa y pulpa para fabricaci\xF3n de papel", segment: "14 - Materiales de Papel" },
  { code: "14110000", name: "Bobinas y pliegos de papel comercial e industrial", segment: "14 - Materiales de Papel" },
  { code: "14120000", name: "Cart\xF3n plano y ondulado para embalaje", segment: "14 - Materiales de Papel" },
  // ===========================================================================
  // SEGMENTO 15: COMBUSTIBLES Y LUBRICANTES
  // ===========================================================================
  { code: "15100000", name: "Combustibles derivados del petr\xF3leo (Gas\xF3leo, Gasolina, Fuel)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15101500", name: "Combustibles para automoci\xF3n y flotas (Di\xE9sel, Gasolina)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15110000", name: "Combustibles gaseosos (Gas natural licuado, GLP, Propano)", segment: "15 - Combustibles y Lubricantes" },
  { code: "15120000", name: "Lubricantes, aceites industriales, grasas y fluidos de corte", segment: "15 - Combustibles y Lubricantes" },
  { code: "15121500", name: "Aceites para motores, transmisiones y sistemas hidr\xE1ulicos", segment: "15 - Combustibles y Lubricantes" },
  { code: "15121800", name: "Fluidos anticorrosivos y protectores de superficies", segment: "15 - Combustibles y Lubricantes" },
  // ===========================================================================
  // SEGMENTO 20: MAQUINARIA DE MINERÍA Y PERFORACIÓN
  // ===========================================================================
  { code: "20100000", name: "Maquinaria pesada para miner\xEDa a cielo abierto y canteras", segment: "20 - Maquinaria de Miner\xEDa" },
  { code: "20110000", name: "Equipos de perforaci\xF3n, sondeos y perforadoras rotativas", segment: "20 - Maquinaria de Miner\xEDa" },
  { code: "20120000", name: "Equipos para prospecci\xF3n y exploraci\xF3n de petr\xF3leo y gas", segment: "20 - Maquinaria de Miner\xEDa" },
  { code: "20140000", name: "Equipos de bombeo, extracci\xF3n y producci\xF3n de hidrocarburos", segment: "20 - Maquinaria de Miner\xEDa" },
  // ===========================================================================
  // SEGMENTO 21: MAQUINARIA AGRÍCOLA Y FORESTAL
  // ===========================================================================
  { code: "21100000", name: "Tractores agr\xEDcolas y maquinaria de preparaci\xF3n del suelo", segment: "21 - Maquinaria Agr\xEDcola" },
  { code: "21110000", name: "Cosechadoras, empacadoras y equipos de recolecci\xF3n", segment: "21 - Maquinaria Agr\xEDcola" },
  { code: "21120000", name: "Equipamiento para pesca comercial y acuicultura", segment: "21 - Maquinaria Agr\xEDcola" },
  { code: "21130000", name: "Equipos de silvicultura, desbroce, tala y aserraderos m\xF3viles", segment: "21 - Maquinaria Agr\xEDcola" },
  // ===========================================================================
  // SEGMENTO 22: MAQUINARIA PARA CONSTRUCCIÓN Y OBRAS
  // ===========================================================================
  { code: "22100000", name: "Maquinaria pesada de movimiento de tierras (Excavadoras, Retroexcavadoras)", segment: "22 - Maquinaria de Construcci\xF3n" },
  { code: "22101500", name: "Bulldozers, palas cargadoras y motoniveladoras", segment: "22 - Maquinaria de Construcci\xF3n" },
  { code: "22110000", name: "Equipos de pavimentaci\xF3n, asfaltadoras y fresadoras de viales", segment: "22 - Maquinaria de Construcci\xF3n" },
  { code: "22120000", name: "Equipos de pilotaje, micropilotaje y cimentaciones especiales", segment: "22 - Maquinaria de Construcci\xF3n" },
  { code: "22130000", name: "Compactadores, rodillos vibrantes y apisonadoras de suelo", segment: "22 - Maquinaria de Construcci\xF3n" },
  { code: "22140000", name: "Gr\xFAas torre de obra, gr\xFAas m\xF3viles y montacargas de construcci\xF3n", segment: "22 - Maquinaria de Construcci\xF3n" },
  // ===========================================================================
  // SEGMENTO 23: MAQUINARIA Y PROCESAMIENTO INDUSTRIAL
  // ===========================================================================
  { code: "23100000", name: "Maquinaria para corte y conformado de metales (Plegadoras, Cizallas)", segment: "23 - Maquinaria Industrial" },
  { code: "23110000", name: "Equipos para fundici\xF3n, inyecci\xF3n de aluminio y forja", segment: "23 - Maquinaria Industrial" },
  { code: "23120000", name: "Maquinaria para transformaci\xF3n de pl\xE1sticos y caucho (Inyectoras, Extrusoras)", segment: "23 - Maquinaria Industrial" },
  { code: "23130000", name: "Maquinaria para industria textil, corte y confecci\xF3n", segment: "23 - Maquinaria Industrial" },
  { code: "23140000", name: "Maquinaria para madera, carpinter\xEDa y centros de mecanizado de tablero", segment: "23 - Maquinaria Industrial" },
  { code: "23150000", name: "Maquinaria de packaging, envasado, dosificado y etiquetado industrial", segment: "23 - Maquinaria Industrial" },
  { code: "23180000", name: "Maquinaria para procesado de alimentos, bebidas y conserveras", segment: "23 - Maquinaria Industrial" },
  { code: "23270000", name: "Equipos de soldadura industrial, corte por plasma, l\xE1ser y oxicorte", segment: "23 - Maquinaria Industrial" },
  // ===========================================================================
  // SEGMENTO 24: MANEJO DE MATERIALES, EMPAQUE Y ALMACENAJE
  // ===========================================================================
  { code: "24100000", name: "Carretillas elevadoras, transpaletas y apiladores de almac\xE9n", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24101600", name: "Cintas transportadoras, caminos de rodillos y elevadores continuos", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24110000", name: "Recipientes, contenedores de almac\xE9n y bidones industriales", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24112100", name: "Palets (Madera, Pl\xE1stico, Met\xE1licos) y jaulas de almacenamiento", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24120000", name: "Materiales y suministros para embalaje y empaquetado", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24121500", name: "Cajas de cart\xF3n ondulado y embalajes a medida", segment: "24 - Manejo de Materiales y Empaque" },
  { code: "24130000", name: "Sistemas de estanter\xEDas industriales (Racks, Paletizaci\xF3n, Cantilever)", segment: "24 - Manejo de Materiales y Empaque" },
  // ===========================================================================
  // SEGMENTO 25: VEHÍCULOS DE TRANSPORTE Y COMPONENTES
  // ===========================================================================
  { code: "25100000", name: "Veh\xEDculos comerciales ligeros, furgones y turismos corporativos", segment: "25 - Veh\xEDculos y Componentes" },
  { code: "25110000", name: "Camiones pesados, cabezas tractoras y volquetes", segment: "25 - Veh\xEDculos y Componentes" },
  { code: "25120000", name: "Remolques, semirremolques, g\xF3ndolas y plataformas de carga", segment: "25 - Veh\xEDculos y Componentes" },
  { code: "25170000", name: "Recambios, repuestos mec\xE1nicos y componentes de automoci\xF3n", segment: "25 - Veh\xEDculos y Componentes" },
  { code: "25180000", name: "Carrocer\xEDas industriales, cajas cerradas, isotermos y lonas", segment: "25 - Veh\xEDculos y Componentes" },
  { code: "25190000", name: "Neum\xE1ticos para cami\xF3n, furgoneta y maquinaria industrial", segment: "25 - Veh\xEDculos y Componentes" },
  // ===========================================================================
  // SEGMENTO 26: GENERACIÓN Y DISTRIBUCIÓN DE ENERGÍA
  // ===========================================================================
  { code: "26100000", name: "Turbinas de potencia, motores di\xE9sel de generaci\xF3n y cogeneraci\xF3n", segment: "26 - Generaci\xF3n de Energ\xEDa" },
  { code: "26110000", name: "Grupos electr\xF3genos y generadores el\xE9ctricos di\xE9sel/gas", segment: "26 - Generaci\xF3n de Energ\xEDa" },
  { code: "26120000", name: "Equipos de energ\xEDa solar fotovoltaica, paneles e inversores solares", segment: "26 - Generaci\xF3n de Energ\xEDa" },
  { code: "26130000", name: "Transformadores de potencia para subestaciones y media tensi\xF3n", segment: "26 - Generaci\xF3n de Energ\xEDa" },
  // ===========================================================================
  // SEGMENTO 27: HERRAMIENTAS GENERALES
  // ===========================================================================
  { code: "27110000", name: "Herramientas de mano no motorizadas (Llaves, destornilladores, alicates)", segment: "27 - Herramientas Generales" },
  { code: "27120000", name: "Herramientas hidr\xE1ulicas y gatos de elevaci\xF3n", segment: "27 - Herramientas Generales" },
  { code: "27130000", name: "Herramientas neum\xE1ticas (Pistolas de impacto, remachadoras)", segment: "27 - Herramientas Generales" },
  { code: "27140000", name: "Herramientas el\xE9ctricas manuales (Taladros, amoladoras, sierras circulares)", segment: "27 - Herramientas Generales" },
  // ===========================================================================
  // SEGMENTO 30: ESTRUCTURAS, CONSTRUCCIÓN Y OBRAS CIVILES
  // ===========================================================================
  { code: "30100000", name: "Componentes estructurales met\xE1licos y perfiles pesados", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30103500", name: "Materiales de acero estructural laminado", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30103501", name: "Vigas de acero (IPN, IPE, HEB, UPN) y perfiles tubulares estructurales", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30110000", name: "Hormig\xF3n preparado, cementos, morteros y yesos", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30120000", name: "Materiales para carreteras, aglomerado asf\xE1ltico y pavimentos exteriores", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30130000", name: "Ladrillos, bloques de hormig\xF3n y cer\xE1mica de obra estructural", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30140000", name: "Aislamientos t\xE9rmicos y ac\xFAsticos (Lana de roca, EPS, Panel s\xE1ndwich)", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30150000", name: "Cubiertas industriales, panel s\xE1ndwich de tejado y claraboyas", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30160000", name: "Acabados de interior, falsos techos y suelos t\xE9cnicos", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30170000", name: "Carpinter\xEDa de aluminio, ventanas climalit, puertas y vidrio estructural", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30180000", name: "Aparatos sanitarios, grifer\xEDa e instalaciones de fontaner\xEDa", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30190000", name: "Andamios met\xE1licos homologados, puntales y encofrados para obra", segment: "30 - Estructuras y Construcci\xF3n" },
  { code: "30200000", name: "Estructuras prefabricadas de hormig\xF3n y naves desmontables", segment: "30 - Estructuras y Construcci\xF3n" },
  // ===========================================================================
  // SEGMENTO 31: COMPONENTES DE MANUFACTURA Y FERRETERÍA
  // ===========================================================================
  { code: "31100000", name: "Piezas de fundici\xF3n en hierro, acero y aleaciones especiales", segment: "31 - Componentes de Manufactura" },
  { code: "31110000", name: "Piezas de forja, estampaci\xF3n met\xE1lica y embutici\xF3n", segment: "31 - Componentes de Manufactura" },
  { code: "31140000", name: "Moldes, matrices de estampaci\xF3n y utillajes de precisi\xF3n", segment: "31 - Componentes de Manufactura" },
  { code: "31150000", name: "Cables de acero trenzado, eslingas, cadenas y correas de transmisi\xF3n", segment: "31 - Componentes de Manufactura" },
  { code: "31160000", name: "Ferreter\xEDa industrial y elementos de fijaci\xF3n", segment: "31 - Componentes de Manufactura" },
  { code: "31161500", name: "Tornillos, pernos, esp\xE1rragos roscados y tuercas (Torniller\xEDa est\xE1ndar y especial)", segment: "31 - Componentes de Manufactura" },
  { code: "31161600", name: "Arandelas de presi\xF3n, planas, c\xF3nicas y pasadores de montaje", segment: "31 - Componentes de Manufactura" },
  { code: "31161700", name: "Remaches ciegos, remaches estructurales e insertos roscados", segment: "31 - Componentes de Manufactura" },
  { code: "31162400", name: "Muelles industriales, resortes de compresi\xF3n/tracci\xF3n y ballestas", segment: "31 - Componentes de Manufactura" },
  { code: "31170000", name: "Rodamientos, cojinetes, r\xF3tulas mec\xE1nicas y gu\xEDas lineales", segment: "31 - Componentes de Manufactura" },
  { code: "31190000", name: "Abrasivos industriales, discos de corte/desbaste, muelas y lijas", segment: "31 - Componentes de Manufactura" },
  { code: "31200000", name: "Adhesivos industriales, colas, siliconas y selladores t\xE9cnicos", segment: "31 - Componentes de Manufactura" },
  { code: "31201500", name: "Adhesivos anaer\xF3bicos, epoxis, poliuretanos y fijadores de roscas", segment: "31 - Componentes de Manufactura" },
  { code: "31210000", name: "Pinturas industriales, imprimaciones anticorrosivas y recubrimientos", segment: "31 - Componentes de Manufactura" },
  { code: "31230000", name: "Chapas met\xE1licas, pletinas, barras y perfiles calibrados para mecanizado", segment: "31 - Componentes de Manufactura" },
  // ===========================================================================
  // SEGMENTO 32: COMPONENTES ELECTRÓNICOS
  // ===========================================================================
  { code: "32100000", name: "Circuitos impresos (PCB multicapa) y m\xF3dulos ensamblados (PCBA)", segment: "32 - Componentes Electr\xF3nicos" },
  { code: "32110000", name: "Semiconductores discretos, diodos, transistores MOSFET e IGBT", segment: "32 - Componentes Electr\xF3nicos" },
  { code: "32120000", name: "Componentes electr\xF3nicos pasivos (Resistencias, Condensadores, Inductores)", segment: "32 - Componentes Electr\xF3nicos" },
  { code: "32130000", name: "Dispositivos optoelectr\xF3nicos, emisores l\xE1ser, fotodiodos y pantallas", segment: "32 - Componentes Electr\xF3nicos" },
  { code: "32140000", name: "Fuentes de alimentaci\xF3n conmutadas, convertidores DC/DC e inversores", segment: "32 - Componentes Electr\xF3nicos" },
  // ===========================================================================
  // SEGMENTO 39: EQUIPOS Y SUMINISTROS ELÉCTRICOS E ILUMINACIÓN
  // ===========================================================================
  { code: "39100000", name: "L\xE1mparas, tubos LED y bombillas industriales de alta eficiencia", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39110000", name: "Luminarias de nave industrial, proyectores estancos y alumbrado vial", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39111500", name: "Iluminaci\xF3n t\xE9cnica para oficinas y locales comerciales", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39120000", name: "Aparamenta el\xE9ctrica, cuadros de mando y distribuci\xF3n el\xE9ctrica", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121000", name: "Disyuntores, interruptores autom\xE1ticos, diferenciales y fusibles", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121400", name: "Conectores de potencia, bornas de carril y terminales para cables", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121500", name: "Contactores, rel\xE9s de maniobra, arrancadores y pulsadores de cuadro", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121600", name: "Bandejas portacables, canalizaciones, tubos corrugados y racores el\xE9ctricos", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121700", name: "Cables el\xE9ctricos de baja tensi\xF3n, mangueras blindadas y cableados", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39121800", name: "Sistemas de alimentaci\xF3n ininterrumpida (SAI / UPS) y bater\xEDas industriales", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  { code: "39130000", name: "Motores el\xE9ctricos as\xEDncronos trif\xE1sicos y reductores de velocidad", segment: "39 - Equipos y Suministros El\xE9ctricos" },
  // ===========================================================================
  // SEGMENTO 40: DISTRIBUCIÓN DE FLUIDOS, TUBERÍAS, BOMBAS, VÁLVULAS Y HVAC
  // ===========================================================================
  { code: "40100000", name: "Equipos de climatizaci\xF3n, calefacci\xF3n, aire acondicionado y ventilaci\xF3n (HVAC)", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40101500", name: "Unidades enfriadoras (Chillers), calderas industriales y climatizadores", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40140000", name: "Equipos para distribuci\xF3n de fluidos, gases y aire comprimido", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40141600", name: "V\xE1lvulas industriales (Compuerta, mariposa, bola, retenci\xF3n, aguja)", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40141700", name: "Actuadores neum\xE1ticos y el\xE9ctricos para automatizaci\xF3n de v\xE1lvulas", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40150000", name: "Bombas industriales (Centr\xEDfugas, sumergibles, dosificadoras, de pist\xF3n)", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40160000", name: "Filtros industriales para l\xEDquidos, gases y colectores de polvo", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  { code: "40170000", name: "Tuber\xEDas de acero al carbono, inoxidable, cobre, PVC y accesorios (Codos, bridas)", segment: "40 - Distribuci\xF3n de Fluidos y HVAC" },
  // ===========================================================================
  // SEGMENTO 41: EQUIPOS DE LABORATORIO, MEDICIÓN Y ENSAYOS
  // ===========================================================================
  { code: "41100000", name: "Equipos generales de laboratorio, autoclaves, centr\xEDfugas y estufas", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  { code: "41110000", name: "Instrumentos de medici\xF3n dimensional y control de calidad (Calibres, Micr\xF3metros)", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  { code: "41111900", name: "Man\xF3metros, transmisores de presi\xF3n, caudal\xEDmetros y sensores de nivel", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  { code: "41112200", name: "Term\xF3metros digitales, sondas PT100, termopares y c\xE1maras termogr\xE1ficas", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  { code: "41113600", name: "B\xE1sculas industriales, dinam\xF3metros y c\xE9lulas de pesaje de precisi\xF3n", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  { code: "41120000", name: "Aparatos cient\xEDficos de an\xE1lisis qu\xEDmico, espectrometr\xEDa y pH-metros", segment: "41 - Equipos de Laboratorio y Medici\xF3n" },
  // ===========================================================================
  // SEGMENTO 42: EQUIPOS Y SUMINISTROS MÉDICOS Y SANITARIOS
  // ===========================================================================
  { code: "42100000", name: "Equipos m\xE9dicos de radiolog\xEDa, ecograf\xEDa y diagn\xF3stico", segment: "42 - Equipos M\xE9dicos y Sanitarios" },
  { code: "42120000", name: "Monitores multiparam\xE9tricos, desfibriladores y electrocardiogramas", segment: "42 - Equipos M\xE9dicos y Sanitarios" },
  { code: "42130000", name: "Mobiliario cl\xEDnico, camas articuladas, camillas y mesas de quir\xF3fano", segment: "42 - Equipos M\xE9dicos y Sanitarios" },
  { code: "42140000", name: "Instrumental quir\xFArgico en acero inoxidable esterilizable", segment: "42 - Equipos M\xE9dicos y Sanitarios" },
  { code: "42190000", name: "Material m\xE9dico fungible, jeringas, ap\xF3sitos, gasas y vendajes", segment: "42 - Equipos M\xE9dicos y Sanitarios" },
  // ===========================================================================
  // SEGMENTO 43: TECNOLOGÍAS DE INFORMACIÓN Y TELECOMUNICACIONES
  // ===========================================================================
  { code: "43200000", name: "Componentes de hardware inform\xE1tico (Discos SSD, Memorias, Placas base)", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43201400", name: "Dispositivos de almacenamiento corporativo, cabinas SAN, NAS y discos", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43210000", name: "Equipos inform\xE1ticos de computaci\xF3n", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43211500", name: "Computadoras port\xE1tiles, port\xE1tiles ejecutivos y ordenadores de sobremesa", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43211600", name: "Servidores en rack, servidores en torre y sistemas para centro de datos", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43220000", name: "Equipamiento de redes de datos y telecomunicaciones", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43221500", name: "Switches de red gestionables, routers empresariales y firewalls", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43221700", name: "Puntos de acceso Wi-Fi empresariales, telefon\xEDa IP y centrales VoIP", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43230000", name: "Software comercial, sistemas operativos y suites inform\xE1ticas", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43231500", name: "Software de gesti\xF3n empresarial (ERP, CRM, SRM, N\xF3minas, Log\xEDstica)", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43232100", name: "Software de ciberseguridad, antivirus corporativo y copias de seguridad", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  { code: "43232600", name: "Software de ingenier\xEDa, dise\xF1o 3D CAD/CAM y c\xE1lculo de estructuras", segment: "43 - Tecnolog\xEDas de Informaci\xF3n y TI" },
  // ===========================================================================
  // SEGMENTO 44: EQUIPOS DE OFICINA Y PAPELERÍA
  // ===========================================================================
  { code: "44100000", name: "Impresoras multifunci\xF3n, fotocopiadoras profesionales y esc\xE1neres", segment: "44 - Equipos de Oficina y Papeler\xEDa" },
  { code: "44110000", name: "Accesorios de escritorio, destructoras de documentos y encuadernadoras", segment: "44 - Equipos de Oficina y Papeler\xEDa" },
  { code: "44120000", name: "Suministros de papeler\xEDa, papel Din A4, cuadernos y bol\xEDgrafos", segment: "44 - Equipos de Oficina y Papeler\xEDa" },
  { code: "44121500", name: "Carpetas de archivo, clasificadores de documentos y sobres", segment: "44 - Equipos de Oficina y Papeler\xEDa" },
  { code: "44122000", name: "Consumibles de impresi\xF3n, t\xF3ners l\xE1ser originales y cartuchos de tinta", segment: "44 - Equipos de Oficina y Papeler\xEDa" },
  // ===========================================================================
  // SEGMENTO 45: MULTIMEDIA, AUDIOVISUALES Y FOTOGRAFÍA
  // ===========================================================================
  { code: "45100000", name: "C\xE1maras fotogr\xE1ficas profesionales, videoc\xE1maras y tr\xEDpodes", segment: "45 - Multimedia y Audiovisuales" },
  { code: "45110000", name: "Proyectores de v\xEDdeo, pantallas interactivas para salas de reuni\xF3n y videoconferencia", segment: "45 - Multimedia y Audiovisuales" },
  { code: "45120000", name: "Equipos de sonido, altavoces, micr\xF3fonos inal\xE1mbricos y mesas de mezclas", segment: "45 - Multimedia y Audiovisuales" },
  // ===========================================================================
  // SEGMENTO 46: SEGURIDAD, PROTECCIÓN PERSONAL (EPIs) Y VIGILANCIA
  // ===========================================================================
  { code: "46150000", name: "Sistemas de control de accesos por tarjeta/biometr\xEDa y c\xE1maras CCTV", segment: "46 - Seguridad y EPIs" },
  { code: "46160000", name: "Se\xF1alizaci\xF3n de seguridad industrial, conos de tr\xE1fico y barreras viales", segment: "46 - Seguridad y EPIs" },
  { code: "46170000", name: "Sistemas autom\xE1ticos de detecci\xF3n y extinci\xF3n de incendios", segment: "46 - Seguridad y EPIs" },
  { code: "46180000", name: "Equipos de protecci\xF3n individual para trabajadores (EPI)", segment: "46 - Seguridad y EPIs" },
  { code: "46181500", name: "Calzado de seguridad (S3), cascos de protecci\xF3n, guantes t\xE9cnicos y arneses", segment: "46 - Seguridad y EPIs" },
  { code: "46181800", name: "Gafas de seguridad ocular, pantallas de soldador y protectores auditivos", segment: "46 - Seguridad y EPIs" },
  { code: "46182000", name: "Protecci\xF3n respiratoria, mascarillas FFP2/FFP3, filtros y m\xE1scaras integrales", segment: "46 - Seguridad y EPIs" },
  { code: "46190000", name: "Extintores port\xE1tiles de polvo/CO2, mangueras BIE y mantas ign\xEDfugas", segment: "46 - Seguridad y EPIs" },
  // ===========================================================================
  // SEGMENTO 47: LIMPIEZA INDUSTRIAL Y RESIDUOS
  // ===========================================================================
  { code: "47100000", name: "Fregadoras de pavimentos, barredoras industriales e hidrolimpiadoras", segment: "47 - Limpieza y Residuos" },
  { code: "47120000", name: "Contenedores de residuos, cubos con ruedas y papeleras de reciclaje", segment: "47 - Limpieza y Residuos" },
  { code: "47130000", name: "Productos qu\xEDmicos de limpieza, detergentes industriales y desengrasantes", segment: "47 - Limpieza y Residuos" },
  { code: "47131800", name: "Desinfectantes bactericidas, geles hidroalcoh\xF3licos y lej\xEDas concentradas", segment: "47 - Limpieza y Residuos" },
  // ===========================================================================
  // SEGMENTO 48: HOSTELERÍA, ALIMENTACIÓN Y RESTAURACIÓN
  // ===========================================================================
  { code: "48100000", name: "Equipamiento de hosteler\xEDa, fogones industriales, hornos y freidoras", segment: "48 - Hosteler\xEDa y Restauraci\xF3n" },
  { code: "48110000", name: "C\xE1maras frigor\xEDficas, armarios de congelaci\xF3n y abatidores de temperatura", segment: "48 - Hosteler\xEDa y Restauraci\xF3n" },
  { code: "48120000", name: "Vajillas profesionales de porcelana, cubiertos y cristaler\xEDa para hosteler\xEDa", segment: "48 - Hosteler\xEDa y Restauraci\xF3n" },
  // ===========================================================================
  // SEGMENTO 49: DEPORTES, RECREACIÓN Y GIMNASIOS
  // ===========================================================================
  { code: "49100000", name: "Equipos de musculaci\xF3n, cintas de correr y maquinaria de fitness", segment: "49 - Deportes y Recreaci\xF3n" },
  { code: "49120000", name: "Equipamiento para campos deportivos, pistas de p\xE1del y canastas", segment: "49 - Deportes y Recreaci\xF3n" },
  // ===========================================================================
  // SEGMENTO 50: ALIMENTOS, BEBIDAS Y TABACO
  // ===========================================================================
  { code: "50100000", name: "Frutas, hortalizas, legumbres y verduras frescas", segment: "50 - Alimentos y Bebidas" },
  { code: "50110000", name: "Carnes frescas, embutidos y productos c\xE1rnicos elaborados", segment: "50 - Alimentos y Bebidas" },
  { code: "50120000", name: "Pescados frescos, mariscos y conservas de pescado", segment: "50 - Alimentos y Bebidas" },
  { code: "50130000", name: "Productos l\xE1cteos, quesos, leche, mantequilla y derivados", segment: "50 - Alimentos y Bebidas" },
  { code: "50150000", name: "Aceites vegetales comestibles (Oliva virgen extra, girasol) y grasas", segment: "50 - Alimentos y Bebidas" },
  { code: "50160000", name: "Az\xFAcar, reposter\xEDa industrial, chocolates y cacaos", segment: "50 - Alimentos y Bebidas" },
  { code: "50180000", name: "Harinas, pastas alimenticias, panader\xEDa y galletas", segment: "50 - Alimentos y Bebidas" },
  { code: "50200000", name: "Bebidas no alcoh\xF3licas, aguas minerales, caf\xE9s en grano y t\xE9s", segment: "50 - Alimentos y Bebidas" },
  { code: "50210000", name: "Vinos, cervezas, sidras y bebidas espirituosas", segment: "50 - Alimentos y Bebidas" },
  // ===========================================================================
  // SEGMENTO 51: MEDICAMENTOS Y FARMACIA
  // ===========================================================================
  { code: "51100000", name: "Medicamentos antiinfecciosos sist\xE9micos y antibi\xF3ticos", segment: "51 - Medicamentos y Farmacia" },
  { code: "51110000", name: "Medicamentos para el sistema cardiovascular e hipertensi\xF3n", segment: "51 - Medicamentos y Farmacia" },
  { code: "51120000", name: "Medicamentos analg\xE9sicos, antiinflamatorios y anest\xE9sicos", segment: "51 - Medicamentos y Farmacia" },
  { code: "51180000", name: "Vacunas, sueros biol\xF3gicos e inmunotratamientos", segment: "51 - Medicamentos y Farmacia" },
  // ===========================================================================
  // SEGMENTO 52: ARTÍCULOS DOMÉSTICOS Y ELECTRODOMÉSTICOS
  // ===========================================================================
  { code: "52140000", name: "Grandes electrodom\xE9sticos (Neveras, microondas, lavavajillas)", segment: "52 - Art\xEDculos Dom\xE9sticos" },
  { code: "52150000", name: "Peque\xF1o electrodom\xE9stico, cafeteras y menaje del hogar", segment: "52 - Art\xEDculos Dom\xE9sticos" },
  // ===========================================================================
  // SEGMENTO 53: ROPA, CALZADO Y VESTUARIO LABORAL
  // ===========================================================================
  { code: "53100000", name: "Ropa de trabajo, uniformes corporativos y vestuario de alta visibilidad", segment: "53 - Ropa y Vestuario" },
  { code: "53110000", name: "Calzado profesional, botas de trabajo y zapatos comerciales", segment: "53 - Ropa y Vestuario" },
  { code: "53130000", name: "Art\xEDculos de aseo personal, dispensadores de jab\xF3n y papel toalla", segment: "53 - Ropa y Vestuario" },
  // ===========================================================================
  // SEGMENTO 54: JOYERÍA, REGALOS Y MERCHANDISING
  // ===========================================================================
  { code: "54110000", name: "Relojes de pulsera y control horario", segment: "54 - Joyer\xEDa y Regalos" },
  { code: "54120000", name: "Regalos publicitarios de empresa, merchandising corporativo y trofeos", segment: "54 - Joyer\xEDa y Regalos" },
  // ===========================================================================
  // SEGMENTO 55: PUBLICACIONES E IMPRESOS
  // ===========================================================================
  { code: "55100000", name: "Libros t\xE9cnicos, manuales de usuario y cat\xE1logos comerciales impresos", segment: "55 - Publicaciones e Impresos" },
  { code: "55120000", name: "Etiquetas adhesivas en bobina, c\xF3digos de barras y precintos impresos", segment: "55 - Publicaciones e Impresos" },
  // ===========================================================================
  // SEGMENTO 56: MUEBLES Y MOBILIARIO DE OFICINA
  // ===========================================================================
  { code: "56100000", name: "Muebles de oficina operativos (Sillas ergon\xF3micas, mesas de trabajo)", segment: "56 - Mobiliario de Oficina" },
  { code: "56110000", name: "Mesas de reuniones, despachos de direcci\xF3n y mostradores de recepci\xF3n", segment: "56 - Mobiliario de Oficina" },
  { code: "56120000", name: "Armarios met\xE1licos de persiana, estanter\xEDas de oficina y archivadores", segment: "56 - Mobiliario de Oficina" },
  // ===========================================================================
  // SEGMENTO 60: MATERIAL EDUCATIVO Y ARTES
  // ===========================================================================
  { code: "60100000", name: "Material did\xE1ctico para formaci\xF3n t\xE9cnica y kits de aprendizaje", segment: "60 - Material Educativo y Artes" },
  { code: "60120000", name: "Materiales para bellas artes, dibujo t\xE9cnico y maquetaci\xF3n", segment: "60 - Material Educativo y Artes" },
  // ===========================================================================
  // SEGMENTO 70: SERVICIOS AGRÍCOLAS Y FORESTALES
  // ===========================================================================
  { code: "70100000", name: "Servicios de preparaci\xF3n de suelos, siembra y recolecci\xF3n agr\xEDcola", segment: "70 - Servicios Agr\xEDcolas y Forestales" },
  { code: "70130000", name: "Servicios de prevenci\xF3n de incendios forestales, podas y silvicultura", segment: "70 - Servicios Agr\xEDcolas y Forestales" },
  // ===========================================================================
  // SEGMENTO 71: SERVICIOS DE MINERÍA, PETRÓLEO Y GAS
  // ===========================================================================
  { code: "71100000", name: "Servicios de voladuras, barrenado y explotaci\xF3n minera", segment: "71 - Servicios de Miner\xEDa y Petr\xF3leo" },
  { code: "71110000", name: "Servicios de prospecci\xF3n geof\xEDsica, ensayos geot\xE9cnicos y sondeos", segment: "71 - Servicios de Miner\xEDa y Petr\xF3leo" },
  { code: "71120000", name: "Servicios de mantenimiento de gasoductos, oleoductos y refiner\xEDas", segment: "71 - Servicios de Miner\xEDa y Petr\xF3leo" },
  // ===========================================================================
  // SEGMENTO 72: SERVICIOS DE CONSTRUCCIÓN Y MANTENIMIENTO DE EDIFICIOS
  // ===========================================================================
  { code: "72100000", name: "Servicios integrales de mantenimiento de edificios, naves e instalaciones", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72101500", name: "Servicios de mantenimiento preventivo y correctivo en edificios", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72101503", name: "Servicios de mantenimiento de climatizaci\xF3n, fr\xEDo industrial y HVAC", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72101511", name: "Servicios de fontaner\xEDa, redes de agua, gas y saneamiento", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72110000", name: "Servicios de construcci\xF3n de viviendas y edificios residenciales", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72120000", name: "Servicios de construcci\xF3n de naves industriales, almacenes y oficinas", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72130000", name: "Servicios de obra civil, puentes, viales y canalizaciones", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72140000", name: "Servicios de pavimentaci\xF3n, asfaltado y hormigonado de explanadas", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72150000", name: "Servicios de oficios de construcci\xF3n (Alba\xF1iler\xEDa, yesos, pintura de obra)", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72151500", name: "Servicios de instalaci\xF3n el\xE9ctrica en baja y media tensi\xF3n en edificios", segment: "72 - Construcci\xF3n y Mantenimiento" },
  { code: "72151600", name: "Servicios de carpinter\xEDa met\xE1lica, cerrajer\xEDa y montaje de puertas", segment: "72 - Construcci\xF3n y Mantenimiento" },
  // ===========================================================================
  // SEGMENTO 73: SERVICIOS DE PRODUCCIÓN INDUSTRIAL Y FABRICACIÓN
  // ===========================================================================
  { code: "73100000", name: "Servicios de mecanizado CNC por encargo (Torneado, Fresado, Rectificado)", segment: "73 - Servicios de Producci\xF3n Industrial" },
  { code: "73110000", name: "Servicios de calderer\xEDa, corte por l\xE1ser, oxicorte y plegado de chapa", segment: "73 - Servicios de Producci\xF3n Industrial" },
  { code: "73120000", name: "Servicios de tratamientos t\xE9rmicos, galvanizado, cromado y pintura epoxi", segment: "73 - Servicios de Producci\xF3n Industrial" },
  { code: "73130000", name: "Servicios de moldeo e inyecci\xF3n de pl\xE1stico y caucho a medida", segment: "73 - Servicios de Producci\xF3n Industrial" },
  { code: "73140000", name: "Servicios de subcontrataci\xF3n, ensamblaje de conjuntos y montaje industrial", segment: "73 - Servicios de Producci\xF3n Industrial" },
  // ===========================================================================
  // SEGMENTO 76: SERVICIOS DE LIMPIEZA Y GESTIÓN DE RESIDUOS
  // ===========================================================================
  { code: "76100000", name: "Servicios de descontaminaci\xF3n de suelos, dep\xF3sitos y retirada de amianto", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76110000", name: "Servicios de limpieza profesional para empresas, oficinas y f\xE1bricas", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76111500", name: "Servicios de limpieza general peri\xF3dica, cristales y desinfecci\xF3n", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76120000", name: "Servicios de recogida, transporte y valorizaci\xF3n de residuos no peligrosos", segment: "76 - Servicios de Limpieza y Residuos" },
  { code: "76130000", name: "Servicios de gesti\xF3n integral y destrucci\xF3n de residuos peligrosos y t\xF3xicos", segment: "76 - Servicios de Limpieza y Residuos" },
  // ===========================================================================
  // SEGMENTO 77: SERVICIOS MEDIOAMBIENTALES Y RECURSOS
  // ===========================================================================
  { code: "77100000", name: "Servicios de consultor\xEDa medioambiental, planes de sostenibilidad y huella de carbono", segment: "77 - Servicios Medioambientales" },
  { code: "77110000", name: "Servicios de monitorizaci\xF3n de emisiones atmosf\xE9ricas y ruidos", segment: "77 - Servicios Medioambientales" },
  { code: "77120000", name: "Servicios de depuraci\xF3n, tratamiento de efluentes y gesti\xF3n de aguas residuales", segment: "77 - Servicios Medioambientales" },
  // ===========================================================================
  // SEGMENTO 78: SERVICIOS DE TRANSPORTE, ALMACENAJE Y LOGÍSTICA
  // ===========================================================================
  { code: "78100000", name: "Servicios de transporte de mercanc\xEDas nacional e internacional", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78101500", name: "Servicios de transporte a\xE9reo de carga y mercanc\xEDas urgentes", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78101800", name: "Servicios de transporte de mercanc\xEDas por carretera (Carga completa / Grupaje)", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78101900", name: "Servicios de transporte mar\xEDtimo de contenedores (FCL / LCL)", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78102200", name: "Servicios de mensajer\xEDa urgente, paqueter\xEDa y valija empresarial", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78120000", name: "Servicios de manipulaci\xF3n de carga, carretilleros y estiba portuaria", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78121600", name: "Servicios de almacenaje log\xEDstico de mercanc\xEDas, dep\xF3sito aduanero y picking", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78121605", name: "Servicios de almacenamiento de mercanc\xEDas y bodegaje general", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  { code: "78140000", name: "Servicios de transitarios internacionales y gesti\xF3n aduanera (Dua)", segment: "78 - Transporte, Almacenaje y Log\xEDstica" },
  // ===========================================================================
  // SEGMENTO 80: GESTIÓN EMPRESARIAL, CONSULTORÍA, LEGAL Y RRHH
  // ===========================================================================
  { code: "80100000", name: "Servicios de consultor\xEDa de gesti\xF3n empresarial y desarrollo de negocio", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80101500", name: "Servicios de consultor\xEDa de direcci\xF3n estrat\xE9gica y reestructuraci\xF3n", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80110000", name: "Servicios de recursos humanos, selecci\xF3n de ejecutivos y trabajo temporal (ETT)", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80120000", name: "Servicios jur\xEDdicos, asesor\xEDa legal mercantil, laboral y societaria", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80130000", name: "Servicios inmobiliarios corporativos, tasaciones y gesti\xF3n de naves/oficinas", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80140000", name: "Servicios de marketing, estudios de mercado y relaciones p\xFAblicas", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  { code: "80160000", name: "Servicios de consultor\xEDa de gesti\xF3n de calidad, certificaci\xF3n ISO y auditor\xEDas de proveedores", segment: "80 - Gesti\xF3n Empresarial y Consultor\xEDa" },
  // ===========================================================================
  // SEGMENTO 81: INGENIERÍA, ARQUITECTURA, I+D Y SERVICIOS TI
  // ===========================================================================
  { code: "81100000", name: "Servicios profesionales de ingenier\xEDa mec\xE1nica, civil e industrial", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81101500", name: "Servicios de ingenier\xEDa de proyectos, c\xE1lculo de estructuras y direcci\xF3n de obra", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81101600", name: "Servicios de arquitectura, dise\xF1o t\xE9cnico y proyectos de legalizaci\xF3n", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81110000", name: "Servicios de tecnolog\xEDas de la informaci\xF3n y consultor\xEDa de sistemas", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81111500", name: "Servicios de desarrollo de software a medida, apps y soluciones cloud", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81111800", name: "Servicios de mantenimiento, administraci\xF3n y soporte de sistemas inform\xE1ticos", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81112000", name: "Servicios de ciberseguridad, auditor\xEDas de seguridad y respuesta a incidentes", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81112100", name: "Servicios de computaci\xF3n en la nube (Cloud hosting, AWS, Azure, Google Cloud)", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  { code: "81140000", name: "Servicios de ensayos de laboratorio t\xE9cnico, control de calidad y calibraci\xF3n", segment: "81 - Ingenier\xEDa, I+D y Tecnolog\xEDa" },
  // ===========================================================================
  // SEGMENTO 82: SERVICIOS EDITORIALES, DISEÑO Y PUBLICIDAD
  // ===========================================================================
  { code: "82100000", name: "Servicios de agencias de publicidad y planificaci\xF3n de medios", segment: "82 - Editorial, Dise\xF1o y Publicidad" },
  { code: "82110000", name: "Servicios de dise\xF1o gr\xE1fico, dise\xF1o web y branding de marca", segment: "82 - Editorial, Dise\xF1o y Publicidad" },
  { code: "82120000", name: "Servicios de imprenta profesional, reprograf\xEDa y rotulaci\xF3n de veh\xEDculos", segment: "82 - Editorial, Dise\xF1o y Publicidad" },
  { code: "82140000", name: "Servicios de dise\xF1o de interiores, escaparatismo y stands feriales", segment: "82 - Editorial, Dise\xF1o y Publicidad" },
  // ===========================================================================
  // SEGMENTO 83: SERVICIOS PÚBLICOS
  // ===========================================================================
  { code: "83100000", name: "Servicios de suministro de energ\xEDa el\xE9ctrica y comercializaci\xF3n de luz", segment: "83 - Servicios P\xFAblicos" },
  { code: "83101800", name: "Servicios de suministro de gas canalizado para industrias", segment: "83 - Servicios P\xFAblicos" },
  { code: "83101500", name: "Servicios de abastecimiento de agua y redes de saneamiento", segment: "83 - Servicios P\xFAblicos" },
  // ===========================================================================
  // SEGMENTO 84: SERVICIOS FINANCIEROS, SEGUROS Y AUDITORÍA
  // ===========================================================================
  { code: "84100000", name: "Servicios bancarios corporativos, l\xEDneas de cr\xE9dito y confirming", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84110000", name: "Servicios de contabilidad, auditor\xEDa oficial de cuentas y asesor\xEDa fiscal", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84111500", name: "Servicios de auditor\xEDa financiera, balances contables y compliance fiscal", segment: "84 - Servicios Financieros y Seguros" },
  { code: "84120000", name: "Servicios de corredur\xEDa de seguros (Responsabilidad civil, cr\xE9dito, flotas, naves)", segment: "84 - Servicios Financieros y Seguros" },
  // ===========================================================================
  // SEGMENTO 85: SERVICIOS DE SALUD Y PREVENCIÓN DE RIESGOS (PRL)
  // ===========================================================================
  { code: "85100000", name: "Servicios sanitarios de medicina asistencial y cl\xEDnicas", segment: "85 - Servicios de Salud y PRL" },
  { code: "85120000", name: "Servicios de prevenci\xF3n de riesgos laborales (PRL) y reconocimientos m\xE9dicos de empresa", segment: "85 - Servicios de Salud y PRL" },
  { code: "85150000", name: "Servicios de ambulancias y atenci\xF3n sanitaria de urgencia", segment: "85 - Servicios de Salud y PRL" },
  // ===========================================================================
  // SEGMENTO 86: SERVICIOS DE EDUCACIÓN Y FORMACIÓN
  // ===========================================================================
  { code: "86100000", name: "Servicios de educaci\xF3n superior y escuelas de negocios", segment: "86 - Educaci\xF3n y Formaci\xF3n" },
  { code: "86110000", name: "Servicios de formaci\xF3n profesional reglada y centros de FP", segment: "86 - Educaci\xF3n y Formaci\xF3n" },
  { code: "86130000", name: "Servicios de formaci\xF3n continua para trabajadores y cursos t\xE9cnicos a medida", segment: "86 - Educaci\xF3n y Formaci\xF3n" },
  { code: "86131500", name: "Servicios de formaci\xF3n t\xE9cnica especializada, prevenci\xF3n e idiomas para empresas", segment: "86 - Educaci\xF3n y Formaci\xF3n" },
  // ===========================================================================
  // SEGMENTO 90: VIAJES, ALOJAMIENTO Y CATERING CORPORATIVO
  // ===========================================================================
  { code: "90100000", name: "Servicios de catering corporativo y comedores de empresa", segment: "90 - Viajes, Alojamiento y Catering" },
  { code: "90110000", name: "Servicios de agencias de viajes corporativas y reservas de billetes de avi\xF3n/tren", segment: "90 - Viajes, Alojamiento y Catering" },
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
  { code: "93140000", name: "Servicios de gesti\xF3n de tasas, tributos locales y tramitaci\xF3n administrativa", segment: "93 - Servicios Administrativos P\xFAblicos" },
  // ===========================================================================
  // SEGMENTO 94: ORGANIZACIONES Y ASOCIACIONES EMPRESARIALES
  // ===========================================================================
  { code: "94100000", name: "Servicios de asociaciones empresariales, gremios industriales y c\xE1maras de comercio", segment: "94 - Asociaciones y Clubes" },
  // ===========================================================================
  // SEGMENTO 95: INMUEBLES, TERRENOS Y NAVES INDUSTRIALES
  // ===========================================================================
  { code: "95100000", name: "Suelos, parcelas r\xFAsticas e industriales para implantaci\xF3n de f\xE1bricas", segment: "95 - Inmuebles y Naves Industriales" },
  { code: "95110000", name: "Naves industriales, almacenes log\xEDsticos y f\xE1bricas en venta o alquiler", segment: "95 - Inmuebles y Naves Industriales" },
  { code: "95120000", name: "Edificios de oficinas comerciales y parques empresariales", segment: "95 - Inmuebles y Naves Industriales" }
];
function normalizeText(text) {
  return (text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}
function searchUnspscCatalog(query, segmentCodeFilter) {
  let list = UNSPSC_CATALOG;
  if (segmentCodeFilter && segmentCodeFilter.trim() !== "") {
    const cleanSegment = segmentCodeFilter.trim();
    list = list.filter((item) => {
      return item.code.startsWith(cleanSegment) || item.segment && item.segment.startsWith(cleanSegment);
    });
  }
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return list.slice(0, 30);
  }
  const cleanDigits = cleanQuery.replace(/\D/g, "");
  if (cleanDigits.length >= 2) {
    const numericMatches = list.filter((item) => item.code.includes(cleanDigits));
    if (numericMatches.length > 0) {
      return numericMatches.slice(0, 25);
    }
  }
  const tokens = normalizeText(cleanQuery).split(/\s+/).filter(Boolean);
  const matched = list.filter((item) => {
    const searchable = normalizeText(`${item.code} ${item.name} ${item.segment || ""}`);
    return tokens.every((token) => searchable.includes(token));
  });
  return matched.slice(0, 30);
}

// server.ts
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "10mb" }));
var serverCustomApiKey = "";
var initialEnvKey = (process.env.GEMINI_API_KEY || "").trim();
if (initialEnvKey && initialEnvKey !== "MY_GEMINI_API_KEY") {
  serverCustomApiKey = initialEnvKey;
}
function getGeminiClient(explicitKey) {
  const apiKey = (explicitKey || serverCustomApiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey === "undefined" || apiKey === "null") {
    return null;
  }
  try {
    return new import_genai.GoogleGenAI({ apiKey });
  } catch (err) {
    console.warn("Error creating GoogleGenAI instance:", err);
    return null;
  }
}
function getLocalFallbackSearch(query) {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return { codes: searchUnspscCatalog("", "").slice(0, 20) };
  }
  const catalogResults = searchUnspscCatalog(cleanQuery);
  if (catalogResults.length > 0) {
    return { codes: catalogResults };
  }
  const cleanNum = cleanQuery.replace(/\D/g, "");
  if (cleanNum.length >= 2) {
    const code8 = cleanNum.padEnd(8, "0");
    const prefix2 = code8.substring(0, 2);
    const matchedSegment = UNSPSC_SEGMENTS.find((s) => s.segmentCode === prefix2);
    const segmentName = matchedSegment ? matchedSegment.name : "Segmento UNSPSC " + prefix2;
    return {
      codes: [
        {
          code: code8,
          name: `Clasificaci\xF3n UNSPSC (C\xF3digo ${code8})`,
          segment: segmentName
        }
      ]
    };
  }
  return { codes: [] };
}
function generateLocalSRMInsights(entityType, name, details = {}, history = []) {
  const isEmpresa = entityType === "empresa";
  const now = /* @__PURE__ */ new Date();
  const sortedHistory = [...history || []].sort((a, b) => {
    const dateA = new Date(a.date || a.fecha || 0).getTime();
    const dateB = new Date(b.date || b.fecha || 0).getTime();
    return dateB - dateA;
  });
  const totalInteractions = sortedHistory.length;
  let lastContactDate = null;
  let daysSinceLastContact = null;
  if (totalInteractions > 0 && sortedHistory[0].date) {
    const parsed = new Date(sortedHistory[0].date);
    if (!isNaN(parsed.getTime())) {
      lastContactDate = parsed;
      daysSinceLastContact = Math.max(0, Math.floor((now.getTime() - lastContactDate.getTime()) / (1e3 * 60 * 60 * 24)));
    }
  }
  const interactionTypes = {};
  sortedHistory.forEach((item) => {
    const t = (item.type || item.tipo || "comunicaci\xF3n").toLowerCase();
    interactionTypes[t] = (interactionTypes[t] || 0) + 1;
  });
  let healthScore = 70;
  const rating = Number(details.calificacion || details.rating || 3);
  healthScore += (rating - 3) * 10;
  const estado = String(details.estado || "activo").toLowerCase();
  if (estado === "activo" || estado === "homologado") healthScore += 10;
  else if (estado === "en_revision" || estado === "pendiente" || estado === "prospecto") healthScore += 0;
  else if (estado === "inactivo" || estado === "bloqueado") healthScore -= 25;
  if (daysSinceLastContact !== null) {
    if (daysSinceLastContact <= 30) healthScore += 10;
    else if (daysSinceLastContact > 90) healthScore -= 15;
  } else {
    healthScore -= 10;
  }
  healthScore = Math.max(10, Math.min(100, healthScore));
  let stars = "\u2B50\u2B50\u2B50\u2606\u2606";
  if (rating >= 5) stars = "\u2B50\u2B50\u2B50\u2B50\u2B50";
  else if (rating >= 4) stars = "\u2B50\u2B50\u2B50\u2B50\u2606";
  else if (rating >= 3) stars = "\u2B50\u2B50\u2B50\u2606\u2606";
  else if (rating >= 2) stars = "\u2B50\u2B50\u2606\u2606\u2606";
  else stars = "\u2B50\u2606\u2606\u2606\u2606";
  if (isEmpresa) {
    const sector = details.sector || details.categoria || details.tipo || "Sector Comercial / Industrial";
    const ciudad = details.ciudad || details.provincia || "Espa\xF1a";
    const cif = details.cif || details.nit || "No especificado";
    const unspscCodes = details.codigosUNSPSC || details.unspsc || [];
    const certs = details.certificaciones || [];
    const paymentTerms = details.condicionesPago || "30/60 d\xEDas fecha factura";
    return `### \u{1F3E2} 1. Resumen de Perfil Ejecutivo
- **Proveedor**: **${name}** (${sector} \u2014 ${ciudad})
- **Identificador Fiscal**: \`${cif}\`
- **\xCDndice de Salud SRM**: **${healthScore}/100** (${healthScore >= 75 ? "\u{1F7E2} \xD3ptimo / Alta Confianza" : healthScore >= 50 ? "\u{1F7E1} Estable / Supervisi\xF3n Habitual" : "\u{1F534} En Riesgo / Requiere Atenci\xF3n Inmediata"})
- **Calificaci\xF3n del Proveedor**: ${stars} (${rating}/5)
- **Estado Operativo**: \`${estado.toUpperCase()}\`
- **Condiciones Comerciales**: ${paymentTerms}
${certs.length > 0 ? `- **Certificaciones Registradas**: ${certs.join(", ")}` : ""}
${unspscCodes.length > 0 ? `- **Familias UNSPSC Vinculadas**: ${unspscCodes.slice(0, 3).join(", ")}` : ""}

### \u{1F91D} 2. An\xE1lisis de Relaci\xF3n y Engagement
- **Interacciones Registradas**: **${totalInteractions}** eventos en el sistema.
${lastContactDate ? `- **\xDAltimo Contacto**: Hace **${daysSinceLastContact} d\xEDas** (${lastContactDate.toLocaleDateString("es-ES")}).` : `- **\xDAltimo Contacto**: *Sin interacciones previas registradas.*`}
- **Desglose de Comunicaciones**: ${Object.entries(interactionTypes).map(([k, v]) => `**${k}**: ${v}`).join(" | ") || "Ninguna registrada"}
- **Diagn\xF3stico de Cadencia**: ${daysSinceLastContact === null ? "\u26A0\uFE0F *Sin historial*: Conviene agendar una primera reuni\xF3n de presentaci\xF3n o formalizaci\xF3n de cat\xE1logo." : daysSinceLastContact > 60 ? "\u26A0\uFE0F *Desconexi\xF3n detectada*: Han transcurrido m\xE1s de 60 d\xEDas sin actividad directa. Se aconseja reactivar contacto para validar disponibilidad y tarifas." : "\u2705 *Cadencia activa*: La relaci\xF3n mantiene un flujo constante y adecuado para la prevenci\xF3n de incidencias y control de plazos."}

### \u{1F3AF} 3. Recomendaciones Estrat\xE9gicas de Acci\xF3n
1. **${daysSinceLastContact === null || daysSinceLastContact > 45 ? "Planificar Reuni\xF3n de Coordinaci\xF3n" : "Revisi\xF3n Peri\xF3dica de Acuerdos"}**: Agendar una sesi\xF3n breve con el interlocutor comercial para validar condiciones vigentes, plazos de entrega y requerimientos del pr\xF3ximo trimestre.
2. **${rating < 3.5 ? "Plan de Homologaci\xF3n y Calidad" : "Consolidaci\xF3n de Proveedor Estrat\xE9gico"}**: ${rating < 3.5 ? "Identificar motivos de valoraci\xF3n media/baja y solicitar un plan de acciones correctivas." : "Explorar acuerdos marco a largo plazo o rappel por volumen acumulado para optimizar el gasto de compras."}
3. **Gesti\xF3n Documental y Cumplimiento**: Comprobar la vigencia de fichas t\xE9cnicas, certificados de calidad y coberturas legales antes de la emisi\xF3n de nuevos pedidos.

### \u2709\uFE0F 4. Plantilla de Comunicaci\xF3n Personalizada
**Asunto**: *Seguimiento operativo y actualizaci\xF3n de acuerdos comerciales \u2014 SRM*

*Estimado equipo de ${name},*

Esperamos que se encuentren muy bien. Nos ponemos en contacto desde el Departamento de Compras con motivo del seguimiento y gesti\xF3n peri\xF3dica de nuestros proveedores clave.

Nos gustar\xEDa coordinar una breve reuni\xF3n o llamada de seguimiento en los pr\xF3ximos d\xEDas con el objetivo de:
- Revisar el estado de nuestras \xF3rdenes de compra y niveles de servicio recientes.
- Actualizar el cat\xE1logo de referencias y condiciones comerciales para el periodo entrante.
- Garantizar que toda la documentaci\xF3n t\xE9cnica y de homologaci\xF3n se encuentre debidamente al d\xEDa.

\xBFQu\xE9 d\xEDa y franja horaria les resultar\xEDa m\xE1s conveniente la pr\xF3xima semana para una breve llamada?

Agradecemos de antemano su colaboraci\xF3n y compromiso.

*Atentamente,*  
**Equipo de Gesti\xF3n de Proveedores (SRM)**`;
  } else {
    const cargo = details.cargo || details.puesto || "Contacto Comercial";
    const email = details.email || "correo@proveedor.com";
    const tel = details.telefono || details.movil || "No registrado";
    const dep = details.departamento || "Comercial / Ventas";
    return `### \u{1F464} 1. Perfil Inteligente del Contacto
- **Nombre**: **${name}**
- **Cargo / Rol**: **${cargo}** (${dep})
- **Datos de Contacto**: Email: \`${email}\` | Tel\xE9fono: \`${tel}\`
- **\xCDndice de Actividad**: **${healthScore}/100**
${details.esPrincipal ? "- **Rol Estrat\xE9gico**: \u2B50 **Interlocutor Principal / Decisor Clave**" : ""}

### \u{1F4AC} 2. An\xE1lisis del Historial de Interacciones
- **Interacciones Registradas**: **${totalInteractions}** eventos con este contacto.
${lastContactDate ? `- **\xDAltimo Intercambio**: Hace **${daysSinceLastContact} d\xEDas** (${lastContactDate.toLocaleDateString("es-ES")}).` : `- **\xDAltimo Intercambio**: *A\xFAn no se han registrado eventos directos con este contacto.*`}
- **Canales m\xE1s frecuentes**: ${Object.entries(interactionTypes).map(([k, v]) => `**${k}**: ${v}`).join(", ") || "Pendiente de inicio"}

### \u{1F680} 3. Recomendaciones de Seguimiento
1. **${daysSinceLastContact === null || daysSinceLastContact > 30 ? "Reanudar Comunicaci\xF3n Directa" : "Mantener Seguimiento Fluido"}**: Enviar un mensaje breve de cortes\xEDa para dar seguimiento a las \xFAltimas gestiones y confirmar disponibilidad.
2. **Consolidaci\xF3n de Rol**: Registrar a este contacto como referente para pedidos urgentes, escalado de incidencias o consultas t\xE9cnicas espec\xEDficas.

### \u2709\uFE0F 4. Plantilla de Correo Personalizada
**Asunto**: *Seguimiento comercial / Coordinaci\xF3n de necesidades \u2014 SRM*

*Hola ${name.split(" ")[0] || name},*

Espero que est\xE9s teniendo una excelente semana.

Te escribo para dar seguimiento a nuestras conversaciones recientes y coordinar conjuntamente las necesidades y solicitudes de suministro que tenemos previstas para las pr\xF3ximas semanas.

\xBFTendr\xEDas disponibilidad para una breve llamada de 10 minutos entre ma\xF1ana o pasado para alinearnos?

Quedo a la espera de tus comentarios. \xA1Muchas gracias!

*Un cordial saludo,*  
**Gesti\xF3n de Compras y Proveedores**`;
  }
}
var serverCustomSmtpConfig = null;
function getMailTransporter() {
  const host = serverCustomSmtpConfig?.host || process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(serverCustomSmtpConfig?.port || process.env.SMTP_PORT || 587);
  const user = serverCustomSmtpConfig?.user || process.env.SMTP_USER || process.env.GMAIL_USER || "";
  const pass = serverCustomSmtpConfig?.pass || process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "";
  if (!user || !pass) {
    return null;
  }
  return import_nodemailer.default.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
}
async function sendSuperadminNewUserNotification(newUserEmail, userUid) {
  const superadminEmail = process.env.SUPERADMIN_EMAIL || "antoniomartin@gmail.com";
  const transporter = getMailTransporter();
  const formattedDate = (/* @__PURE__ */ new Date()).toLocaleString("es-ES", {
    dateStyle: "full",
    timeStyle: "short"
  });
  if (transporter) {
    try {
      const fromAddr = process.env.SMTP_FROM || process.env.SMTP_USER || process.env.GMAIL_USER;
      await transporter.sendMail({
        from: `"SRM Aura - Notificaciones" <${fromAddr}>`,
        to: superadminEmail,
        subject: `\u{1F514} Nueva solicitud de registro en SRM Aura: ${newUserEmail}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
            <div style="background: #4f46e5; color: white; padding: 18px 24px; border-radius: 8px 8px 0 0; text-align: center;">
              <h2 style="margin: 0; font-size: 20px;">SRM Aura \u2014 Gesti\xF3n de Usuarios</h2>
            </div>
            <div style="padding: 24px;">
              <p style="font-size: 15px; color: #334155; margin-top: 0;">Hola <strong>Antonio</strong>,</p>
              <p style="font-size: 14px; color: #334155; line-height: 1.5;">
                Se ha registrado una nueva cuenta en la plataforma SRM Aura que requiere tu revisi\xF3n y aprobaci\xF3n:
              </p>
              <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 16px; border-radius: 8px; margin: 18px 0;">
                <p style="margin: 6px 0; font-size: 14px;"><strong>\u{1F4E7} Correo del solicitante:</strong> <a href="mailto:${newUserEmail}" style="color: #4f46e5; font-weight: bold;">${newUserEmail}</a></p>
                <p style="margin: 6px 0; font-size: 14px;"><strong>\u{1F4C5} Fecha de registro:</strong> ${formattedDate}</p>
                <p style="margin: 6px 0; font-size: 14px;"><strong>\u23F3 Estado actual:</strong> <span style="background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: bold;">Pendiente de Aprobaci\xF3n</span></p>
                ${userUid ? `<p style="margin: 6px 0; font-size: 12px; color: #64748b;"><strong>ID de usuario:</strong> ${userUid}</p>` : ""}
              </div>
              <p style="font-size: 13px; color: #64748b; line-height: 1.5;">
                El usuario permanece en estado de espera y <strong>no podr\xE1 consultar ni acceder a la base de datos de proveedores</strong> hasta que apruebes su solicitud desde el <strong>Panel de Supervisi\xF3n</strong> de SRM Aura.
              </p>
            </div>
            <div style="padding: 16px 24px; background: #f1f5f9; border-top: 1px solid #e2e8f0; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">Notificaci\xF3n autom\xE1tica de seguridad generada por SRM Aura.</p>
            </div>
          </div>
        `
      });
      return { sent: true };
    } catch (err) {
      console.warn("Error enviando email con nodemailer:", err.message);
      return { sent: false, error: err.message };
    }
  } else {
    console.log(`[AVISO EMAIL SUPERADMIN] Nuevo usuario registrado: ${newUserEmail}. Notificaci\xF3n registrada para ${superadminEmail}.`);
    return { sent: false, reason: "smtp_not_configured" };
  }
}
async function sendUserApprovalNotification(userEmail) {
  const transporter = getMailTransporter();
  if (transporter) {
    try {
      const fromAddr = process.env.SMTP_FROM || process.env.SMTP_USER || process.env.GMAIL_USER;
      await transporter.sendMail({
        from: `"SRM Aura" <${fromAddr}>`,
        to: userEmail,
        subject: `\u2705 Tu cuenta en SRM Aura ha sido aprobada`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
            <div style="background: #10b981; color: white; padding: 18px 24px; border-radius: 8px 8px 0 0; text-align: center;">
              <h2 style="margin: 0; font-size: 20px;">\xA1Cuenta Aprobada!</h2>
            </div>
            <div style="padding: 24px;">
              <p style="font-size: 15px; color: #334155;">Hola,</p>
              <p style="font-size: 14px; color: #334155; line-height: 1.5;">
                Tu cuenta para <strong>${userEmail}</strong> en la plataforma <strong>SRM Aura</strong> ha sido revisada y aprobada por el superadministrador.
              </p>
              <p style="font-size: 14px; color: #334155; line-height: 1.5;">
                Ya puedes iniciar sesi\xF3n y acceder a la plataforma con tu correo y contrase\xF1a.
              </p>
            </div>
          </div>
        `
      });
      return { sent: true };
    } catch (err) {
      console.warn("Error enviando email de aprobaci\xF3n:", err.message);
      return { sent: false, error: err.message };
    }
  }
  return { sent: false, reason: "smtp_not_configured" };
}
app.post("/api/notify-new-user", async (req, res) => {
  try {
    const { email, uid } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email requerido" });
    }
    const result = await sendSuperadminNewUserNotification(email, uid);
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error("Error in /api/notify-new-user:", err);
    return res.status(500).json({ error: err.message || "Error interno" });
  }
});
app.post("/api/notify-user-approved", async (req, res) => {
  try {
    const { userEmail } = req.body;
    if (!userEmail) {
      return res.status(400).json({ error: "Email requerido" });
    }
    const result = await sendUserApprovalNotification(userEmail);
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error("Error in /api/notify-user-approved:", err);
    return res.status(500).json({ error: err.message || "Error interno" });
  }
});
app.get("/api/smtp/status", (req, res) => {
  const isConfigured = Boolean(
    serverCustomSmtpConfig?.user && serverCustomSmtpConfig?.pass || (process.env.SMTP_USER || process.env.GMAIL_USER) && (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD)
  );
  const activeUser = serverCustomSmtpConfig?.user || process.env.SMTP_USER || process.env.GMAIL_USER || "";
  res.json({
    configured: isConfigured,
    senderEmail: activeUser ? activeUser.replace(/(?<=^.).(?=.*@)/g, "*") : null
  });
});
app.post("/api/smtp/config", (req, res) => {
  const { host, port, user, pass, from } = req.body;
  if (!user || !pass) {
    serverCustomSmtpConfig = null;
    return res.json({ success: true, configured: false });
  }
  serverCustomSmtpConfig = {
    host: host || "smtp.gmail.com",
    port: Number(port || 587),
    user: String(user).trim(),
    pass: String(pass).trim(),
    from: from ? String(from).trim() : String(user).trim()
  };
  try {
    const envPath = import_path.default.join(process.cwd(), ".env");
    let envContent = import_fs.default.existsSync(envPath) ? import_fs.default.readFileSync(envPath, "utf-8") : "";
    const updateOrAppend = (key, val) => {
      if (envContent.includes(`${key}=`)) {
        envContent = envContent.replace(new RegExp(`${key}=.*`), `${key}="${val}"`);
      } else {
        envContent += `
${key}="${val}"
`;
      }
    };
    updateOrAppend("SMTP_HOST", serverCustomSmtpConfig.host);
    updateOrAppend("SMTP_PORT", String(serverCustomSmtpConfig.port));
    updateOrAppend("SMTP_USER", serverCustomSmtpConfig.user);
    updateOrAppend("SMTP_PASS", serverCustomSmtpConfig.pass);
    if (serverCustomSmtpConfig.from) {
      updateOrAppend("SMTP_FROM", serverCustomSmtpConfig.from);
    }
    import_fs.default.writeFileSync(envPath, envContent, "utf-8");
  } catch (e) {
    console.warn("Could not persist SMTP config to .env:", e);
  }
  return res.json({ success: true, configured: true });
});
app.get("/api/ai/status", (req, res) => {
  const envKey = (process.env.GEMINI_API_KEY || "").trim();
  const hasEnvKey = Boolean(envKey && envKey !== "MY_GEMINI_API_KEY");
  const hasCustomKey = Boolean(serverCustomApiKey);
  res.json({
    configured: hasEnvKey || hasCustomKey,
    source: hasCustomKey ? "custom" : hasEnvKey ? "env" : "local_engine",
    model: "gemini-2.5-flash",
    fallbackAvailable: true
  });
});
app.post("/api/ai/config", (req, res) => {
  const { apiKey } = req.body;
  if (typeof apiKey === "string") {
    serverCustomApiKey = apiKey.trim();
    if (serverCustomApiKey) {
      process.env.GEMINI_API_KEY = serverCustomApiKey;
      try {
        const envPath = import_path.default.join(process.cwd(), ".env");
        let envContent = "";
        if (import_fs.default.existsSync(envPath)) {
          envContent = import_fs.default.readFileSync(envPath, "utf-8");
        }
        if (envContent.includes("GEMINI_API_KEY=")) {
          envContent = envContent.replace(/GEMINI_API_KEY=.*/, `GEMINI_API_KEY="${serverCustomApiKey}"`);
        } else {
          envContent += `
GEMINI_API_KEY="${serverCustomApiKey}"
`;
        }
        import_fs.default.writeFileSync(envPath, envContent, "utf-8");
      } catch (e) {
        console.warn("Could not persist GEMINI_API_KEY to .env:", e);
      }
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
  res.json({
    success: true,
    configured: Boolean(serverCustomApiKey)
  });
});
app.post("/api/unspsc/search", async (req, res) => {
  const { query, apiKey } = req.body;
  const headerKey = req.headers["x-gemini-api-key"];
  try {
    const ai = getGeminiClient(apiKey || headerKey);
    if (ai) {
      const systemPrompt = `Eres una base de datos inteligente e hiper-precisa del cat\xE1logo completo de c\xF3digos UNSPSC (United Nations Standard Products and Services Code).
Tu tarea es buscar en el cat\xE1logo completo de la clasificaci\xF3n est\xE1ndar de UNSPSC y devolver coincidencias exactas o de alta relevancia en espa\xF1ol para la consulta del usuario.

REGLA CLAVE PARA B\xDASQUEDAS NUM\xC9RICAS:
- Si el usuario busca por un c\xF3digo de 8 d\xEDgitos exactos (ej: "30103501") o un c\xF3digo parcial de 4 o 6 d\xEDgitos (ej: "301035", "3010"), DEBES decodificar y devolver ese c\xF3digo con su descripci\xF3n est\xE1ndar oficial o una descripci\xF3n l\xF3gica extremadamente precisa en espa\xF1ol dentro de esa familia.
- NUNCA devuelvas una lista vac\xEDa para b\xFAsquedas num\xE9ricas de 4-8 d\xEDgitos que pertenezcan a segmentos v\xE1lidos.
- Estructura de segmentos y familias clave:
  * Segmento 30: Materiales Estructurales, Componentes y Construcci\xF3n. La familia "3010" son "Materiales estructurales" (por ejemplo: "30103501" es perfil de acero estructural, vigas de acero estructural, vigas H, canales o perfiles de acero).
  * Segmento 31: Componentes y suministros de manufactura. La familia "3116" es "Ferreter\xEDa y elementos de fijaci\xF3n" (por ejemplo: tornillos, tuercas, pernos).
  * Segmento 39: Equipos y suministros el\xE9ctricos (familia 3912 es disyuntores, cables, conectores).
  * Segmento 43: Tecnolog\xEDa de la informaci\xF3n, computadores y software (familia 4321 es computadoras/servidores, familia 4323 es software corporativo).
  * Segmentos 70-95: Servicios profesionales, mantenimiento, log\xEDstica, limpieza, etc. (familia 7210 mantenimiento, familia 7611 limpieza, familia 7810 transporte, familia 8010 consultor\xEDa).

B\xDASQUEDAS POR TEXTO:
- Si el usuario busca por palabras clave en espa\xF1ol (ej: "tornillo", "viga", "perfil acero", "software", "limpieza"), devuelve los c\xF3digos de 8 d\xEDgitos m\xE1s relevantes del est\xE1ndar oficial UNSPSC (hasta 15 coincidencias).

Debes responder estrictamente con un objeto JSON que coincida exactamente con la siguiente estructura:
{
  "codes": [
    {
      "code": "8-digit string",
      "name": "Nombre o descripci\xF3n descriptiva oficial en espa\xF1ol (ej: 'Vigas de acero estructural' o 'Tornillos y pernos')",
      "segment": "Segmento o categor\xEDa general (ej: 'Materiales Estructurales y Construcci\xF3n', 'Ferreter\xEDa y Manufactura', 'Servicios Profesionales')"
    }
  ]
}

No incluyas texto de introducci\xF3n ni bloques de Markdown, solo el JSON puro.`;
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Buscar c\xF3digos UNSPSC para la consulta: "${query || ""}"`,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          temperature: 0.1
        }
      });
      const text = response.text || "{}";
      let data = { codes: [] };
      try {
        data = JSON.parse(text.trim());
      } catch (e) {
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          data = JSON.parse(match[0]);
        }
      }
      if (data && data.codes && data.codes.length > 0) {
        return res.json(data);
      }
    }
    const fallbackData = getLocalFallbackSearch(query);
    return res.json(fallbackData);
  } catch (error) {
    console.warn("Gemini UNSPSC Search failed, using robust local search database fallback:", error);
    const fallbackData = getLocalFallbackSearch(query);
    return res.json(fallbackData);
  }
});
app.post("/api/ai-insights", async (req, res) => {
  try {
    const { entityType, name, details, history, apiKey: bodyApiKey } = req.body;
    const headerKey = req.headers["x-gemini-api-key"];
    const customKey = bodyApiKey || headerKey;
    if (!name) {
      return res.status(400).json({ error: "Nombre es obligatorio para el an\xE1lisis" });
    }
    const ai = getGeminiClient(customKey);
    if (ai) {
      try {
        const systemPrompt = `Eres un asistente de Inteligencia Artificial experto en SRM (Supplier Relationship Management) y gesti\xF3n de compras profesionales.
Analiza la informaci\xF3n proporcionada sobre el proveedor/contacto y genera un informe ejecutivo conciso pero de alto valor.

El informe debe incluir:
1. **Resumen de Perfil**: Una breve descripci\xF3n del estado y relevancia del proveedor/contacto.
2. **An\xE1lisis de Relaci\xF3n**: An\xE1lisis del historial de interacciones pasadas, identificando cuellos de botella, \xE9xitos o periodos de inactividad.
3. **Recomendaciones de Acci\xF3n**: 2-3 sugerencias concretas sobre qu\xE9 acciones tomar a continuaci\xF3n (p. ej., proponer reuni\xF3n, renovar contrato, negociar tarifas, felicitar cumplea\xF1os, etc.).
4. **Plantilla de Correo/Contacto**: Un borrador de correo personalizado y profesional listo para enviar a este proveedor/contacto seg\xFAn su estado actual.

Mant\xE9n un tono profesional, claro y elegante en espa\xF1ol. Usa formato Markdown con negritas y listas.`;
        const userPrompt = `
Tipo de Entidad: ${entityType === "empresa" ? "Empresa / Proveedor" : "Contacto Individual"}
Nombre: ${name}
Detalles t\xE9cnicos: ${JSON.stringify(details || {})}
Historial de Interacciones: ${JSON.stringify(history || [])}

Por favor, genera el an\xE1lisis y recomendaciones detalladas.
`;
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            temperature: 0.7
          }
        });
        if (response.text) {
          return res.json({
            insights: response.text,
            source: "gemini",
            model: "gemini-2.5-flash"
          });
        }
      } catch (geminiError) {
        console.warn("Gemini API call failed, falling back to SRM analytical engine:", geminiError?.message || geminiError);
      }
    }
    const fallbackInsights = generateLocalSRMInsights(entityType, name, details, history);
    return res.json({
      insights: fallbackInsights,
      source: "local_engine",
      isFallback: true,
      notice: !ai ? "Informe generado con el motor anal\xEDtico SRM integrado. Para an\xE1lisis con Gemini 2.5 Flash en tiempo real, puedes configurar tu clave API de Google AI Studio." : "Gemini temporalmente no disponible; informe generado con el motor anal\xEDtico SRM integrado."
    });
  } catch (error) {
    console.error("AI Insights Error:", error);
    const emergencyInsights = generateLocalSRMInsights(req.body?.entityType || "empresa", req.body?.name || "Entidad", req.body?.details, req.body?.history);
    return res.json({
      insights: emergencyInsights,
      source: "local_engine",
      isFallback: true
    });
  }
});
function extractEntityLocalFallback(entityType, rawText) {
  const text = (rawText || "").trim();
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const urlMatch = text.match(/(?:https?:\/\/|www\.)[^\s,;<>()]+/i);
  const linkedinMatch = text.match(/https?:\/\/(?:[a-z]+\.)?linkedin\.com\/[^\s,;<>()]+/i);
  const phoneMatch = text.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/);
  const cpMatch = text.match(/\b(\d{5})\b/);
  const nitMatch = text.match(/\b([A-HJNP-SUVW]\d{7}[0-9A-J]|\d{8}[A-Z]|[A-Z]{2}\d{8,11})\b/i);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 1);
  const firstLine = lines[0] || "";
  const cleanWeb = urlMatch ? urlMatch[0].startsWith("http") ? urlMatch[0] : `https://${urlMatch[0]}` : "";
  if (entityType === "contacto") {
    return {
      nombre: firstLine.length <= 60 && !firstLine.includes("@") ? firstLine : "",
      cargo: lines[1] && lines[1].length <= 60 && !lines[1].includes("@") ? lines[1] : "",
      telefono: phoneMatch ? phoneMatch[0].trim() : "",
      email: emailMatch ? emailMatch[0].trim() : "",
      linkedin: linkedinMatch ? linkedinMatch[0].trim() : "",
      empresaNombre: "",
      notas: "",
      suggestedTags: []
    };
  }
  return {
    nombre: firstLine.length <= 80 && !firstLine.includes("@") ? firstLine : "",
    nit: nitMatch ? nitMatch[0].toUpperCase() : "",
    tipo: "",
    formaJuridica: "",
    direccion: "",
    cp: cpMatch ? cpMatch[1] : "",
    ciudad: "",
    provincia: "",
    pais: cpMatch ? "Espa\xF1a" : "",
    telefono: phoneMatch ? phoneMatch[0].trim() : "",
    email: emailMatch ? emailMatch[0].trim() : "",
    web: cleanWeb && !cleanWeb.includes("linkedin.com") ? cleanWeb : "",
    cnae: "",
    iban: "",
    plazoPago: "",
    suggestedTags: []
  };
}
app.post("/api/ai/extract-entity", async (req, res) => {
  const { entityType = "empresa", rawText = "", imageBase64 = "", existingTags = [], apiKey: bodyApiKey } = req.body || {};
  const headerKey = req.headers["x-gemini-api-key"];
  const normalizedType = entityType === "contacto" ? "contacto" : "empresa";
  if (!String(rawText).trim() && !String(imageBase64).trim()) {
    return res.status(400).json({ error: "Proporciona texto o una imagen para extraer datos." });
  }
  try {
    const ai = getGeminiClient(bodyApiKey || headerKey);
    if (ai) {
      const tagsContext = Array.isArray(existingTags) && existingTags.length > 0 ? `Etiquetas ya existentes en el SRM (prioriza reutilizar estas si aplican): ${existingTags.slice(0, 60).join(", ")}.` : "No hay etiquetas previas.";
      const schemaPrompt = normalizedType === "empresa" ? `Devuelve estrictamente un objeto JSON con esta estructura exacta (usa "" si un dato no aparece, nunca inventes datos):
{
  "nombre": "Nombre comercial o raz\xF3n social de la empresa",
  "nit": "NIF, CIF, VAT o identificaci\xF3n fiscal",
  "tipo": "Uno de: fabricante, distribuidor, servicios, otros, o '' si no est\xE1 claro",
  "formaJuridica": "Ej: Sociedad Limitada (S.L.), S.A., Aut\xF3nomo, o ''",
  "direccion": "Calle, n\xFAmero, pol\xEDgono o nave",
  "cp": "C\xF3digo postal",
  "ciudad": "Localidad / ciudad",
  "provincia": "Provincia / estado",
  "pais": "Pa\xEDs (ej: Espa\xF1a)",
  "telefono": "Tel\xE9fono principal",
  "email": "Correo electr\xF3nico principal",
  "web": "URL de la web (con https://)",
  "cnae": "C\xF3digo/descripci\xF3n CNAE si aparece",
  "iban": "IBAN si aparece",
  "plazoPago": "Condiciones/plazo de pago si aparece",
  "suggestedTags": ["hasta 4 etiquetas cortas relevantes"]
}` : `Devuelve estrictamente un objeto JSON con esta estructura exacta (usa "" si un dato no aparece, nunca inventes datos):
{
  "nombre": "Nombre y apellidos del contacto",
  "cargo": "Puesto o cargo profesional",
  "telefono": "Tel\xE9fono directo o m\xF3vil",
  "email": "Correo electr\xF3nico",
  "linkedin": "URL de perfil de LinkedIn si aparece",
  "empresaNombre": "Nombre de la empresa donde trabaja si aparece",
  "notas": "Breve resumen \xFAtil de datos adicionales relevantes que no encajen en otros campos (o '')",
  "suggestedTags": ["hasta 4 etiquetas cortas relevantes"]
}`;
      const systemInstruction = `Eres un extractor de datos de precisi\xF3n para un sistema SRM (Supplier Relationship Management).
Tu tarea es extraer informaci\xF3n estructurada de textos libres (firmas de email, avisos legales, perfiles, presupuestos) o im\xE1genes (tarjetas de visita, capturas).
REGLAS ESTRICTAS:
1. NUNCA inventes ni supongas datos que no est\xE9n presentes en la entrada. Si no aparece un campo, devuelve "".
2. ${tagsContext}
3. ${schemaPrompt}
4. Responde \xFAnicamente con el JSON puro, sin bloques Markdown ni texto adicional.`;
      const parts = [];
      if (String(rawText).trim()) {
        parts.push({ text: `Texto a analizar:
${String(rawText).trim()}` });
      } else {
        parts.push({ text: "Extrae los datos de la entidad desde la imagen adjunta." });
      }
      let useMultimodalModel = false;
      if (String(imageBase64).trim()) {
        const match = String(imageBase64).match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          parts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2]
            }
          });
          useMultimodalModel = true;
        }
      }
      const modelsToTry = useMultimodalModel ? ["gemini-2.5-flash", "gemini-2.0-flash"] : ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"];
      for (const modelName of modelsToTry) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: [{ role: "user", parts }],
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              temperature: 0.1
            }
          });
          const text = response.text || "{}";
          let parsed = null;
          try {
            parsed = JSON.parse(text.trim());
          } catch {
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              parsed = JSON.parse(jsonMatch[0]);
            }
          }
          if (parsed && typeof parsed === "object") {
            return res.json({
              data: parsed,
              source: "gemini",
              model: modelName
            });
          }
        } catch (geminiError) {
          console.warn(`Gemini extract-entity (${modelName}) failed:`, geminiError?.message || geminiError);
        }
      }
    }
    const fallbackData = extractEntityLocalFallback(normalizedType, String(rawText));
    return res.json({
      data: fallbackData,
      source: "local_engine",
      isFallback: true,
      notice: !ai ? "Datos b\xE1sicos extra\xEDdos con el motor local. Configura tu clave API de Gemini para extracci\xF3n completa (incluyendo im\xE1genes y direcciones)." : "Gemini temporalmente no disponible; se extrajeron datos b\xE1sicos con el motor local."
    });
  } catch (error) {
    console.error("Extract entity error:", error);
    const fallbackData = extractEntityLocalFallback(normalizedType, String(rawText));
    return res.json({
      data: fallbackData,
      source: "local_engine",
      isFallback: true
    });
  }
});
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Catálogo Maestro Oficial UNSPSC (United Nations Standard Products and Services Code) en Español
 * Versión exhaustiva que cubre los 55 Segmentos Oficiales (Nivel 1: XX000000) y las Familias/Clases principales
 * (Niveles 2, 3 y 4: XXXX0000, XXXXXX00, XXXXXXXX) para clasificación integral de proveedores, bienes y servicios.
 */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
//# sourceMappingURL=server.cjs.map
