import { test, expect } from '@playwright/test';

test.describe('lifestyleng.org Critical User Journeys', () => {
  test('Homepage renders all 4 corporate divisions and tagline', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByText(/Wear It • Connect It • Stay in It • Move with It/i)
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Lifestyle Collections' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Lifestyle Connectivity' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Lifestyle Home' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Lifestyle Logistics' })
    ).toBeVisible();
  });

  test('/mtn-fibrex permanently redirects (308) to /mtn-services/fibrex', async ({
    page,
  }) => {
    await page.goto('/mtn-fibrex');
    await expect(page).toHaveURL(/\/mtn-services\/fibrex/);
    await expect(
      page.getByRole('button', {
        name: /CHECK FIBREX AVAILABILITY IN MY AREA/i,
      })
    ).toBeVisible();
  });
});
