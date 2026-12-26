/**
 * DATOS INICIALES DEL MÓDULO DE CONTROL OPERATIVO — EL FLACO TUX
 * ---------------------------------------------------------------
 * - 23 insumos (inventario base + insumos adicionales del menú real)
 * - 15 productos del menú exacto (sin combos; se agregan luego desde el editor)
 * - 15 recetas automáticas vinculadas a los IDs de insumos
 * - Sabores de Boneless, gastos rápidos y extras de burger
 */

export const INITIAL_INSUMOS = [
  // --- PROTEÍNAS ---
  { id: 'carne-res', nombre: 'Carne de res', categoria: 'Proteínas', unidad: 'pza', stock_actual: 10, stock_minimo: 15 },
  { id: 'salchicha-hotdog', nombre: 'Salchicha hot dog', categoria: 'Proteínas', unidad: 'pza', stock_actual: 10, stock_minimo: 15 },
  { id: 'boneless', nombre: 'Boneless', categoria: 'Proteínas', unidad: 'pza', stock_actual: 0, stock_minimo: 30 },
  { id: 'tocino', nombre: 'Tocino', categoria: 'Proteínas', unidad: 'pza', stock_actual: 0, stock_minimo: 15 },

  // --- PANES Y ACOMPAÑAMIENTOS ---
  { id: 'pan-hamburguesa', nombre: 'Pan de hamburguesa', categoria: 'Panes y acompañamientos', unidad: 'pza', stock_actual: 0, stock_minimo: 15 },
  { id: 'pan-hotdog', nombre: 'Pan de hot dog', categoria: 'Panes y acompañamientos', unidad: 'pza', stock_actual: 16, stock_minimo: 15 },
  { id: 'papas-francesa', nombre: 'Papas a la francesa', categoria: 'Panes y acompañamientos', unidad: 'g', stock_actual: 0, stock_minimo: 1500 },
  { id: 'dedos-queso', nombre: 'Dedos de queso', categoria: 'Panes y acompañamientos', unidad: 'pza', stock_actual: 0, stock_minimo: 20 },
  { id: 'aros-cebolla', nombre: 'Aros de cebolla', categoria: 'Panes y acompañamientos', unidad: 'pza', stock_actual: 0, stock_minimo: 24 },
  { id: 'pina', nombre: 'Piña', categoria: 'Panes y acompañamientos', unidad: 'pza', stock_actual: 0, stock_minimo: 10 },

  // --- QUESOS Y SALSAS ---
  { id: 'queso-amarillo', nombre: 'Queso amarillo', categoria: 'Quesos y salsas', unidad: 'pza', stock_actual: 6, stock_minimo: 15 },
  { id: 'queso-asadero', nombre: 'Queso asadero/fundir', categoria: 'Quesos y salsas', unidad: 'g', stock_actual: 600, stock_minimo: 500 },
  { id: 'salsa-bbq', nombre: 'Salsa BBQ', categoria: 'Quesos y salsas', unidad: 'ml', stock_actual: 0, stock_minimo: 500 },
  { id: 'salsa-buffalo', nombre: 'Salsa Buffalo', categoria: 'Quesos y salsas', unidad: 'ml', stock_actual: 0, stock_minimo: 500 },
  { id: 'aderezo-ranch', nombre: 'Aderezo Ranch', categoria: 'Quesos y salsas', unidad: 'ml', stock_actual: 0, stock_minimo: 500 },
  { id: 'salsa-mango-habanero', nombre: 'Salsa Mango Habanero', categoria: 'Quesos y salsas', unidad: 'ml', stock_actual: 0, stock_minimo: 500 },
  { id: 'salsa-parmesano', nombre: 'Salsa Parmesano / Habanero Parmesano', categoria: 'Quesos y salsas', unidad: 'ml', stock_actual: 0, stock_minimo: 500 },
  { id: 'tajin', nombre: 'Tajín', categoria: 'Quesos y salsas', unidad: 'g', stock_actual: 0, stock_minimo: 200 },

  // --- DESECHABLES ---
  { id: 'caja-hamburguesa', nombre: 'Caja hamburguesa', categoria: 'Desechables', unidad: 'pza', stock_actual: 0, stock_minimo: 20 },
  { id: 'charola-hotdog', nombre: 'Charola hot dog', categoria: 'Desechables', unidad: 'pza', stock_actual: 0, stock_minimo: 20 },
  { id: 'caja-boneless', nombre: 'Caja boneless', categoria: 'Desechables', unidad: 'pza', stock_actual: 0, stock_minimo: 20 },
  { id: 'vaso-salsa', nombre: 'Vaso para salsa', categoria: 'Desechables', unidad: 'pza', stock_actual: 0, stock_minimo: 30 },
  { id: 'bolsas', nombre: 'Bolsas', categoria: 'Desechables', unidad: 'pza', stock_actual: 0, stock_minimo: 30 }
];

