'use client';

import { useRouter } from 'next/navigation';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod/mini';

import { Button } from '@frontend/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@frontend/components/ui/card';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormRootError,
} from '@frontend/components/ui/form';
import { Input } from '@frontend/components/ui/input';
import { useAuth } from '@frontend/hooks/useAuth';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { errorCodeOf } from '@frontend/lib/error-message';
import { setServerError } from '@frontend/lib/form-errors';
import { newPasswordSchema } from '@frontend/lib/password-schema';

import { MIN_PASSWORD_LENGTH } from '@shared/auth/password-policy';

interface ResetPasswordFormProps {
  /** The account whose password changes, masked (`c***@email.com`). */
  email?: string;
}

/**
 * The new password after the recovery link. The page only shows it for a session that just came
 * from the link (the server checks), so the person is already signed in: once saved, the app opens,
 * with a toast that says it worked.
 */
export default function ResetPasswordForm({ email }: ResetPasswordFormProps) {
  const t = useTranslations('resetPassword');
  const tCommon = useTranslations('common');
  const { getErrorMessage } = useErrorMessage();
  const router = useRouter();
  const { resetPassword } = useAuth();

  const schema = newPasswordSchema(tCommon);

  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: Values) => {
    try {
      await resetPassword(data.password);

      toast.success(t('changed'));
      router.replace('/characters');
    } catch (err: unknown) {
      // Weak or same password on its field; an ended link (or any other failure) on top
      setServerError(form.setError, ['password'], errorCodeOf(err), getErrorMessage(err));
    }
  };

  return (
    <Card className="bg-card/80 mx-auto w-full max-w-sm shadow-2xl backdrop-blur-md">
      <CardHeader>
        <CardTitle as="h1">{t('title')}</CardTitle>
        <CardDescription className="text-muted-foreground">
          {email ? t('subtitleForEmail', { email }) : t('subtitle')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('newPasswordLabel')}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder={t('newPasswordPlaceholder')}
                      autoComplete="new-password"
                      {...field}
                    />
                  </FormControl>
                  {/* The rule shows up front, as on sign-up, not only as an error after sending */}
                  <FormDescription>
                    {t('passwordHint', { min: MIN_PASSWORD_LENGTH })}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('confirmPasswordLabel')}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder={t('confirmPasswordPlaceholder')}
                      autoComplete="new-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormRootError />
            <Button
              type="submit"
              loading={form.formState.isSubmitting || form.formState.isSubmitSuccessful}
              className="mt-2 w-full font-semibold"
            >
              {form.formState.isSubmitting ? t('processing') : t('submit')}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
