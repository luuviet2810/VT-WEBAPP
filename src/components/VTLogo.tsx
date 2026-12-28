import React from 'react'
import logoSrc from '../assets/logo-vtauto.png'
import adminLogoSrc from '../assets/logo-vtauto-admin.png'

export type VTLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'sidebar' | 'custom'
export type VTLogoVariant = 'light' | 'dark' | 'auto'
export type VTLogoAlign = 'left' | 'center' | 'right'

export interface VTLogoProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'size'> {
  size?: VTLogoSize
  variant?: VTLogoVariant
  align?: VTLogoAlign
  priority?: boolean
  brand?: 'dxehan' | 'vtauto'
}

const SIZE_CLASSES: Record<Exclude<VTLogoSize, 'custom'>, string> = {
  xs: 'h-6 sm:h-7 w-auto',
  sm: 'h-7 sm:h-8 w-auto',
  md: 'h-9 sm:h-10 w-auto',
  lg: 'h-11 sm:h-14 w-auto',
  xl: 'h-14 sm:h-16 w-auto',
  sidebar: 'h-auto w-full',
}

const VARIANT_CLASSES: Record<VTLogoVariant, string> = {
  light: '',
  dark: 'drop-shadow-[0_1px_3px_rgba(255,255,255,0.7)]',
  auto: 'dark:drop-shadow-[0_1px_3px_rgba(255,255,255,0.7)]',
}

const ALIGN_CLASSES: Record<VTLogoAlign, string> = {
  left: 'object-left mr-auto',
  center: 'object-center mx-auto',
  right: 'object-right ml-auto',
}

/**
 * VTLogo — Component hiển thị logo DXEHAN hoặc VT AUTO (app quản lý)
 * - Giữ nguyên tỷ lệ chuẩn của từng logo, không bị méo (object-contain)
 * - Nền trong suốt tự nhiên, không khung viền thừa
 * - Hỗ trợ các kích thước chuẩn và xử lý hiển thị trên nền tối qua variant="dark"
 */
export const VTLogo: React.FC<VTLogoProps> = ({
  size = 'md',
  variant = 'auto',
  align = 'center',
  priority = false,
  className = '',
  brand = 'dxehan',
  alt = brand === 'vtauto' ? 'VT AUTO' : 'DXEHAN',
  draggable = false,
  ...rest
}) => {
  const sizeClass = size === 'custom' ? '' : SIZE_CLASSES[size]
  const variantClass = VARIANT_CLASSES[variant] || ''
  const alignClass = ALIGN_CLASSES[align] || ''

  return (
    <img
      src={brand === 'vtauto' ? adminLogoSrc : logoSrc}
      alt={alt}
      draggable={draggable}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={`select-none object-contain max-w-full ${sizeClass} ${variantClass} ${alignClass} ${className}`.trim()}
      {...rest}
    />
  )
}

export default VTLogo
