import type { ElementCategory, ElementId } from '../types/builder'

export interface ElementDefinition {
  id: ElementId
  label: string
  category: ElementCategory
  parentId: ElementId | null
  children: ElementId[]
  canHide: boolean
  canUploadImage?: boolean
  staticTextKey?: 'listingHeading' | 'footerAddressHeading' | 'footerSocialHeading' | 'requestButtonLabel'
  staticTextLabel?: string
}

export const ELEMENT_REGISTRY: Record<ElementId, ElementDefinition> = {
  page: {
    id: 'page',
    label: 'Trang (Page)',
    category: 'container',
    parentId: null,
    children: ['header', 'search-bar', 'filter-section', 'vehicle-listing', 'request-button', 'contact-button', 'footer'],
    canHide: false,
  },
  header: {
    id: 'header',
    label: 'Đầu trang (Header)',
    category: 'container',
    parentId: 'page',
    children: ['logo', 'navigation'],
    canHide: false,
  },
  logo: {
    id: 'logo',
    label: 'Logo thương hiệu',
    category: 'image',
    parentId: 'header',
    children: [],
    canHide: false,
    canUploadImage: true,
  },
  navigation: {
    id: 'navigation',
    label: 'Thanh điều hướng',
    category: 'container',
    parentId: 'header',
    children: [],
    canHide: false,
  },
  'search-bar': {
    id: 'search-bar',
    label: 'Thanh tìm kiếm',
    category: 'container',
    parentId: 'page',
    children: [],
    canHide: false,
  },
  'filter-section': {
    id: 'filter-section',
    label: 'Bộ lọc xe',
    category: 'container',
    parentId: 'page',
    children: [],
    canHide: true,
  },
  'vehicle-listing': {
    id: 'vehicle-listing',
    label: 'Danh sách xe',
    category: 'container',
    parentId: 'page',
    children: ['vehicle-card'],
    canHide: false,
    staticTextKey: 'listingHeading',
    staticTextLabel: 'Tiêu đề danh sách xe',
  },
  'vehicle-card': {
    id: 'vehicle-card',
    label: 'Thẻ xe (Template)',
    category: 'container',
    parentId: 'vehicle-listing',
    children: ['vehicle-image', 'vehicle-name', 'vehicle-specs', 'vehicle-price'],
    canHide: false,
  },
  'vehicle-image': {
    id: 'vehicle-image',
    label: 'Ảnh xe',
    category: 'image',
    parentId: 'vehicle-card',
    children: [],
    canHide: false,
  },
  'vehicle-name': {
    id: 'vehicle-name',
    label: 'Tên xe',
    category: 'text',
    parentId: 'vehicle-card',
    children: [],
    canHide: false,
  },
  'vehicle-specs': {
    id: 'vehicle-specs',
    label: 'Thông số xe',
    category: 'text',
    parentId: 'vehicle-card',
    children: [],
    canHide: true,
  },
  'vehicle-price': {
    id: 'vehicle-price',
    label: 'Giá bán',
    category: 'text',
    parentId: 'vehicle-card',
    children: [],
    canHide: false,
  },
  'request-button': {
    id: 'request-button',
    label: 'Nút Tìm xe theo yêu cầu',
    category: 'button',
    parentId: 'page',
    children: [],
    canHide: false,
    staticTextKey: 'requestButtonLabel',
    staticTextLabel: 'Nhãn nút tìm xe',
  },
  'contact-button': {
    id: 'contact-button',
    label: 'Nút Liên hệ nổi',
    category: 'button',
    parentId: 'page',
    children: [],
    canHide: true,
  },
  footer: {
    id: 'footer',
    label: 'Chân trang (Footer)',
    category: 'container',
    parentId: 'page',
    children: ['footer-contact', 'footer-addresses', 'footer-social', 'footer-copyright'],
    canHide: false,
  },
  'footer-contact': {
    id: 'footer-contact',
    label: 'Thông tin liên hệ',
    category: 'container',
    parentId: 'footer',
    children: [],
    canHide: true,
  },
  'footer-addresses': {
    id: 'footer-addresses',
    label: 'Địa chỉ văn phòng',
    category: 'container',
    parentId: 'footer',
    children: [],
    canHide: true,
    staticTextKey: 'footerAddressHeading',
    staticTextLabel: 'Tiêu đề địa chỉ',
  },
  'footer-social': {
    id: 'footer-social',
    label: 'Kênh kết nối (Social)',
    category: 'container',
    parentId: 'footer',
    children: [],
    canHide: true,
    staticTextKey: 'footerSocialHeading',
    staticTextLabel: 'Tiêu đề kết nối',
  },
  'footer-copyright': {
    id: 'footer-copyright',
    label: 'Bản quyền (Copyright)',
    category: 'text',
    parentId: 'footer',
    children: [],
    canHide: true,
  },
}

export function getElementDef(id: ElementId): ElementDefinition {
  return ELEMENT_REGISTRY[id]
}
