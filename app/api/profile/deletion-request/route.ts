import { requestLocale } from '@/i18n/request-locale';

import { getApi } from '@api';

import { accountDeletionRequestSchema } from '@backend/contexts/users/interfaces/users.schemas';
import { siteUrl } from '@backend/shared/infrastructure/helpers/site-url';

import { withAuth } from '@shared/http/route-handler';

export const POST = withAuth(
  async ({ req, user, body }) => {
    if (!user.email) {
      throw new Error('Session without e-mail cannot request account deletion');
    }

    const locale = requestLocale(req);

    const { authApi } = await getApi();
    await authApi.requestAccountDeletion(
      { userId: user.id, email: user.email, ...body },
      `${siteUrl()}/${locale}/delete-account`,
      locale,
    );
  },
  { body: accountDeletionRequestSchema },
);
