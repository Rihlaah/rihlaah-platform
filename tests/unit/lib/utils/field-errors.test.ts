import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { errorsBelow, fieldsByPath } from '@/lib/utils/field-errors';

// Errors of a nested form: keyed by the path of the field.

describe('fieldsByPath', () => {
  it('keys every message by its full path', () => {
    const schema = z.object({ list: z.array(z.object({ name: z.string({ message: 'name' }) })) });
    const result = schema.safeParse({ list: [{ name: 'a' }, {}] });

    expect(result.success ? {} : fieldsByPath(result.error)).toEqual({ 'list.1.name': ['name'] });
  });
});

describe('errorsBelow', () => {
  it('keeps what is below a path and takes the path off', () => {
    const errors = { 'stays.1.checkInDate': ['x'], 'stays.10.city': ['y'], stays: ['z'] };

    expect(errorsBelow(errors, 'stays.1')).toEqual({ checkInDate: ['x'] });
  });
});
