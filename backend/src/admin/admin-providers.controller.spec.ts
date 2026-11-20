
import { describe, expect, it } from '@jest/globals';

import { ROLES_KEY } from '../auth/decorators';
import { Role } from '../common/enums';

import {
  AdminProvidersController,
} from './admin-providers.controller';

describe('AdminProvidersController authorization', () => {
  it('restricts all provider management endpoints to admins', () => {
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      AdminProvidersController,
    );

    expect(roles).toEqual([Role.ADMIN]);
  });
});
