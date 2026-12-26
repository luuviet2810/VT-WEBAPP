/** VT AUTO primary customer domain aliases; partner sites remain independently resolved. */
export const PRIMARY_CUSTOMER_URL = 'https://dxehan.click'
const PRIMARY_CUSTOMER_ORIGINS = new Set([
  PRIMARY_CUSTOMER_URL,
  'https://www.dxehan.click',
  'https://vtautocustomer.vercel.app',
])
export function isPrimaryCustomerOrigin(origin: string): boolean {
  return PRIMARY_CUSTOMER_ORIGINS.has(origin)
}