export const INSUMO_CATEGORIES = [
  'Proteínas',
  'Panes y acompañamientos',
  'Quesos y salsas',
  'Desechables'
];

export const POS_CATEGORIES = [
  { id: 'burgers', label: 'Burguers' },
  { id: 'boneless', label: 'Boneless' },
  { id: 'hotdogs', label: 'Jochos' },
  { id: 'sides', label: 'Botanas' },
  { id: 'combos', label: 'Combos' }
];

export const BONELESS_FLAVORS = [
  'BBQ',
  'Mango Habanero',
  'Parmesano',
  'Tajín',
  'Habanero Parmesano',
  'Habanero BBQ'
];

export const EXTRA_CARNE_PRICE = 35;
export const EXTRA_CARNE_INSUMO_ID = 'carne-res';
export const DEFAULT_SALARY_AMOUNT = 300;

export const QUICK_EXPENSES = [
  { id: 'verdura', label: 'Verdura', featured: true },
  { id: 'gas', label: 'Gas' },
  { id: 'aceite', label: 'Aceite' },
  { id: 'hielo', label: 'Hielo' },
  { id: 'desechables', label: 'Desechables' }
];

/**
 * Catálogo inicial exacto de El Flaco Tux (SIN combos).
 * Compatible con productoTuxValido() en firestore.rules.
 */
export const INITIAL_CATALOG = [
  // --- BURGUERS (incluyen 150g papas) ---
  {
    id: 'smash-clasica',
    nombre: 'Burger Clásica',
    descripcion: '1 carne de res casera, doble queso amarillo. Incluye 150g de papas.',
    categoria: 'burgers',
    precioCentavos: 10000,
    baseCarnes: 1
  },
  {
    id: 'smash-tocino',
    nombre: 'Burger Tocino',
    descripcion: '1 carne de res casera, queso amarillo, tocino y salsa BBQ. Incluye 150g de papas.',
    categoria: 'burgers',
    precioCentavos: 12000,
    baseCarnes: 1
  },
  {
    id: 'smash-hawaiana',
    nombre: 'Burger Hawaiana',
    descripcion: '1 carne de res casera, queso amarillo, tocino y piña. Incluye 150g de papas.',
    categoria: 'burgers',
    precioCentavos: 12500,
    baseCarnes: 1
  },
  {
    id: 'smash-doble',
    nombre: 'Burger Doble',
    descripcion: '2 carnes de res casera, doble queso amarillo y tocino. Incluye 150g de papas.',
    categoria: 'burgers',
    precioCentavos: 14000,
    baseCarnes: 2
  },
  {
    id: 'smash-especial',
    nombre: 'Burger Especial',
    descripcion: '1 carne de res casera, doble queso amarillo, tocino y piña. Incluye 150g de papas.',
    categoria: 'burgers',
    precioCentavos: 15000,
    baseCarnes: 1
  },

  // --- BONELESS.EXE ---
  {
    id: 'boneless-5',
    nombre: 'Boneless 5 pz',
    descripcion: '5 piezas de boneless crujientes. Elige hasta 2 sabores.',
    categoria: 'boneless',
    precioCentavos: 8000
  },
  {
    id: 'boneless-12',
    nombre: 'Boneless 12 pz',
    descripcion: '12 piezas de boneless crujientes. Elige hasta 2 sabores.',
    categoria: 'boneless',
    precioCentavos: 15000
  },
  {
    id: 'boneless-25',
    nombre: 'Boneless 25 pz',
    descripcion: '25 piezas de boneless crujientes. Elige hasta 2 sabores.',
    categoria: 'boneless',
    precioCentavos: 28000
  },

  // --- JOCHOS JUMBOS (incluyen 150g papas) ---
  {
    id: 'hotdog-sencillo',
    nombre: 'Jocho Sencillo',
    descripcion: 'Pan hot dog, salchicha jumbo. Incluye 150g de papas.',
    categoria: 'hotdogs',
    precioCentavos: 5000
  },
  {
    id: 'hotdog-queso',
    nombre: 'Jocho con Queso',
    descripcion: 'Pan hot dog, salchicha jumbo y 40g queso asadero/fundir. Incluye 150g de papas.',
    categoria: 'hotdogs',
    precioCentavos: 5500
  },
  {
    id: 'hotdog-tocino',
    nombre: 'Jocho de Tocino',
    descripcion: 'Pan hot dog, salchicha jumbo, 40g queso asadero/fundir y tocino. Incluye 150g de papas.',
    categoria: 'hotdogs',
    precioCentavos: 7000
  },
  {
    id: 'hotdog-hawaiano',
    nombre: 'Jocho Hawaiano',
    descripcion: 'Pan hot dog, salchicha jumbo, 40g queso asadero/fundir, tocino y piña. Incluye 150g de papas.',
    categoria: 'hotdogs',
    precioCentavos: 7500
  },
  {
    id: 'hotdog-combinado',
    nombre: 'Jocho Combinado',
    descripcion: 'Pan hot dog, salchicha jumbo, 40g queso asadero/fundir, tocino y piña. Incluye 150g de papas.',
    categoria: 'hotdogs',
    precioCentavos: 9000
  },

  // --- BOTANAS ---
  {
    id: 'dedos-queso',
    nombre: 'Dedos de Queso 5 pz',
    descripcion: '5 dedos de queso empanizados con vaso de salsa.',
    categoria: 'sides',
    precioCentavos: 8000
  },
  {
    id: 'aros-cebolla',
    nombre: 'Aros de Cebolla 6 pz',
    descripcion: '6 aros de cebolla empanizados con vaso de salsa.',
    categoria: 'sides',
    precioCentavos: 8000
  }
];

