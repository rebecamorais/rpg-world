import pt from '../messages/pt.json' with { type: 'json' };
import { expect, hydrated, test } from './support/fixtures';
import { linkIn, waitForEmail } from './support/mailbox';
import { PASSWORD, createUser } from './support/supabase';

const NEW_PASSWORD = 'BrandNewPass456!';

test('esqueci a senha: link por e-mail, nova senha e login com ela', async ({ page }) => {
  const user = await createUser('recovery');
  await page.goto('/forgot-password');

  await (await hydrated(page.getByLabel('Email'))).fill(user.email);
  const submit = page.getByRole('button', { name: 'Send recovery email' });
  await expect(submit).toBeEnabled({ timeout: 15_000 });
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Email sent' })).toBeFocused();

  await page.goto(linkIn(await waitForEmail(user.email), '/api/auth/confirm'));
  // What the link left in the browser: the proof the new-password step asks for
  const proof = (await page.context().cookies()).find((c) => c.name === 'rpgworld-recovery');
  expect(proof?.httpOnly).toBe(true);

  await (await hydrated(page.getByLabel('New password', { exact: true }))).fill(NEW_PASSWORD);
  await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Update password' }).click();
  // Already signed in by the link: straight into the app, with the toast
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByText('Password changed', { exact: true })).toBeVisible();

  // The same notice the profile's change sends
  await expect.poll(() => waitForEmail(user.email)).toContain('Your password was changed');
  expect((await page.context().cookies()).some((c) => c.name === 'rpgworld-recovery')).toBe(false);

  const login = await page.request.post('/api/auth/login', {
    data: { email: user.email, password: NEW_PASSWORD },
  });
  expect(login.ok()).toBe(true);

  // The proof does not work a second time, even put back in the browser
  await page.context().addCookies([proof!]);
  const again = await page.request.post('/api/auth/reset-password', {
    data: { newPassword: 'AnotherPass789!' },
  });
  expect(again.status()).toBe(400);
  const stillNew = await page.request.post('/api/auth/login', {
    data: { email: user.email, password: NEW_PASSWORD },
  });
  expect(stillNew.ok()).toBe(true);
});

test('esqueci a senha: digitar a senha atual avisa e a próxima tentativa ainda vale', async ({
  page,
}) => {
  const user = await createUser('recovery-same');
  await page.goto('/forgot-password');
  await (await hydrated(page.getByLabel('Email'))).fill(user.email);
  const submit = page.getByRole('button', { name: 'Send recovery email' });
  await expect(submit).toBeEnabled({ timeout: 15_000 });
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Email sent' })).toBeFocused();
  await page.goto(linkIn(await waitForEmail(user.email), '/api/auth/confirm'));

  // The password it already has: refused, on its field, nothing changes
  const field = await hydrated(page.getByLabel('New password', { exact: true }));
  await field.fill(PASSWORD);
  await page.getByLabel('Confirm new password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/reset-password$/);

  // Then a new one: the link is still good (it did not "expire" with the first try)
  await field.fill(NEW_PASSWORD);
  await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect.poll(() => waitForEmail(user.email)).toContain('Your password was changed');

  const login = await page.request.post('/api/auth/login', {
    data: { email: user.email, password: NEW_PASSWORD },
  });
  expect(login.ok()).toBe(true);
});

test('uma sessão comum não troca a senha pela tela de recuperação', async ({ page, user }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);

  const direct = await page.request.post('/api/auth/reset-password', {
    data: { newPassword: NEW_PASSWORD },
  });
  expect(direct.status()).toBe(400);

  // Not changed: the old password still signs in
  const login = await page.request.post('/api/auth/login', {
    data: { email: user.email, password: PASSWORD },
  });
  expect(login.ok()).toBe(true);
});

test('nova senha sem a sessão do link: avisa na hora e oferece outro link', async ({ page }) => {
  await page.goto('/reset-password');

  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Request a new link' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test('sem sessão, a troca de senha leva ao login', async ({ page }) => {
  await page.goto('/change-password');

  await expect(page).toHaveURL(/\/login\?next=%2Fchange-password$/);
});

test('trocar a senha pelo perfil pede a atual, avisa por e-mail e mostra o retorno', async ({
  page,
  user,
}) => {
  await page.goto('/settings/profile');
  await (await hydrated(page.getByRole('link', { name: 'Change password' }))).click();

  // Wrong current password: refused, on its field
  await (await hydrated(page.getByLabel('Current password'))).fill('not-my-password');
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Incorrect current password.', { exact: false })).toBeVisible();

  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();

  // The confirmation survives the reload that follows the change, then leaves the address
  // (shown once: a reload or a shared link doesn't say it again)
  await expect(page.getByRole('status').filter({ hasText: 'Password changed.' })).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/profile$/);
  expect(await waitForEmail(user.email)).toContain('Your password was changed');

  const login = await page.request.post('/api/auth/login', {
    data: { email: user.email, password: NEW_PASSWORD },
  });
  expect(login.ok()).toBe(true);
});

test.describe('com o navegador em português', () => {
  test.use({ locale: 'pt-BR' });

  test('o link para a nova senha e o aviso da troca chegam em português', async ({ page }) => {
    const user = await createUser('recovery-pt');
    await page.goto('/forgot-password');
    await (await hydrated(page.getByLabel(pt.forgotPassword.emailLabel))).fill(user.email);
    const submit = page.getByRole('button', { name: pt.forgotPassword.submit });
    await expect(submit).toBeEnabled({ timeout: 15_000 });
    await submit.click();

    const recovery = await waitForEmail(user.email);
    expect(recovery).toContain(pt.emails.passwordReset.title);
    await page.goto(linkIn(recovery, '/api/auth/confirm'));

    await (
      await hydrated(page.getByLabel(pt.resetPassword.newPasswordLabel, { exact: true }))
    ).fill(NEW_PASSWORD);
    await page.getByLabel(pt.resetPassword.confirmPasswordLabel).fill(NEW_PASSWORD);
    await page.getByRole('button', { name: pt.resetPassword.submit }).click();
    await expect(page).toHaveURL(/\/characters$/);

    // Sent by an API route, which has no language in its address
    await expect.poll(() => waitForEmail(user.email)).toContain(pt.emails.passwordChanged.title);
  });
});
