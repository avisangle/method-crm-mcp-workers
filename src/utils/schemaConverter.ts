/**
 * Schema Converter
 * Automatically converts Zod schemas to MCP inputSchema format
 * Extracts validation constraints, descriptions, defaults, and enums
 */

import { z } from 'zod';

/**
 * Convert Zod schema to MCP inputSchema format
 * Single source of truth - auto-extract validation constraints from Zod
 */
export function zodToMcpSchema(zodSchema: z.ZodTypeAny): any {
  // Handle ZodObject (most common case)
  if (zodSchema instanceof z.ZodObject) {
    const shape = zodSchema.shape;
    const properties: Record<string, any> = {};
    const required: string[] = [];

    for (const [key, value] of Object.entries(shape)) {
      properties[key] = convertZodType(value as z.ZodTypeAny);

      // Check if field is required (not optional)
      if (!isOptional(value as z.ZodTypeAny)) {
        required.push(key);
      }
    }

    return {
      type: 'object',
      properties,
      ...(required.length > 0 && { required }),
    };
  }

  // Handle other types
  return convertZodType(zodSchema);
}

/**
 * Convert individual Zod type to MCP property schema
 */
function convertZodType(zodType: z.ZodTypeAny): any {
  const schema: any = {};

  // Unwrap optional/default/nullable and preserve description
  let innerType = zodType;
  let hasDefault = false;
  let defaultValue: any;
  let description: string | undefined;

  while (true) {
    // Capture description at any level
    if (!description && innerType.description) {
      description = innerType.description;
    }

    if (innerType instanceof z.ZodOptional || innerType instanceof z.ZodNullable) {
      innerType = innerType.unwrap();
    } else if (innerType instanceof z.ZodDefault) {
      hasDefault = true;
      defaultValue = innerType._def.defaultValue();
      innerType = innerType.removeDefault();
    } else {
      break;
    }
  }

  // Extract description from innerType if not found earlier
  if (!description && innerType.description) {
    description = innerType.description;
  }

  // Add description if found
  if (description) {
    schema.description = description;
  }

  // Handle specific types
  if (innerType instanceof z.ZodString) {
    schema.type = 'string';

    // Extract string constraints
    const checks = (innerType._def as any).checks || [];
    for (const check of checks) {
      if (check.kind === 'min') schema.minLength = check.value;
      if (check.kind === 'max') schema.maxLength = check.value;
      if (check.kind === 'regex') schema.pattern = check.regex.source;
    }
  } else if (innerType instanceof z.ZodNumber) {
    schema.type = 'number';

    // Extract number constraints
    const checks = (innerType._def as any).checks || [];
    for (const check of checks) {
      if (check.kind === 'min') {
        schema.minimum = check.value;
        if (check.inclusive === false) schema.exclusiveMinimum = true;
      }
      if (check.kind === 'max') {
        schema.maximum = check.value;
        if (check.inclusive === false) schema.exclusiveMaximum = true;
      }
      if (check.kind === 'int') schema.type = 'integer';
    }
  } else if (innerType instanceof z.ZodBoolean) {
    schema.type = 'boolean';
  } else if (innerType instanceof z.ZodEnum) {
    schema.type = 'string';
    schema.enum = innerType._def.values;
  } else if (innerType instanceof z.ZodArray) {
    schema.type = 'array';
    schema.items = convertZodType(innerType.element);

    // Extract array constraints
    const minLength = (innerType._def as any).minLength;
    const maxLength = (innerType._def as any).maxLength;
    if (minLength) schema.minItems = minLength.value;
    if (maxLength) schema.maxItems = maxLength.value;
  } else if (innerType instanceof z.ZodObject) {
    // Nested object
    return zodToMcpSchema(innerType);
  } else if (innerType instanceof z.ZodRecord) {
    schema.type = 'object';
    schema.additionalProperties = convertZodType((innerType._def as any).valueType);
  } else {
    // Fallback for unknown types
    schema.type = 'string';
  }

  // Add default if exists
  if (hasDefault) {
    schema.default = defaultValue;
  }

  return schema;
}

/**
 * Check if a Zod type is optional
 */
function isOptional(zodType: z.ZodTypeAny): boolean {
  if (zodType instanceof z.ZodOptional) {
    return true;
  }
  if (zodType instanceof z.ZodDefault) {
    // Fields with defaults are not required
    return true;
  }
  if (zodType instanceof z.ZodNullable) {
    return isOptional(zodType.unwrap());
  }
  return false;
}