/**
 * Recetas automáticas exactas (descuento de inventario por unidad vendida).
 * Llave: ID del producto en `productos_tux`.
 * Valor: arreglo de { insumoId, cantidad }.
 */
const BURGER_BASE = [
  { insumoId: 'pan-hamburguesa', cantidad: 1 },
  { insumoId: 'papas-francesa', cantidad: 150 },
  { insumoId: 'caja-hamburguesa', cantidad: 1 }
];

const BONELESS_BASE = [
  { insumoId: 'caja-boneless', cantidad: 1 },
  { insumoId: 'vaso-salsa', cantidad: 1 }
];

const JOCHO_BASE = [
  { insumoId: 'pan-hotdog', cantidad: 1 },
  { insumoId: 'salchicha-hotdog', cantidad: 1 },
  { insumoId: 'papas-francesa', cantidad: 150 },
  { insumoId: 'charola-hotdog', cantidad: 1 }
];

export const INITIAL_RECETAS = {
  // BURGUERS
  'smash-clasica': [
    ...BURGER_BASE,
    { insumoId: 'carne-res', cantidad: 1 },
    { insumoId: 'queso-amarillo', cantidad: 2 }
  ],
  'smash-tocino': [
    ...BURGER_BASE,
    { insumoId: 'carne-res', cantidad: 1 },
    { insumoId: 'queso-amarillo', cantidad: 1 },
    { insumoId: 'tocino', cantidad: 1 },
    { insumoId: 'salsa-bbq', cantidad: 30 }
  ],
  'smash-hawaiana': [
    ...BURGER_BASE,
    { insumoId: 'carne-res', cantidad: 1 },
    { insumoId: 'queso-amarillo', cantidad: 1 },
    { insumoId: 'tocino', cantidad: 1 },
    { insumoId: 'pina', cantidad: 1 }
  ],
  'smash-doble': [
    ...BURGER_BASE,
    { insumoId: 'carne-res', cantidad: 2 },
    { insumoId: 'queso-amarillo', cantidad: 2 },
    { insumoId: 'tocino', cantidad: 1 }
  ],
  'smash-especial': [
    ...BURGER_BASE,
    { insumoId: 'carne-res', cantidad: 1 },
    { insumoId: 'queso-amarillo', cantidad: 2 },
    { insumoId: 'tocino', cantidad: 1 },
    { insumoId: 'pina', cantidad: 1 }
  ],

  // BONELESS.EXE
  'boneless-5': [
    ...BONELESS_BASE,
    { insumoId: 'boneless', cantidad: 5 }
  ],
  'boneless-12': [
    ...BONELESS_BASE,
    { insumoId: 'boneless', cantidad: 12 }
  ],
  'boneless-25': [
    ...BONELESS_BASE,
    { insumoId: 'boneless', cantidad: 25 }
  ],

  // JOCHOS JUMBOS
  'hotdog-sencillo': [...JOCHO_BASE],
  'hotdog-queso': [
    ...JOCHO_BASE,
    { insumoId: 'queso-asadero', cantidad: 40 }
  ],
  'hotdog-tocino': [
    ...JOCHO_BASE,
    { insumoId: 'queso-asadero', cantidad: 40 },
    { insumoId: 'tocino', cantidad: 1 }
  ],
  'hotdog-hawaiano': [
    ...JOCHO_BASE,
    { insumoId: 'queso-asadero', cantidad: 40 },
    { insumoId: 'tocino', cantidad: 1 },
    { insumoId: 'pina', cantidad: 1 }
  ],
  'hotdog-combinado': [
    ...JOCHO_BASE,
    { insumoId: 'queso-asadero', cantidad: 40 },
    { insumoId: 'tocino', cantidad: 1 },
    { insumoId: 'pina', cantidad: 1 }
  ],

  // BOTANAS
  'dedos-queso': [
    { insumoId: 'dedos-queso', cantidad: 5 },
    { insumoId: 'vaso-salsa', cantidad: 1 }
  ],
  'aros-cebolla': [
    { insumoId: 'aros-cebolla', cantidad: 6 },
    { insumoId: 'vaso-salsa', cantidad: 1 }
  ]
};
