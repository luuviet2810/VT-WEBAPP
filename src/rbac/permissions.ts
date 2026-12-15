// ====== PERMISSIONS ======

import { UserRole } from './roles'

// Permission keys - each represents a specific action
export type Permission =
  // Vehicle permissions
  | 'vehicle:create'
  | 'vehicle:read'
  | 'vehicle:update'
  | 'vehicle:delete'
  | 'vehicle:move'
  | 'vehicle:assign'

  // Task permissions
  | 'task:create'
  | 'task:read'
  | 'task:update'
  | 'task:delete'
  | 'task:assign'

  // CheckSheet permissions
  | 'checksheet:create'
  | 'checksheet:read'
  | 'checksheet:update'

  // User/Employee permissions
  | 'user:create'
  | 'user:read'
  | 'user:update'
  | 'user:delete'
  | 'user:approve'
  | 'user:reject'
  | 'user:enable'
  | 'user:disable'
  | 'user:changeRole'

  // Position permissions
  | 'position:create'
  | 'position:read'
  | 'position:update'
  | 'position:delete'

  // Attendance permissions
  | 'attendance:read'
  | 'attendance:create'
  | 'attendance:update'

  // Settings permissions
  | 'settings:read'
  | 'settings:update'

  // Price list permissions
  | 'pricelist:read'
  | 'pricelist:update'

  // Statistics permissions
  | 'statistics:read'
  | 'statistics:export'

  // Template permissions
  | 'template:read'
  | 'template:write'

  // Vehicle detail permissions
  | 'vehicle:upload_photo'
  | 'vehicle:upload_document'
  | 'vehicle:delete_photo'
  | 'vehicle:delete_document'
  | 'vehicle:change_price'
  | 'vehicle:change_workflow'

  // Customer vehicle requests (Admin CRM)
  | 'vehicle_request:read'
  | 'vehicle_request:update'
  | 'vehicle_request:assign'

// Role-Permission mapping
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    // Full vehicle access
    'vehicle:create',
    'vehicle:read',
    'vehicle:update',
    'vehicle:delete',
    'vehicle:move',
    'vehicle:assign',

    // Full task access
    'task:create',
    'task:read',
    'task:update',
    'task:delete',
    'task:assign',

    // CheckSheet access
    'checksheet:create',
    'checksheet:read',
    'checksheet:update',

    // Full user management
    'user:create',
    'user:read',
    'user:update',
    'user:delete',
    'user:approve',
    'user:reject',
    'user:enable',
    'user:disable',
    'user:changeRole',

    // Position management
    'position:create',
    'position:read',
    'position:update',
    'position:delete',

    // Attendance
    'attendance:read',
    'attendance:create',
    'attendance:update',

    // Settings
    'settings:read',
    'settings:update',

    // Price list
    'pricelist:read',
    'pricelist:update',

    // Statistics
    'statistics:read',
    'statistics:export',

    // Templates
    'template:read',
    'template:write',

    // Vehicle detail
    'vehicle:upload_photo',
    'vehicle:upload_document',
    'vehicle:delete_photo',
    'vehicle:delete_document',
    'vehicle:change_price',
    'vehicle:change_workflow',

    // Customer vehicle requests (Admin only)
    'vehicle_request:read',
    'vehicle_request:update',
    'vehicle_request:assign',
  ],

  staff: [
    // Vehicle - create/update allowed; delete remains admin-only
    'vehicle:read',
    'vehicle:create',
    'vehicle:update',
    'vehicle:move',
    'vehicle:upload_photo',
    'vehicle:upload_document',
    'vehicle:delete_photo',
    'vehicle:delete_document',

    // Task - full access for daily work
    'task:read',
    'task:create',
    'task:update',

    // CheckSheet - full access for daily work
    'checksheet:create',
    'checksheet:read',
    'checksheet:update',

    // User - read own profile
    'user:read',

    // Position - read only
    'position:read',

    // Attendance - create own check-in/out
    'attendance:read',
    'attendance:create',

    // Templates - read only
    'template:read',
  ],

  partner: [],
}

// Check if a role has a specific permission
export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false
}

// Check if a role has any of the given permissions
export function hasAnyPermission(role: UserRole, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p))
}

// Check if a role has all of the given permissions
export function hasAllPermissions(role: UserRole, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p))
}
