/**
 * Tests for Zod to MCP Schema Converter
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToMcpSchema } from './schemaConverter';

describe('zodToMcpSchema', () => {
  it('converts basic string schema', () => {
    const schema = z.object({
      name: z.string().describe('User name'),
    });

    const result = zodToMcpSchema(schema);

    expect(result).toEqual({
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'User name',
        },
      },
      required: ['name'],
    });
  });

  it('converts string with min/max constraints', () => {
    const schema = z.object({
      name: z.string().min(1).max(100).describe('User name'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.name).toEqual({
      type: 'string',
      description: 'User name',
      minLength: 1,
      maxLength: 100,
    });
  });

  it('converts number with constraints', () => {
    const schema = z.object({
      age: z.number().int().min(0).max(150).describe('User age'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.age).toEqual({
      type: 'integer',
      description: 'User age',
      minimum: 0,
      maximum: 150,
    });
  });

  it('handles optional fields', () => {
    const schema = z.object({
      name: z.string().describe('User name'),
      email: z.string().optional().describe('User email'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.required).toEqual(['name']);
    expect(result.properties.email).toEqual({
      type: 'string',
      description: 'User email',
    });
  });

  it('handles default values', () => {
    const schema = z.object({
      status: z.string().default('active').describe('Status'),
    });

    const result = zodToMcpSchema(schema);

    // No required fields when all have defaults
    expect(result.required).toBeUndefined();
    expect(result.properties.status).toEqual({
      type: 'string',
      description: 'Status',
      default: 'active',
    });
  });

  it('handles enums', () => {
    const schema = z.object({
      format: z.enum(['json', 'markdown']).describe('Output format'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.format).toEqual({
      type: 'string',
      description: 'Output format',
      enum: ['json', 'markdown'],
    });
  });

  it('handles arrays', () => {
    const schema = z.object({
      tags: z.array(z.string()).min(1).max(10).describe('Tags'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.tags).toEqual({
      type: 'array',
      description: 'Tags',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 10,
    });
  });

  it('handles boolean fields', () => {
    const schema = z.object({
      active: z.boolean().describe('Is active'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.active).toEqual({
      type: 'boolean',
      description: 'Is active',
    });
  });

  it('handles record types', () => {
    const schema = z.object({
      metadata: z.record(z.string()).describe('Metadata'),
    });

    const result = zodToMcpSchema(schema);

    expect(result.properties.metadata).toEqual({
      type: 'object',
      description: 'Metadata',
      additionalProperties: { type: 'string' },
    });
  });
});
