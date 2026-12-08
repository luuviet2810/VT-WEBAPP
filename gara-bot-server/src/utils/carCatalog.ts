/**
 * Danh mục chuẩn cho server validation và đối chiếu kho xe VT AUTO.
 * Khớp với src/public/config/carCatalog.ts.
 */

export const SEAT_VALUES = ['4-5', '7', '9', '11-12', 'any'] as const;
export const FUEL_VALUES = ['gasoline', 'diesel', 'lpg', 'hybrid', 'electric', 'any'] as const;
export const PAYMENT_VALUES = ['cash', 'installment', 'downpayment_installment'] as const;
export const VISA_VALUES = [
  'D-4',
  'D-2',
  'D-10',
  'E-7',
  'E-9',
  'E-8',
  'E-10',
  'H-2',
  'F-1',
  'F-2',
  'F-3',
  'F-4',
  'F-5',
  'F-6',
  'G-1',
  'KR_CITIZEN',
  'other',
  'prefer_not_to_say',
] as const;

export const VEHICLE_REQUEST_STATUS_VALUES = [
  'new',
  'contacted',
  'searching',
  'suggested',
  'won',
  'cancelled',
] as const;

export type VehicleRequestStatus = (typeof VEHICLE_REQUEST_STATUS_VALUES)[number];

export const BUDGET_MIN_LIMIT_KRW = 0;
export const BUDGET_MAX_LIMIT_KRW = 100_000_000;

export interface BrandCatalogItem {
  id: string;
  label: string;
  aliases: string[];
  models: string[];
}

export const CAR_BRAND_CATALOG: BrandCatalogItem[] = [
  {
    id: 'kia',
    label: 'KIA',
    aliases: ['kia'],
    models: [
      'Morning',
      'Ray',
      'K3',
      'K5',
      'K7',
      'K8',
      'K9',
      'Sportage',
      'Sorento',
      'Carnival',
      'Seltos',
      'Niro',
      'Mohave',
    ],
  },
  {
    id: 'hyundai',
    label: 'HYUNDAI',
    aliases: ['hyundai'],
    models: [
      'Avante',
      'Sonata',
      'Grandeur',
      'Accent',
      'Tucson',
      'Santa Fe',
      'Palisade',
      'Kona',
      'Casper',
      'Starex',
      'Staria',
      'Venue',
    ],
  },
  {
    id: 'chevrolet',
    label: 'CHEVROLET',
    aliases: ['chevrolet', 'chevy', 'daewoo'],
    models: ['Spark', 'Cruze', 'Malibu', 'Trax', 'Orlando', 'Impala', 'Trailblazer'],
  },
  {
    id: 'samsung_renault',
    label: 'SAMSUNG / RENAULT',
    aliases: ['samsung', 'renault', 'samsung_renault', 'renault samsung', 'renault korea'],
    models: ['SM3', 'SM5', 'SM6', 'SM7', 'QM3', 'QM5', 'QM6', 'XM3'],
  },
  {
    id: 'ssangyong_kgm',
    label: 'SSANGYONG / KGM',
    aliases: ['kgm', 'ssangyong', 'ssangyong_kgm'],
    models: ['Tivoli', 'Korando', 'Rexton', 'Torres', 'Actyon'],
  },
  {
    id: 'genesis',
    label: 'GENESIS',
    aliases: ['genesis'],
    models: ['G70', 'G80', 'G90', 'GV70', 'GV80'],
  },
  {
    id: 'mercedes',
    label: 'MERCEDES-BENZ',
    aliases: ['mercedes', 'mercedes-benz', 'benz'],
    models: ['A-Class', 'C-Class', 'E-Class', 'S-Class', 'GLA', 'GLC', 'GLE'],
  },
  {
    id: 'bmw',
    label: 'BMW',
    aliases: ['bmw'],
    models: ['3 Series', '5 Series', '7 Series', 'X1', 'X3', 'X5'],
  },
  {
    id: 'audi',
    label: 'AUDI',
    aliases: ['audi'],
    models: ['A4', 'A6', 'A7', 'A8', 'Q3', 'Q5', 'Q7'],
  },
  {
    id: 'volkswagen',
    label: 'VOLKSWAGEN',
    aliases: ['volkswagen', 'vw'],
    models: ['Golf', 'Jetta', 'Passat', 'Tiguan'],
  },
  {
    id: 'mini',
    label: 'MINI',
    aliases: ['mini'],
    models: ['Cooper', 'Countryman', 'Clubman'],
  },
  {
    id: 'porsche',
    label: 'PORSCHE',
    aliases: ['porsche'],
    models: ['Cayenne', 'Macan', 'Panamera', 'Taycan', '911', '718'],
  },
];

export const BRAND_BY_ID: Record<string, BrandCatalogItem> = Object.fromEntries(
  CAR_BRAND_CATALOG.map((b) => [b.id, b]),
);

export const FUEL_ALIAS_MAP: Record<string, { labelVi: string; aliases: string[] }> = {
  gasoline: { labelVi: 'Xăng', aliases: ['xăng', 'xang', 'gasoline', 'petrol'] },
  diesel: { labelVi: 'Dầu', aliases: ['dầu', 'dau', 'diesel'] },
  lpg: { labelVi: 'Ga (LPG)', aliases: ['ga', 'lpg', 'ga (lpg)'] },
  hybrid: { labelVi: 'Hybrid', aliases: ['hybrid', 'hev', 'phev'] },
  electric: { labelVi: 'Điện', aliases: ['điện', 'dien', 'electric', 'ev'] },
};

export function parseModelKey(key: string): { brandId: string; modelName: string } | null {
  const idx = key.indexOf('::');
  if (idx <= 0) return null;
  return { brandId: key.slice(0, idx), modelName: key.slice(idx + 2) };
}
