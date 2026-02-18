/**
 * Field and Permission Validation Utilities
 *
 * Provides validation for table fields, API key permissions,
 * and event routine actions to prevent invalid operations.
 */

/**
 * System fields that cannot be modified by users
 */
const SYSTEM_FIELDS = new Set([
  'RecordID',
  'CreatedDate',
  'CreatedBy',
  'ModifiedDate',
  'ModifiedBy',
  'Version',
  'IsDeleted'
]);

/**
 * Valid API key permissions (whitelist)
 */
const VALID_PERMISSIONS = new Set([
  'read',
  'write',
  'delete',
  'admin'
]);

/**
 * Valid event routine action types (whitelist)
 */
const VALID_EVENT_ACTIONS = new Set([
  'webhook',
  'email',
  'sms',
  'notification',
  'automation'
]);

/**
 * Validate table fields - blocks system fields only
 * Note: Does not validate against schema since that requires API client context
 *
 * @param table - Table name
 * @param fields - Object with field names as keys
 * @param operation - Operation type ('create' or 'update')
 * @returns Validation result with error messages
 */
export function validateTableFields(
  table: string,
  fields: Record<string, any>,
  operation: 'create' | 'update'
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const fieldNames = Object.keys(fields);

  if (fieldNames.length === 0) {
    errors.push('No fields provided');
    return { valid: false, errors };
  }

  // Validate each field - only check for system fields
  for (const fieldName of fieldNames) {
    // Check if field is a system field
    if (SYSTEM_FIELDS.has(fieldName)) {
      errors.push(`Cannot modify system field: ${fieldName}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate API key permissions
 *
 * @param permissions - Array of permission strings
 * @returns Validation result with error messages
 */
export function validateAPIKeyPermissions(
  permissions: string[]
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!permissions || permissions.length === 0) {
    errors.push('No permissions provided');
    return { valid: false, errors };
  }

  for (const permission of permissions) {
    if (!VALID_PERMISSIONS.has(permission)) {
      errors.push(
        `Invalid permission: ${permission}. Valid permissions: ${Array.from(VALID_PERMISSIONS).join(', ')}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate event routine actions
 *
 * @param actions - Array of action objects
 * @returns Validation result with error messages
 */
export function validateEventRoutineActions(
  actions: Array<Record<string, any>>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!actions || actions.length === 0) {
    errors.push('No actions provided');
    return { valid: false, errors };
  }

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];

    if (!action.type) {
      errors.push(`Action at index ${i} missing type field`);
      continue;
    }

    if (!VALID_EVENT_ACTIONS.has(action.type)) {
      errors.push(
        `Invalid action type at index ${i}: ${action.type}. Valid types: ${Array.from(VALID_EVENT_ACTIONS).join(', ')}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Check if a field is a system field
 */
export function isSystemField(fieldName: string): boolean {
  return SYSTEM_FIELDS.has(fieldName);
}

/**
 * Get list of valid permissions
 */
export function getValidPermissions(): string[] {
  return Array.from(VALID_PERMISSIONS);
}

/**
 * Get list of valid event action types
 */
export function getValidEventActions(): string[] {
  return Array.from(VALID_EVENT_ACTIONS);
}
